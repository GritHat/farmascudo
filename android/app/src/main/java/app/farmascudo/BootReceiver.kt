package app.farmascudo

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.VpnService

/** Riattiva la protezione dopo il riavvio o l'aggiornamento dell'app, se era attiva. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        if (!Prefs(ctx).protect || VpnService.prepare(ctx) != null) return
        // Android 8-11 può vietare l'avvio in background: in quel caso chiede un tocco per riattivarla
        if (runCatching { ShieldVpnService.start(ctx) }.isFailure)
            Notifier.info(ctx, "FarmaScudo", "Tocca per riattivare la protezione del telefono. Per non doverlo rifare: Impostazioni → VPN → FarmaScudo → VPN sempre attiva.", "settings")
    }
}
