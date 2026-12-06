#!/bin/sh
# FarmaScudo – installazione dei servizi su Linux e macOS (usata anche dagli installatori grafici).
#
#   sh installer/install.sh                          computer principale: centro di controllo + servizio di sistema
#   sh installer/install.sh --hub URL --code 123456  altro computer: si collega a un centro di controllo esistente
#   sh installer/install.sh --system                 in più: blocco dei siti per tutti i browser e le app (chiede la password)
#   sh installer/install.sh --uninstall              rimuove i servizi
#
# Opzioni: --name "PC di Anna"  --port 8080  --local (centro raggiungibile solo da questo computer)
set -e
# Cartella del programma (questo script è in installer/)
DIR="$(cd "$(dirname "$0")/.." && pwd)"
HUB=""; CODE=""; NAME=""; PORT=8080; SYSTEM=0; UNINSTALL=0; LAN=1
while [ $# -gt 0 ]; do
  case "$1" in
    --hub) HUB="$2"; shift ;;
    --code) CODE="$2"; shift ;;
    --name) NAME="$2"; shift ;;
    --port) PORT="$2"; shift ;;
    --system) SYSTEM=1 ;;
    --local) LAN=0 ;;
    --uninstall) UNINSTALL=1 ;;
    *) echo "Opzione sconosciuta: $1"; exit 1 ;;
  esac
  shift
done

say() { printf '\033[1;32m✓\033[0m %s\n' "$1"; }
info() { printf '  %s\n' "$1"; }
OS="$(uname)"
NODE="$(command -v node || true)"
# Comando per i permessi di amministratore (l'installatore grafico usa pkexec al posto di sudo)
SUDO="${FS_SUDO-sudo}"
[ "$SUDO" = none ] && SUDO=sudo

# ------------------------------------------------------------------ servizi
install_service() { # nome, descrizione, script, argomenti (senza spazi)
  name="$1"; desc="$2"; script="$3"; args="$4"
  if [ "$OS" = "Darwin" ]; then
    plist="$HOME/Library/LaunchAgents/app.farmascudo.$name.plist"
    mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
    progargs="<string>$script</string>"; for a in $args; do progargs="$progargs<string>$a</string>"; done
    cat > "$plist" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>app.farmascudo.$name</string>
  <key>ProgramArguments</key><array><string>$NODE</string>$progargs</array>
  <key>WorkingDirectory</key><string>$DIR</string>
  <key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/farmascudo-$name.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/farmascudo-$name.log</string>
</dict></plist>
PL
    launchctl unload "$plist" 2>/dev/null || true
    launchctl load "$plist"
  else
    unit="$HOME/.config/systemd/user/farmascudo-$name.service"
    mkdir -p "$(dirname "$unit")"
    cat > "$unit" <<UN
[Unit]
Description=FarmaScudo – $desc
After=network-online.target

[Service]
WorkingDirectory=$DIR
ExecStart="$NODE" "$script" $args
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
UN
    systemctl --user daemon-reload
    systemctl --user enable --now "farmascudo-$name" >/dev/null 2>&1
    systemctl --user restart "farmascudo-$name"
  fi
}
remove_service() {
  name="$1"
  if [ "$OS" = "Darwin" ]; then
    plist="$HOME/Library/LaunchAgents/app.farmascudo.$name.plist"
    launchctl unload "$plist" 2>/dev/null || true; rm -f "$plist"
  else
    systemctl --user disable --now "farmascudo-$name" 2>/dev/null || true
    rm -f "$HOME/.config/systemd/user/farmascudo-$name.service"
    systemctl --user daemon-reload 2>/dev/null || true
  fi
}

if [ "$UNINSTALL" = 1 ]; then
  remove_service hub; remove_service agent
  if [ -f /etc/systemd/system/farmascudo-agent.service ] || [ -f /Library/LaunchDaemons/app.farmascudo.agent.plist ]; then
    echo "Rimuovo il servizio di sistema (serve la password di amministratore)…"
    if [ "$OS" = "Darwin" ]; then $SUDO launchctl unload /Library/LaunchDaemons/app.farmascudo.agent.plist 2>/dev/null || true; $SUDO rm -f /Library/LaunchDaemons/app.farmascudo.agent.plist
    else $SUDO systemctl disable --now farmascudo-agent 2>/dev/null || true; $SUDO rm -f /etc/systemd/system/farmascudo-agent.service; $SUDO systemctl daemon-reload; fi
    $SUDO sed -i.bak '/# >>> FarmaScudo/,/# <<< FarmaScudo/d' /etc/hosts 2>/dev/null || true
  fi
  say "FarmaScudo è stato rimosso. Per l'estensione: chrome://extensions → FarmaScudo → Rimuovi."
  exit 0
fi

