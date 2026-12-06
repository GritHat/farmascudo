package app.farmascudo

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.VpnService
import android.os.ParcelFileDescriptor
import org.json.JSONArray
import org.json.JSONObject
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import android.net.LinkProperties
import android.net.Network
import android.os.Build
import java.net.InetAddress
import java.util.concurrent.TimeUnit
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/**
 * Protezione del telefono: VPN locale che passa SOLO le richieste DNS (i nomi dei siti) attraverso FarmaScudo.
 * Il resto del traffico non tocca la VPN e nulla lascia il telefono verso server esterni.
 *  - siti nella lista nera del gruppo o vietati da chi amministra → bloccati subito;
 *  - siti con nomi da farmacia → il centro di controllo apre la pagina e decide (risultato in memoria per 30 minuti);
 *  - ogni blocco: notifica con il motivo e avviso a chi amministra.
 */
class ShieldVpnService : VpnService() {
    companion object {
        const val ACTION_STOP = "app.farmascudo.STOP"
        private const val VADDR = "10.111.222.1"
        private const val VDNS = "10.111.222.2"
        @Volatile var running = false
        @Volatile var instance: ShieldVpnService? = null
        /** Regole cambiate nel centro (siti consentiti o bloccati): aggiorna subito. */
        fun rulesChanged() { instance?.let { s -> s.lastRules = 0; s.decisions.clear(); Thread { s.refreshRules() }.start() } }
        var onState: ((Boolean) -> Unit)? = null
        fun start(ctx: Context) = ctx.startService(Intent(ctx, ShieldVpnService::class.java))
        fun stop(ctx: Context) = ctx.startService(Intent(ctx, ShieldVpnService::class.java).setAction(ACTION_STOP))
    }

