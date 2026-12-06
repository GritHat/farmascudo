#!/bin/sh
# FarmaScudo – installazione con un clic su Linux.
#
#  Da terminale:      sh installer/linux.sh        (oppure: curl -fsSL "<centro>/api/installer/linux.sh?code=…" | sh)
#  Il centro di controllo serve questo file sostituendo i segnaposto __HUB__, __CODE__, … con i valori del gruppo.
#  Opzioni avanzate:  --system (blocco per tutte le app) --name "PC di Anna" --no-extension --dry-run
#
# Fa tutto da solo: Node.js (se manca), FarmaScudo, centro di controllo o collegamento al gruppo,
# servizio di sistema con avvio automatico, estensione nei browser installati (Chrome, Chromium, Brave, Edge).
set -e
HUB='__HUB__'; CODE='__CODE__'; NAME='__NAME__'; SYSTEM='__SYSTEM__'
SOURCE='__SOURCE__'; SUBDIR='__SUBDIR__'
case "$HUB" in __*) HUB='' ;; esac; case "$CODE" in __*) CODE='' ;; esac; case "$NAME" in __*) NAME='' ;; esac; case "$SYSTEM" in __*) SYSTEM=0 ;; esac
case "$SOURCE" in __*) SOURCE='https://github.com/GritHat/farmascudo/archive/refs/heads/main.tar.gz'; SUBDIR='farmascudo-main' ;; esac
EXT=1; DRY=0
while [ $# -gt 0 ]; do case "$1" in --system) SYSTEM=1 ;; --name) NAME="$2"; shift ;; --no-extension) EXT=0 ;; --dry-run) DRY=1 ;; --hub) HUB="$2"; shift ;; --code) CODE="$2"; shift ;; esac; shift; done

DEST="$HOME/.local/share/farmascudo"
NODE_VER=v22.12.0
ok() { printf '\033[1;32m✓\033[0m %s\n' "$1"; }
step() { printf '\033[1;34m→\033[0m %s\n' "$1"; }
run() { if [ "$DRY" = 1 ]; then echo "  [prova] $*"; else "$@"; fi; }
get() { if command -v curl >/dev/null 2>&1; then curl -fsSL --retry 3 "$1" -o "$2"; else wget -q "$1" -O "$2"; fi; }
# Permessi di amministratore: finestra grafica (pkexec) se non c'è un terminale, altrimenti sudo
if [ "$(id -u)" = 0 ]; then ROOT=''
elif ( : < /dev/tty ) 2>/dev/null && command -v sudo >/dev/null 2>&1; then ROOT='sudo'
elif command -v pkexec >/dev/null 2>&1; then ROOT='pkexec'
else ROOT='none'; fi
fetch() { if command -v curl >/dev/null 2>&1; then curl -fs "$1"; else wget -qO- "$1"; fi; }

echo "FarmaScudo – installazione"
[ -n "$HUB" ] && echo "  Collegamento al centro di controllo: $HUB" || echo "  Questo computer sarà il centro di controllo della famiglia o dell'organizzazione"

# 1. Node.js
NODE="$(command -v node || true)"
if [ -n "$NODE" ] && [ "$("$NODE" -p 'process.versions.node.split(".")[0]')" -ge 18 ]; then ok "Node.js già presente"
else
  case "$(uname -m)" in x86_64) A=x64 ;; aarch64|arm64) A=arm64 ;; armv7l) A=armv7l ;; *) echo "Architettura non supportata: $(uname -m)"; exit 1 ;; esac
  step "Scarico Node.js $NODE_VER"
  run mkdir -p "$DEST/node"
  if [ "$DRY" = 0 ]; then T="$(mktemp)"; get "https://nodejs.org/dist/$NODE_VER/node-$NODE_VER-linux-$A.tar.gz" "$T"; tar xzf "$T" -C "$DEST/node" --strip-components 1; rm -f "$T"; fi
  NODE="$DEST/node/bin/node"; ok "Node.js installato"
fi
export PATH="$(dirname "$NODE"):$PATH"