# ------------------------------------------------------------------ verifiche
echo "FarmaScudo – installazione"
if [ -z "$NODE" ]; then echo "Serve Node.js 18 o superiore: https://nodejs.org (poi rilancia questo comando)"; exit 1; fi
MAJOR="$("$NODE" -p 'process.versions.node.split(".")[0]')"
if [ "$MAJOR" -lt 18 ]; then echo "Node.js $MAJOR è troppo vecchio: serve la versione 18 o superiore"; exit 1; fi
"$NODE" "$DIR/scripts/build.mjs" >/dev/null
say "Componenti preparati (Node.js $MAJOR)"

# ------------------------------------------------------- centro di controllo
if [ -z "$HUB" ]; then
  HOSTARG=""; [ "$LAN" = 1 ] && HOSTARG="--host 0.0.0.0"
  install_service hub "centro di controllo" "$DIR/hub/server.mjs" "$PORT $HOSTARG"
  say "Centro di controllo attivo su http://localhost:$PORT/app/ (si avvia da solo all'accensione)"
  [ "$LAN" = 1 ] && info "Telefoni e altri computer della rete lo raggiungono con l'indirizzo di questo computer"
  HUBURL="http://127.0.0.1:$PORT"
else
  HUBURL="$HUB"
fi

# ------------------------------------------------------- servizio di sistema
AGENT="$DIR/agent/agent.mjs"
AGENTARGS="--hub $HUBURL"
[ -n "$CODE" ] && AGENTARGS="$AGENTARGS --code $CODE"
[ -n "$NAME" ] && AGENTARGS="$AGENTARGS --name $(printf '%s' "$NAME" | tr ' ' '_')"
if [ "$SYSTEM" = 1 ]; then
  echo "Installo il servizio con il blocco di sistema (serve la password di amministratore)…"
  if [ "$OS" = "Darwin" ]; then
    TMP="$(mktemp)"
    progargs="<string>$AGENT</string>"; for a in $AGENTARGS --hosts --no-notify; do progargs="$progargs<string>$a</string>"; done
    cat > "$TMP" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>Label</key><string>app.farmascudo.agent</string>
<key>ProgramArguments</key><array><string>$NODE</string>$progargs</array>
<key>EnvironmentVariables</key><dict><key>FARMASCUDO_HOME</key><string>/Library/Application Support/FarmaScudo</string></dict>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/></dict></plist>
PL
    $SUDO cp "$TMP" /Library/LaunchDaemons/app.farmascudo.agent.plist && $SUDO launchctl load /Library/LaunchDaemons/app.farmascudo.agent.plist
  else
    printf '[Unit]\nDescription=FarmaScudo – servizio di sistema\nAfter=network-online.target\n\n[Service]\nEnvironment=FARMASCUDO_HOME=/var/lib/farmascudo\nExecStart="%s" "%s" %s --hosts --no-notify\nRestart=always\nRestartSec=5\n\n[Install]\nWantedBy=multi-user.target\n' "$NODE" "$AGENT" "$AGENTARGS" | $SUDO tee /etc/systemd/system/farmascudo-agent.service >/dev/null
    $SUDO systemctl daemon-reload && $SUDO systemctl enable --now farmascudo-agent >/dev/null 2>&1 && $SUDO systemctl restart farmascudo-agent
  fi
  say "Servizio di sistema attivo con blocco dei siti per tutti i browser e le app"
else
  install_service agent "servizio di sistema" "$AGENT" "$AGENTARGS"
  say "Servizio di sistema attivo (notifiche, cartella screenshot, regole del centro di controllo)"
  info "Per bloccare i siti in tutti i browser e le app: sh installer/install.sh --system"
fi
if [ -z "$HUB" ] && [ -z "$CODE" ]; then
  info "Collega il servizio al tuo gruppo: nell'app → Installa la protezione (ti diamo il comando con il codice)"
fi
command -v tesseract >/dev/null 2>&1 || info "Facoltativo: installa \"tesseract\" (tesseract-ocr con lingua italiana) per controllare in automatico gli screenshot"

# ------------------------------------------------------- estensione del browser
echo
echo "Ultimo passo – estensione del browser (blocca siti, inserzioni, messaggi e video):"
info "1. Apri chrome://extensions (o edge://extensions, brave://extensions)"
info "2. Attiva \"Modalità sviluppatore\""
info "3. \"Carica estensione non pacchettizzata\" → scegli la cartella: $DIR/extension"
echo
APP="http://localhost:$PORT/app/"; [ -n "$HUB" ] && APP="$HUB/app/"
if [ -z "$FS_NO_OPEN" ]; then
  if command -v xdg-open >/dev/null 2>&1; then xdg-open "$APP" >/dev/null 2>&1 || true; elif command -v open >/dev/null 2>&1; then open "$APP" || true; fi
fi
say "Fatto. Apri $APP per completare la configurazione con un clic."