    private var tun: ParcelFileDescriptor? = null
    private var out: FileOutputStream? = null
    private val pool = Executors.newFixedThreadPool(8)
    private val hubPool = Executors.newCachedThreadPool()
    @Volatile private var hubDownUntil = 0L
    @Volatile private var upstreamNet: Network? = null
    private val fallbackDns by lazy { listOf(InetAddress.getByName("1.1.1.1"), InetAddress.getByName("9.9.9.9")) }
    // La rete sotto la VPN cambia (Wi‑Fi ↔ dati): aggiorna i DNS a cui inoltrare le richieste
    private val netCb = object : ConnectivityManager.NetworkCallback() {
        override fun onLinkPropertiesChanged(network: Network, lp: LinkProperties) {
            upstreamNet = network
            upstream = lp.dnsServers.filter { it.hostAddress != VDNS } + fallbackDns
            runCatching { setUnderlyingNetworks(arrayOf(network)) }
            privateDnsCheck(lp)
        }
        override fun onLost(network: Network) { if (network == upstreamNet) { upstreamNet = null; upstream = fallbackDns } }
    }
    private lateinit var prefs: Prefs
    @Volatile private var upstream: List<InetAddress> = emptyList()
    // scritte dal thread delle regole, lette dai thread delle richieste
    @Volatile private var block: Set<String> = emptySet()
    @Volatile private var allow: Set<String> = emptySet()
    @Volatile private var pharma = Regex("(farmac|pharm|pill|drug|viagra|cialis|kamagra|sildenafil|tadalafil|modafinil|ozempic|semaglut|steroid|anabol|dimagr)", RegexOption.IGNORE_CASE)
    val decisions = ConcurrentHashMap<String, Pair<Boolean, Long>>()
    private val notified = ConcurrentHashMap<String, Long>()
    private val checking = ConcurrentHashMap.newKeySet<String>()
    @Volatile var lastRules = 0L

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        prefs = Prefs(this)
        if (intent?.action == ACTION_STOP) { prefs.protect = false; shutdown(); stopSelf(); return START_NOT_STICKY }
        if (tun == null) establish()
        return START_STICKY
    }

    private fun establish() {
        // DNS della rete attuale (prima che la VPN diventi la rete attiva)
        val cm = getSystemService(ConnectivityManager::class.java)
        val lp = cm.getLinkProperties(cm.activeNetwork)
        upstreamNet = cm.activeNetwork
        upstream = (lp?.dnsServers ?: emptyList()).filter { it.hostAddress != VDNS } + fallbackDns
        loadRules(prefs.rules)
        val b = Builder().setSession("FarmaScudo").addAddress(VADDR, 32).addDnsServer(VDNS).addRoute(VDNS, 32).setBlocking(true)
        if (Build.VERSION.SDK_INT >= 29) b.setMetered(false) // la VPN segue la rete reale: il Wi‑Fi di casa non diventa "a consumo"
        runCatching { b.addDisallowedApplication(packageName) }
        tun = b.establish() ?: run { stopSelf(); return }
        out = FileOutputStream(tun!!.fileDescriptor)
        running = true; prefs.protect = true; instance = this
        runCatching { cm.registerDefaultNetworkCallback(netCb) }
        lp?.let { privateDnsCheck(it) }
        onState?.invoke(true)
        Thread({ loop() }, "fs-vpn").start()
        Thread({ while (running) { refreshRules(); Thread.sleep(60_000) } }, "fs-rules").start()
    }

    private fun loop() {
        val input = FileInputStream(tun!!.fileDescriptor)
        val buf = ByteArray(32767)
        try {
            while (running) {
                val n = input.read(buf)
                if (n <= 0) continue
                val q = Dns.parse(buf, n) ?: continue
                pool.execute { handle(q) }
            }
        } catch (e: Exception) { /* VPN chiusa */ }
    }

    private fun handle(q: Dns.Query) {
        val (name, qEnd) = Dns.question(q.payload) ?: return
        val reply = if (shouldBlock(name, Dns.qtype(q.payload, qEnd))) Dns.blocked(q.payload) else forward(q.payload) ?: return
        val pkt = Dns.wrap(q, reply)
        synchronized(this) { runCatching { out?.write(pkt) } }
    }

    private fun forward(dns: ByteArray): ByteArray? {
        for (server in upstream) {
            try {
                DatagramSocket().use { s ->
                    protect(s); upstreamNet?.let { n -> runCatching { n.bindSocket(s) } }; s.soTimeout = 1500
                    s.send(DatagramPacket(dns, dns.size, server, 53))
                    val r = ByteArray(65535); val p = DatagramPacket(r, r.size)
                    s.receive(p)
                    val reply = r.copyOf(p.length)
                    // Risposta troncata (TC): il telefono riproverebbe via TCP, che questa VPN non porta.
                    // La chiediamo noi via TCP e la restituiamo intera; se non riesce, passa quella troncata così com'è.
                    return if (Dns.truncated(reply)) forwardTcp(dns, server) ?: reply else reply
                }
            } catch (e: Exception) { /* prova il server successivo */ }
        }
        return null
    }

    private fun forwardTcp(dns: ByteArray, server: InetAddress): ByteArray? = runCatching {
        java.net.Socket().use { s ->
            protect(s); upstreamNet?.let { n -> runCatching { n.bindSocket(s) } }; s.soTimeout = 2500
            s.connect(java.net.InetSocketAddress(server, 53), 2500)
            val o = s.getOutputStream(); o.write(byteArrayOf((dns.size ushr 8).toByte(), dns.size.toByte())); o.write(dns); o.flush()
            val inp = java.io.DataInputStream(s.getInputStream())
            val len = inp.readUnsignedShort()
            ByteArray(len).also { inp.readFully(it) }
        }
    }.getOrNull()?.takeIf { it.size in 12..(65535 - 28) && it[0] == dns[0] && it[1] == dns[1] }

    private fun matches(host: String, list: Set<String>) = list.any { host == it || host.endsWith(".$it") }

    private fun shouldBlock(name: String, qtype: Int): Boolean {
        val host = name.trimEnd('.').removePrefix("www.")
        if (host.isEmpty() || !host.contains('.') || host.endsWith(".local") || host.endsWith(".arpa")) return false
        val hubHost = runCatching { android.net.Uri.parse(prefs.deviceHub()).host }.getOrNull()
        if (host == hubHost || matches(host, allow)) return false
        val cached = decisions[host]
        if (cached != null && cached.second > System.currentTimeMillis()) return cached.first.also { if (it) blockedNotice(host, null) }
        if (matches(host, block)) { decisions[host] = true to System.currentTimeMillis() + 30 * 60_000; blockedNotice(host, null, ask = true); return true }
        if (!pharma.containsMatchIn(host) || qtype !in listOf(1, 28)) return false
        // Nome da farmacia: decide il centro di controllo, che apre la pagina e la analizza.
        // Risposta entro 3 s (il telefono non deve sembrare bloccato); il risultato tardivo resta in memoria per le volte dopo.
        if (prefs.deviceHub().isBlank() || System.currentTimeMillis() < hubDownUntil) return false
        if (!checking.add(host)) return false // controllo già in corso per questo sito
        val f = hubPool.submit<Boolean> {
            try {
                // Collegamento breve (centro spento = guasto), attesa lunga: il centro apre la pagina del sito (fino a 10 s)
                val r = try { Hub.callOrThrow(prefs.deviceHub(), "/api/site-check", prefs.token(), JSONObject().put("host", host).toString(), 2500, 20_000) }
                catch (e: Hub.Slow) {
                    // Solo questo sito è lento: il centro finisce il controllo e lo ricorda, quindi si richiede presto
                    decisions[host] = false to System.currentTimeMillis() + 30_000; return@submit false
                } catch (e: Exception) {
                    hubDownUntil = System.currentTimeMillis() + 60_000
                    decisions[host] = false to System.currentTimeMillis() + 2 * 60_000; return@submit false
                }
                val blk = r?.optBoolean("block") == true
                decisions[host] = blk to System.currentTimeMillis() + (if (r == null) 2 else 30) * 60_000
                if (blk) blockedNotice(host, r?.optJSONArray("reasons"))
                blk
            } finally { checking.remove(host) }
        }
        return try { f.get(3000, TimeUnit.MILLISECONDS) } catch (e: Exception) { false }
    }

    private fun blockedNotice(host: String, reasons: JSONArray?, ask: Boolean = false) {
        val now = System.currentTimeMillis()
        if ((notified[host] ?: 0) > now - 120_000) return
        notified[host] = now
        // Siti già in lista: avvisa comunque il centro, così chi amministra vede il blocco
        if (ask) hubPool.execute { Hub.call(prefs.deviceHub(), "/api/site-check", prefs.token(), JSONObject().put("host", host).toString(), 6000) }
        val why = reasons?.optString(0)?.takeIf { it.isNotBlank() } ?: "Vende farmaci in modo illegale o prodotti non conformi"
        Notifier.blocked(this, host, why, reasons)
    }

    private fun loadRules(json: String) {
        if (json.isBlank()) return
        runCatching {
            val j = JSONObject(json)
            block = (0 until j.getJSONArray("block").length()).map { j.getJSONArray("block").getString(it).lowercase() }.toSet()
            allow = (0 until j.getJSONArray("allow").length()).map { j.getJSONArray("allow").getString(it).lowercase() }.toSet()
            j.optString("pharma").takeIf { it.isNotBlank() }?.let { pharma = Regex(it, RegexOption.IGNORE_CASE) }
        }
    }

    fun refreshRules() {
        if (System.currentTimeMillis() - lastRules < 60_000 && block.isNotEmpty()) return
        val r = Hub.call(prefs.deviceHub(), "/api/site-rules", prefs.token()) ?: return
        val oldBlock = block; val oldAllow = allow
        prefs.rules = r.toString(); loadRules(r.toString()); lastRules = System.currentTimeMillis()
        // Siti tolti dalla lista nera o aggiunti ai consentiti: dimentica subito il blocco ricordato
        if (oldBlock != block || oldAllow != allow) decisions.entries.removeIf { it.value.first && !matches(it.key, block) }
    }

    /** Con il "DNS privato" impostato su un fornitore, Android scavalca la VPN: lo diciamo chiaramente. */
    private var privateDnsWarned = false
    private fun privateDnsCheck(lp: LinkProperties) {
        if (Build.VERSION.SDK_INT >= 28 && lp.privateDnsServerName != null && !privateDnsWarned) {
            privateDnsWarned = true
            Notifier.info(this, "Protezione del telefono limitata",
                "Il «DNS privato» è impostato su ${lp.privateDnsServerName}: FarmaScudo non può controllare i siti. Impostazioni → Connessioni → Altre impostazioni di connessione → DNS privato → Automatico.", "settings")
        }
    }

    private fun shutdown() {
        instance = null
        runCatching { getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(netCb) }
        running = false
        runCatching { tun?.close() }
        tun = null; out = null
        onState?.invoke(false)
    }

    override fun onRevoke() { prefs.protect = false; shutdown(); stopSelf() }
    override fun onDestroy() { shutdown(); pool.shutdownNow(); hubPool.shutdownNow(); super.onDestroy() }
}

