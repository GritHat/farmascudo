package app.farmascudo

import android.content.Context
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/** Impostazioni dell'app: indirizzo del centro di controllo, dispositivo collegato, protezione attiva. */
class Prefs(ctx: Context) {
    private val p = ctx.applicationContext.getSharedPreferences("farmascudo", Context.MODE_PRIVATE)
    var hub: String
        get() = p.getString("hub", "") ?: ""
        set(v) = p.edit().putString("hub", v.trimEnd('/')).apply()
    /** {"id","token","member","hub"} del dispositivo collegato (serve alla protezione VPN per parlare con il centro). */
    var device: String
        get() = p.getString("device", "") ?: ""
        set(v) = p.edit().putString("device", v).apply()
    var protect: Boolean
        get() = p.getBoolean("protect", false)
        set(v) = p.edit().putBoolean("protect", v).apply()
    /** Pagina di blocco sopra il browser (serve il permesso "Mostra sopra altre app"). */
    var blockScreen: Boolean
        get() = p.getBoolean("blockScreen", true)
        set(v) = p.edit().putBoolean("blockScreen", v).apply()
    var rules: String
        get() = p.getString("rules", "") ?: ""
        set(v) = p.edit().putString("rules", v).apply()

    fun token(): String = runCatching { JSONObject(device).optString("token") }.getOrDefault("")
    fun deviceHub(): String = runCatching { JSONObject(device).optString("hub") }.getOrNull()?.takeIf { it.isNotBlank() } ?: hub
}

/** Chiamate al centro di controllo (JSON, con il token del dispositivo). */
object Hub {
    /** Risposta lenta del centro (collegato, ma la pagina del sito da controllare tarda): non vuol dire centro spento. */
    class Slow(e: Exception) : java.io.IOException(e)

    /**
     * Come call(), ma distingue i guasti: IOException se il centro non si raggiunge, Slow se risponde tardi,
     * null se risponde con un errore.
     */
    fun callOrThrow(base: String, path: String, token: String, body: String? = null, connectMs: Int = 5000, readMs: Int = 5000): JSONObject? {
        val c = URL(base.trimEnd('/') + path).openConnection() as HttpURLConnection
        c.connectTimeout = connectMs; c.readTimeout = readMs
        c.setRequestProperty("Content-Type", "application/json")
        if (token.isNotEmpty()) c.setRequestProperty("Authorization", "Bearer $token")
        if (body != null) { c.requestMethod = "POST"; c.doOutput = true }
        c.connect() // qui fallisce se il centro è spento o irraggiungibile
        try {
            if (body != null) c.outputStream.use { it.write(body.toByteArray()) }
            val ok = c.responseCode in 200..299
            val text = (if (ok) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
            return if (ok) runCatching { JSONObject(text) }.getOrNull() else null
        } catch (e: java.net.SocketTimeoutException) { throw Slow(e) }
        finally { c.disconnect() }
    }

    fun call(base: String, path: String, token: String, body: String? = null, timeoutMs: Int = 5000): JSONObject? =
        try { callOrThrow(base, path, token, body, timeoutMs, timeoutMs) } catch (e: Exception) { null }

    fun reachable(base: String): Boolean = base.isNotBlank() && call(base, "/api/hello", "", null, 2500)?.optString("app") == "farmascudo-hub"
}