# 2. FarmaScudo
step "Scarico FarmaScudo"
if [ "$DRY" = 0 ]; then
  T="$(mktemp -d)"; get "$SOURCE" "$T/fs.tar.gz"; tar xzf "$T/fs.tar.gz" -C "$T"
  mkdir -p "$DEST"; cp -a "$T/$SUBDIR/." "$DEST/"; rm -rf "$T"
fi
ok "FarmaScudo in $DEST"

# 3. Centro di controllo e servizio di sistema (avvio automatico)
set -- ; [ -n "$HUB" ] && set -- --hub "$HUB"; [ -n "$CODE" ] && set -- "$@" --code "$CODE"; [ -n "$NAME" ] && set -- "$@" --name "$NAME"
[ "$SYSTEM" = 1 ] && set -- "$@" --system
step "Installo i servizi"
FS_SUDO="$ROOT" FS_NO_OPEN=1 run sh "$DEST/installer/install.sh" "$@"

# 4. Estensione nei browser (criteri gestiti: installazione automatica, si aggiorna da sola)
BASE="${HUB:-http://127.0.0.1:8080}"
if [ "$EXT" = 1 ]; then
  step "Configuro l'estensione nei browser"
  i=0; while [ $i -lt 20 ] && ! fetch "$BASE/api/extension" >/dev/null 2>&1; do sleep 1; i=$((i+1)); done
  INFO="$(fetch "$BASE/api/extension" 2>/dev/null || true)"
  ID="$(printf '%s' "$INFO" | sed -n 's/.*"id":"\([a-p]*\)".*/\1/p')"
  UPD="$(printf '%s' "$INFO" | sed -n 's/.*"updateUrl":"\([^"]*\)".*/\1/p')"
  DIRS=""
  for pair in "google-chrome:/etc/opt/chrome/policies/managed" "google-chrome-stable:/etc/opt/chrome/policies/managed" "chromium:/etc/chromium/policies/managed" \
              "chromium-browser:/etc/chromium-browser/policies/managed" "brave-browser:/etc/brave/policies/managed" "brave:/etc/brave/policies/managed" \
              "microsoft-edge:/etc/opt/edge/policies/managed" "microsoft-edge-stable:/etc/opt/edge/policies/managed" \
              "thorium-browser:/etc/chromium/policies/managed" "vivaldi:/etc/opt/vivaldi/policies/managed" "opera:/etc/opt/opera/policies/managed"; do
    b="${pair%%:*}"; d="${pair#*:}"
    if command -v "$b" >/dev/null 2>&1; then case " $DIRS " in *" $d "*) ;; *) DIRS="$DIRS $d"; BROWSERS="$BROWSERS $b" ;; esac; fi
  done
  if [ -z "$DIRS" ]; then echo "  Nessun browser Chromium trovato (Firefox non è ancora supportato)."
  elif [ -z "$ID" ] || [ "$ROOT" = none ]; then
    echo "  Installazione automatica non disponibile: apro la pagina delle estensioni."
    echo "  1) attiva 'Modalità sviluppatore'  2) 'Carica estensione non pacchettizzata'  3) scegli $DEST/extension"
    for b in $BROWSERS; do run "$b" "chrome://extensions" >/dev/null 2>&1 & break; done
  else
    POLICY="{\"ExtensionInstallForcelist\":[\"$ID;$UPD\"]}"
    CMD=""; for d in $DIRS; do CMD="$CMD mkdir -p '$d' && printf '%s' '$POLICY' > '$d/farmascudo.json' && chmod 644 '$d/farmascudo.json' &&"; done
    echo "  Serve la password di amministratore per installare l'estensione in:$BROWSERS"
    if run $ROOT sh -c "$CMD true"; then ok "Estensione installata in:$BROWSERS (si attiva al prossimo avvio del browser)"
    else echo "  Non autorizzato: puoi caricarla a mano da $DEST/extension"; fi
  fi
fi

# 5. Fine
APP="$BASE/app/"
command -v notify-send >/dev/null 2>&1 && notify-send -a FarmaScudo "FarmaScudo è installato" "Riavvia il browser per attivare l'estensione." || true
[ "$DRY" = 0 ] && (xdg-open "$APP" >/dev/null 2>&1 &) || true
ok "Fatto! Apri $APP per completare con un clic."
