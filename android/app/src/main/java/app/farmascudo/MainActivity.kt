package app.farmascudo

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.net.VpnService
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.webkit.*
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.util.Locale
import kotlin.concurrent.thread

/**
 * Guscio nativo: mostra le schermate di FarmaScudo (dal centro di controllo, o la copia interna senza centro)
 * e aggiunge ciò che una pagina web non può fare: protezione del telefono (VPN locale), voce, notifiche,
 * "Condividi → FarmaScudo", collegamento con un tocco. Prima schermata: Controlla.
 */
class MainActivity : ComponentActivity() {
    companion object {
        const val ASSETS = "https://appassets.androidplatform.net"
        const val OFFLINE = "$ASSETS/assets/www/index.html"
    }

    private lateinit var web: WebView
    private lateinit var prefs: Prefs
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var ttsInit = false // il motore della voce ha finito di avviarsi (con o senza successo)
    private var pendingSpeak: Pair<String, Double>? = null // "Ascolta" toccato prima che la voce fosse pronta
    private var fileCb: ValueCallback<Array<Uri>>? = null
    private var pendingShare: JSONObject? = null
    private var pendingRoute: String? = null
    private var pendingBlock: JSONObject? = null
    private var shared: Pair<File, String>? = null

    private val pickFile = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        fileCb?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r.resultCode, r.data)); fileCb = null
    }
    private val vpnConsent = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        if (r.resultCode == Activity.RESULT_OK) ShieldVpnService.start(this) else js("FSNative.onProtection && FSNative.onProtection('off')")
    }
    private val notifPerm = registerForActivityResult(ActivityResultContracts.RequestPermission()) {
        js("FSNative.onNotif && FSNative.onNotif('${notifState()}')")
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = Prefs(this)
        Notifier.channels(this)
        // Ispezione delle pagine da computer solo nelle versioni di prova: in quella vera esporrebbe il token del dispositivo
        if (applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE != 0) WebView.setWebContentsDebuggingEnabled(true)
        web = WebView(this)
        setContentView(web)
        web.settings.apply {
            javaScriptEnabled = true; domStorageEnabled = true; databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false; allowFileAccess = false
            setSupportMultipleWindows(false); textZoom = 100
        }
        val assets = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .addPathHandler("/shared/") { _ -> sharedResponse() }
            .build()
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, req: WebResourceRequest) = assets.shouldInterceptRequest(req.url)
            override fun shouldOverrideUrlLoading(v: WebView, req: WebResourceRequest): Boolean {
                val u = req.url
                if (u.scheme == "farmascudo") { handlePair(u); return true }
                if (u.scheme == "intent") {
                    val target = runCatching { Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME) }.getOrNull() ?: return true
                    if (target.scheme == "farmascudo" && target.data != null) { handlePair(target.data!!); return true }
                    val fallback = target.getStringExtra("browser_fallback_url")
                    runCatching { target.addCategory(Intent.CATEGORY_BROWSABLE); target.component = null; target.selector = null; startActivity(target) }
                        .onFailure { if (fallback != null) runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(fallback))) } }
                    return true
                }
                if (internal(u)) return false
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, u)) } // link alle fonti e siti esterni
                return true
            }
            override fun onPageFinished(v: WebView, url: String) { flushPending() }
            override fun onReceivedError(v: WebView, req: WebResourceRequest, err: WebResourceError) {
                if (req.isForMainFrame && !req.url.toString().startsWith(ASSETS)) v.loadUrl("$OFFLINE#scan")
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCb?.onReceiveValue(null); fileCb = cb
                val mimes = params.acceptTypes.flatMap { it.split(',') }.map { it.trim() }.filter { it.isNotEmpty() }
                val images = mimes.isEmpty() || mimes.any { it.startsWith("image") }
                val videos = mimes.isEmpty() || mimes.any { it.startsWith("video") }
                // Selettore ufficiale di foto e video (Android 13+, anche Samsung); prima: "apri file" con i tipi accettati
                val pick = if (Build.VERSION.SDK_INT >= 33 && (images || videos) && mimes.all { it.startsWith("image") || it.startsWith("video") })
                    Intent(android.provider.MediaStore.ACTION_PICK_IMAGES).apply { if (images && !videos) type = "image/*" else if (videos && !images) type = "video/*" }
                else Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).apply {
                    type = if (mimes.size == 1) mimes[0] else "*/*"
                    if (mimes.size > 1) putExtra(Intent.EXTRA_MIME_TYPES, mimes.toTypedArray())
                }
                val ok = runCatching { pickFile.launch(pick) }.isSuccess ||
                    runCatching { pickFile.launch(Intent.createChooser(params.createIntent(), "Scegli un file")) }.isSuccess
                if (!ok) fileCb = null
                return ok
            }
        }
        web.addJavascriptInterface(Bridge(), "FSAndroid")
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                web.evaluateJavascript("window.FSNativeBack ? FSNativeBack() : false") { r -> if (r != "true") finish() }
            }
        })
        ShieldVpnService.onState = { on -> runOnUiThread { js("FSNative.onProtection && FSNative.onProtection('${if (on) "on" else "off"}')") } }
        tts = TextToSpeech(this) { s ->
            ttsReady = s == TextToSpeech.SUCCESS
            if (ttsReady && (tts?.setLanguage(Locale.ITALIAN) ?: -1) < 0) ttsReady = false
            ttsInit = true
            pendingSpeak?.let { (text, rate) -> pendingSpeak = null; speakNow(text, rate) }
        }
        tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(id: String?) {}
            override fun onDone(id: String?) { if (id == "fs-last") runOnUiThread { js("FSNative.onSpeakEnd && FSNative.onSpeakEnd()") } }
            @Deprecated("") override fun onError(id: String?) { if (id == "fs-last") runOnUiThread { js("FSNative.onSpeakEnd && FSNative.onSpeakEnd()") } }
        })
        val fresh = savedInstanceState == null && (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0
        if (!(fresh && handleIntent(intent))) load()
    }

    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); handleIntent(intent) }
    override fun onResume() {
        super.onResume()
        // Tornando nell'app: regole del gruppo aggiornate subito (es. un sito tolto dalla lista nera da un altro dispositivo)
        ShieldVpnService.instance?.let { s -> if (System.currentTimeMillis() - s.lastRules > 15_000) { s.lastRules = 0; thread { s.refreshRules() } } }
        js("FSNative.onProtection && FSNative.onProtection('${if (ShieldVpnService.running) "on" else "off"}')")
    }
    override fun onDestroy() { tts?.shutdown(); ShieldVpnService.onState = null; super.onDestroy() }

    /** Apre il centro di controllo se raggiungibile, altrimenti la copia interna (controlli manuali). */
    private fun load(query: String = "", route: String = "scan") {
        val hub = prefs.hub
        thread {
            val ok = Hub.reachable(hub)
            runOnUiThread { web.loadUrl(if (ok) "$hub/app/$query#$route" else "$OFFLINE#$route") }
        }
    }

    private fun internal(u: Uri): Boolean {
        val s = u.toString()
        if (s.startsWith(ASSETS) || s.startsWith("blob:") || s.startsWith("data:")) return true
        val hub = Uri.parse(prefs.hub)
        fun port(x: Uri) = if (x.port != -1) x.port else if (x.scheme == "https") 443 else 80
        return prefs.hub.isNotBlank() && u.scheme == hub.scheme && u.host.equals(hub.host, true) && port(u) == port(hub) &&
            (u.path?.startsWith("/app") == true || u.path?.startsWith("/dist") == true)
    }

    /** Collegamento da un link: chiede conferma se cambia il centro di controllo (un sito qualsiasi potrebbe aprire il link). */
    private fun handlePair(u: Uri) {
        val hub = u.getQueryParameter("hub")?.trimEnd('/')?.takeIf { it.startsWith("http://") || it.startsWith("https://") } ?: return
        val code = u.getQueryParameter("code")?.filter { it.isDigit() }?.take(6) ?: ""
        val apply = { prefs.hub = hub; load(if (code.isNotEmpty()) "?pair=$code" else "") }
        if (hub == prefs.hub) { apply(); return }
        android.app.AlertDialog.Builder(this)
            .setTitle("Collegare FarmaScudo a questo centro di controllo?")
            .setMessage("${Uri.parse(hub).host ?: hub}\n\nCollega solo il centro di controllo della tua famiglia o organizzazione.")
            .setPositiveButton("Collega") { _, _ -> apply() }
            .setNegativeButton("Annulla") { _, _ -> if (web.url == null) load() }
            .setCancelable(false).show()
    }

    /** Collegamento, contenuti condivisi da altre app, notifiche toccate. */
    private fun handleIntent(i: Intent?): Boolean {
        if (i == null) return false
        if (i.action == Intent.ACTION_VIEW && i.data?.scheme == "farmascudo") { handlePair(i.data!!); return true }
        i.getStringExtra("blockedHost")?.takeIf { it.matches(Regex("[a-z0-9.-]{1,253}")) }?.let { h ->
            pendingBlock = JSONObject().put("host", h).put("reasons", runCatching { org.json.JSONArray(i.getStringExtra("blockedReasons") ?: "[]") }.getOrDefault(org.json.JSONArray()))
            if (::web.isInitialized && web.url != null) flushPending() else load()
            return true
        }
        i.getStringExtra("route")?.takeIf { it.matches(Regex("[a-z]{1,20}")) }?.let { r -> pendingRoute = r; if (::web.isInitialized && web.url != null) flushPending() else load(route = r); return true }
        if (i.action == Intent.ACTION_SEND) {
            val stream = if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java) else @Suppress("DEPRECATION") i.getParcelableExtra(Intent.EXTRA_STREAM)
            if (stream != null) {
                // copia in background: un video condiviso può pesare centinaia di MB
                val mime = contentResolver.getType(stream) ?: i.type ?: "image/*"
                val f = File(cacheDir, "condiviso-" + System.currentTimeMillis())
                if (!::web.isInitialized || web.url == null) load()
                thread {
                    val ok = runCatching { contentResolver.openInputStream(stream)!!.use { inp -> f.outputStream().use { inp.copyTo(it) } } }.isSuccess
                    runOnUiThread {
                        if (!ok) { f.delete(); return@runOnUiThread }
                        shared?.first?.delete(); shared = f to mime
                        pendingShare = JSONObject().put("file", "$ASSETS/shared/file?t=${System.currentTimeMillis()}").put("mime", mime).put("name", "condiviso")
                        if (web.url != null) flushPending()
                    }
                }
                return true
            } else {
                val text = listOfNotNull(i.getStringExtra(Intent.EXTRA_SUBJECT), i.getStringExtra(Intent.EXTRA_TEXT)).joinToString("\n")
                if (text.isNotBlank()) pendingShare = JSONObject().put("text", text)
            }
            if (::web.isInitialized && web.url != null) flushPending() else load()
            return true
        }
        return false
    }

    private fun flushPending() {
        pendingShare?.let { s -> pendingShare = null; js("(function w(n){ if (window.FSNativeReceive) FSNativeReceive($s); else if (n < 40) setTimeout(function(){ w(n+1) }, 250); })(0)") }
        pendingBlock?.let { b -> pendingBlock = null; js("(function w(n){ if (window.FSNative && FSNative.onBlocked) FSNative.onBlocked($b); else if (n < 40) setTimeout(function(){ w(n+1) }, 250); })(0)") }
        pendingRoute?.let { r -> pendingRoute = null; js("FSNative.onRoute && FSNative.onRoute(${JSONObject.quote(r)})") }
    }

    private fun sharedResponse(): WebResourceResponse {
        val (f, mime) = shared ?: return WebResourceResponse("text/plain", "utf-8", 404, "Not found", mapOf("Access-Control-Allow-Origin" to "*"), ByteArrayInputStream(ByteArray(0)))
        return WebResourceResponse(mime, null, 200, "OK", mapOf("Access-Control-Allow-Origin" to "*", "Cache-Control" to "no-store"), f.inputStream())
    }

    /** Legge il testo ad alta voce (sul thread dell'interfaccia). */
    private fun speakNow(text: String, rate: Double) {
        val t = tts ?: return
        if (!ttsReady) { js("FSNative.onSpeakEnd && FSNative.onSpeakEnd('unavailable')"); return }
        t.setSpeechRate(rate.toFloat()); t.stop()
        val parts = text.split(Regex("(?<=[.!?;])\\s+")).filter { it.isNotBlank() }.ifEmpty { listOf(text) }
        parts.forEachIndexed { i, p -> t.speak(p, TextToSpeech.QUEUE_ADD, null, if (i == parts.lastIndex) "fs-last" else "fs-$i") }
    }

    private fun js(code: String) { if (::web.isInitialized) web.post { web.evaluateJavascript("window.FSNative = window.FSNative || {}; $code", null) } }

    private fun notifState(): String = when {
        Build.VERSION.SDK_INT < 33 -> if (androidx.core.app.NotificationManagerCompat.from(this).areNotificationsEnabled()) "granted" else "denied"
        checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED -> "granted"
        shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS) -> "default"
        getSharedPreferences("farmascudo", MODE_PRIVATE).getBoolean("notifAsked", false) -> "denied"
        else -> "default"
    }

    /** Funzioni native usate dalle schermate (window.FSAndroid). */
    inner class Bridge {
        @JavascriptInterface fun version() = "1.1"
        @JavascriptInterface fun hub() = prefs.hub
        @JavascriptInterface fun connect(hub: String, code: String) { prefs.hub = hub; runOnUiThread { load(if (code.isNotEmpty()) "?pair=$code" else "") } }
        @JavascriptInterface fun forget() { prefs.hub = ""; prefs.device = ""; runOnUiThread { web.loadUrl("$OFFLINE#scan") } }
        @JavascriptInterface fun setDevice(json: String) { prefs.device = json }
        @JavascriptInterface fun rulesChanged() { ShieldVpnService.rulesChanged() }
        @JavascriptInterface fun overlayState() = if (Settings.canDrawOverlays(this@MainActivity)) (if (prefs.blockScreen) "on" else "off") else "denied"
        @JavascriptInterface fun requestOverlay() = runOnUiThread {
            prefs.blockScreen = true
            if (!Settings.canDrawOverlays(this@MainActivity)) runCatching { startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName"))) }
        }
        @JavascriptInterface fun setBlockScreen(on: Boolean) { prefs.blockScreen = on }
        /** "Torna indietro" dalla pagina di blocco: torna al browser (che mostra la pagina non raggiungibile). */
        @JavascriptInterface fun leaveBlock() = runOnUiThread { moveTaskToBack(true) }

        @JavascriptInterface fun protection() = if (ShieldVpnService.running) "on" else "off"
        @JavascriptInterface fun protect() = runOnUiThread {
            val consent = VpnService.prepare(this@MainActivity)
            if (consent != null) vpnConsent.launch(consent) else ShieldVpnService.start(this@MainActivity)
        }
        @JavascriptInterface fun unprotect() = runOnUiThread { ShieldVpnService.stop(this@MainActivity) }
        @JavascriptInterface fun alwaysOn() = runOnUiThread { runCatching { startActivity(Intent(Settings.ACTION_VPN_SETTINGS)) } }

        @JavascriptInterface fun speak(text: String, rate: Double) = runOnUiThread {
            // Voce non ancora pronta (subito dopo l'apertura dell'app): legge appena è pronta
            if (!ttsInit) pendingSpeak = text to rate else speakNow(text, rate)
        }
        @JavascriptInterface fun stopSpeak() = runOnUiThread { pendingSpeak = null; tts?.stop() }

        @JavascriptInterface fun notifState() = this@MainActivity.notifState()
        @JavascriptInterface fun requestNotif() = runOnUiThread {
            val s = this@MainActivity.notifState()
            when {
                s == "granted" -> js("FSNative.onNotif && FSNative.onNotif('granted')")
                Build.VERSION.SDK_INT >= 33 && s == "default" -> {
                    getSharedPreferences("farmascudo", MODE_PRIVATE).edit().putBoolean("notifAsked", true).apply()
                    notifPerm.launch(Manifest.permission.POST_NOTIFICATIONS)
                }
                // Negate per sempre (o Android < 13): si attivano solo dalle impostazioni dell'app
                else -> runCatching { startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)) }
            }
        }
        @JavascriptInterface fun notify(title: String, body: String, route: String) { Notifier.info(this@MainActivity, title, body, route) }
        @JavascriptInterface fun openExternal(url: String) = runOnUiThread { runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } }
    }
}
