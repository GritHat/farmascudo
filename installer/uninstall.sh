#!/bin/sh
# FarmaScudo – disinstallazione completa e rapida (Linux e macOS), utile per ripetere i test da zero.
# Rimuove: servizi (centro di controllo e servizio di sistema), processi avviati a mano, programma installato,
# configurazione, dati del centro di controllo, criteri dei browser (l'estensione installata dai criteri sparisce
# al riavvio del browser), servizio di sistema con blocco tramite file hosts.
#
#   sh installer/uninstall.sh              tutto
#   sh installer/uninstall.sh --keep-data  mantiene i dati del centro di controllo (gruppo e dispositivi)
DIR="$(cd "$(dirname "$0")/.." && pwd)"
KEEP=0; [ "$1" = "--keep-data" ] && KEEP=1
ok() { printf '\033[1;32m✓\033[0m %s\n' "$1"; }
OS="$(uname)"

# 1. Servizi utente
if [ "$OS" = Darwin ]; then
  for s in hub agent; do launchctl unload "$HOME/Library/LaunchAgents/app.farmascudo.$s.plist" 2>/dev/null; rm -f "$HOME/Library/LaunchAgents/app.farmascudo.$s.plist"; done
else
  for s in hub agent; do systemctl --user disable --now "farmascudo-$s" >/dev/null 2>&1; rm -f "$HOME/.config/systemd/user/farmascudo-$s.service"; done
  systemctl --user daemon-reload 2>/dev/null
fi
ok "Servizi utente rimossi"

# 2. Processi avviati a mano (npm start, agent) e installatori aperti
for pat in "[h]ub/server.mjs" "[a]gent/agent.mjs" "[F]armaScudo-Installa"; do for p in $(pgrep -f "$pat"); do kill "$p" 2>/dev/null; done; done
ok "Processi fermati"

# 3. File del programma e configurazione
rm -rf "$HOME/.local/share/farmascudo" "$HOME/.config/farmascudo" "$HOME/Library/FarmaScudo" "$HOME/Library/Application Support/FarmaScudo"
[ "$KEEP" = 0 ] && rm -rf "$DIR/hub-data"
ok "Programma e configurazione rimossi$([ "$KEEP" = 1 ] && echo ' (dati del centro mantenuti)')"

# 4. Parti di sistema (chiede la password solo se servono)
SYS=""
for f in /etc/opt/chrome/policies/managed/farmascudo.json /etc/chromium/policies/managed/farmascudo.json /etc/chromium-browser/policies/managed/farmascudo.json \
         /etc/brave/policies/managed/farmascudo.json /etc/opt/edge/policies/managed/farmascudo.json /etc/opt/vivaldi/policies/managed/farmascudo.json \
         /etc/opt/opera/policies/managed/farmascudo.json /etc/systemd/system/farmascudo-agent.service /Library/LaunchDaemons/app.farmascudo.agent.plist; do
  [ -e "$f" ] && SYS="$SYS '$f'"
done
grep -q "FarmaScudo" /etc/hosts 2>/dev/null && SYS="$SYS hosts"
if [ -n "$SYS" ]; then
  echo "Rimuovo le parti di sistema (criteri dei browser, servizio di sistema, file hosts): serve la password di amministratore."
  sudo sh -c "
    systemctl disable --now farmascudo-agent >/dev/null 2>&1; launchctl unload /Library/LaunchDaemons/app.farmascudo.agent.plist 2>/dev/null
    rm -f $(echo "$SYS" | sed "s/ hosts//") ; systemctl daemon-reload 2>/dev/null
    rm -rf /var/lib/farmascudo '/Library/Application Support/FarmaScudo'
    if grep -q FarmaScudo /etc/hosts; then sed -i.bak '/# >>> FarmaScudo/,/# <<< FarmaScudo/d' /etc/hosts; fi
  " && ok "Parti di sistema rimosse"
fi

echo
ok "FarmaScudo è stato disinstallato."
echo "  • Riavvia il browser: l'estensione installata automaticamente sparisce da sola."
echo "  • Se l'avevi caricata a mano: chrome://extensions → FarmaScudo → Rimuovi."
echo "  • Nell'app aperta nel browser ricarica la pagina: ripartirà dalla configurazione iniziale."