/** Notifiche di FarmaScudo. */
object Notifier {
    private const val CH_BLOCK = "blocchi"
    private const val CH_INFO = "avvisi"
    fun channels(ctx: Context) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CH_BLOCK, "Siti e offerte bloccati", NotificationManager.IMPORTANCE_HIGH).apply { description = "Quando FarmaScudo blocca un sito o un'offerta pericolosa" })
        nm.createNotificationChannel(NotificationChannel(CH_INFO, "Avvisi", NotificationManager.IMPORTANCE_DEFAULT))
    }
    private fun open(ctx: Context, route: String) = PendingIntent.getActivity(ctx, route.hashCode(),
        Intent(ctx, MainActivity::class.java).putExtra("route", route).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    /** Pagina di blocco dell'app (come quella dell'estensione): sopra il browser se c'è il permesso, altrimenti dalla notifica. */
    fun blocked(ctx: Context, host: String, why: String, reasons: org.json.JSONArray? = null) {
        val list = reasons?.takeIf { it.length() > 0 } ?: org.json.JSONArray().put(why)
        val page = Intent(ctx, MainActivity::class.java).putExtra("blockedHost", host).putExtra("blockedReasons", list.toString())
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        channels(ctx)
        val n = Notification.Builder(ctx, CH_BLOCK).setSmallIcon(R.drawable.ic_notify).setContentTitle("🛡️ Bloccato: $host")
            .setContentText("$why. Tocca per sapere perché.").setStyle(Notification.BigTextStyle().bigText("$why. Potrebbe vendere farmaci falsi o pericolosi. Tocca per sapere perché."))
            .setColor(0xFF0E5D57.toInt()).setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(ctx, host.hashCode(), page, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)).build()
        runCatching { ctx.getSystemService(NotificationManager::class.java).notify(host.hashCode(), n) }
        if (android.provider.Settings.canDrawOverlays(ctx) && Prefs(ctx).blockScreen) runCatching { ctx.startActivity(page) }
    }

    fun show(ctx: Context, channel: String, title: String, body: String, route: String, id: Int = (System.currentTimeMillis() % 100000).toInt()) {
        channels(ctx)
        val n = Notification.Builder(ctx, channel).setSmallIcon(R.drawable.ic_notify).setContentTitle(title).setContentText(body)
            .setStyle(Notification.BigTextStyle().bigText(body)).setColor(0xFF0E5D57.toInt()).setAutoCancel(true)
            .setContentIntent(open(ctx, route)).build()
        runCatching { ctx.getSystemService(NotificationManager::class.java).notify(id, n) }
    }
    fun info(ctx: Context, title: String, body: String, route: String) = show(ctx, CH_INFO, title, body, route)
}
