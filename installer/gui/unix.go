//go:build !windows

package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
)

func command(name string, args ...string) *exec.Cmd { return exec.Command(name, args...) }
func platformArgs(args []string) bool               { return false }
func isAdmin() bool                                 { return os.Geteuid() == 0 }

func destDir() string {
	home, _ := os.UserHomeDir()
	if runtime.GOOS == "darwin" {
		return filepath.Join(home, "Library", "FarmaScudo")
	}
	return filepath.Join(home, ".local", "share", "farmascudo")
}

func isInstalled() bool {
	home, _ := os.UserHomeDir()
	for _, p := range []string{filepath.Join(home, ".config", "systemd", "user", "farmascudo-agent.service"), filepath.Join(home, "Library", "LaunchAgents", "app.farmascudo.agent.plist"),
		"/etc/systemd/system/farmascudo-agent.service", "/Library/LaunchDaemons/app.farmascudo.agent.plist"} {
		if _, err := os.Stat(p); err == nil {
			return true
		}
	}
	return false
}

// sudoHelper: comando per i permessi di amministratore con finestra grafica (pkexec su Linux, finestra di macOS).
func sudoHelper(dest string) string {
	if isAdmin() {
		return ""
	}
	if runtime.GOOS == "darwin" {
		h := filepath.Join(dest, ".fs-sudo")
		_ = os.WriteFile(h, []byte(`#!/bin/sh
cmd=""; for a in "$@"; do q=$(printf '%s' "$a" | sed "s/'/'\\\\''/g"); cmd="$cmd '$q'"; done
cmd=$(printf '%s' "$cmd" | sed 's/\\/\\\\/g; s/"/\\"/g')
exec osascript -e "do shell script \"$cmd\" with administrator privileges"
`), 0o755)
		return h
	}
	if p := lookPath("pkexec"); p != "" {
		return p
	}
	return "sudo"
}

// installScript: script dei servizi nel programma installato (installer/install.sh; install.sh nelle versioni precedenti).
func installScript(dest string) string {
	for _, p := range []string{filepath.Join(dest, "installer", "install.sh"), filepath.Join(dest, "install.sh")} {
		if _, err := os.Stat(p); err == nil {
			return p
		}
	}
	return ""
}

func installServices(node, dest string, o Options) error {
	script := installScript(dest)
	if script == "" {
		return fmt.Errorf("programma incompleto: manca installer/install.sh")
	}
	args := []string{script}
	if o.Mode == "join" {
		args = append(args, "--hub", o.Hub)
		if o.Code != "" {
			args = append(args, "--code", o.Code)
		}
	}
	if o.Name != "" {
		args = append(args, "--name", o.Name)
	}
	if o.System {
		args = append(args, "--system")
	}
	c := exec.Command("sh", args...)
	c.Dir = dest
	c.Env = append(os.Environ(), "FS_NO_OPEN=1", "FS_SUDO="+sudoHelper(dest), "PATH="+filepath.Dir(node)+string(os.PathListSeparator)+os.Getenv("PATH"))
	out, err := c.CombinedOutput()
	if err != nil {
		lines := strings.Split(strings.TrimSpace(string(out)), "\n")
		return fmt.Errorf("installazione dei servizi non riuscita: %s", lines[len(lines)-1])
	}
	return nil
}

func removeAll(dest string) error {
	if script := installScript(dest); script != "" {
		c := exec.Command("sh", script, "--uninstall")
		c.Env = append(os.Environ(), "FS_SUDO="+sudoHelper(dest))
		_ = c.Run()
	}
	if runtime.GOOS == "linux" {
		var files []string
		for _, b := range browserTable() {
			if _, err := os.Stat(filepath.Join(b.Policy, "farmascudo.json")); err == nil {
				files = append(files, filepath.Join(b.Policy, "farmascudo.json"))
			}
		}
		if len(files) > 0 {
			_ = privileged("rm -f '" + strings.Join(files, "' '") + "'")
		}
	}
	return os.RemoveAll(dest)
}

/* ------------------------------------------------------------ browser ed estensione */
type Browser struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Auto   bool   `json:"auto"`
	Bin    string `json:"-"`
	Policy string `json:"-"`
	App    string `json:"-"`
	Page   string `json:"-"`
}

func browserTable() []Browser {
	if runtime.GOOS == "darwin" {
		return []Browser{{ID: "chrome", Name: "Google Chrome", App: "Google Chrome", Page: "chrome://extensions"}, {ID: "edge", Name: "Microsoft Edge", App: "Microsoft Edge", Page: "edge://extensions"},
			{ID: "brave", Name: "Brave", App: "Brave Browser", Page: "brave://extensions"}}
	}
	return []Browser{
		{ID: "chrome", Name: "Google Chrome", Bin: firstBin("google-chrome", "google-chrome-stable"), Policy: "/etc/opt/chrome/policies/managed", Page: "chrome://extensions"},
		{ID: "chromium", Name: "Chromium", Bin: firstBin("chromium", "chromium-browser", "/snap/bin/chromium"), Policy: "/etc/chromium/policies/managed", Page: "chrome://extensions"},
		{ID: "chromium-deb", Name: "Chromium", Bin: firstBin("chromium-browser"), Policy: "/etc/chromium-browser/policies/managed", Page: "chrome://extensions"},
		{ID: "brave", Name: "Brave", Bin: firstBin("brave-browser", "brave"), Policy: "/etc/brave/policies/managed", Page: "brave://extensions"},
		{ID: "edge", Name: "Microsoft Edge", Bin: firstBin("microsoft-edge", "microsoft-edge-stable"), Policy: "/etc/opt/edge/policies/managed", Page: "edge://extensions"},
		// Derivati di Chromium che leggono i criteri di Chromium
		{ID: "thorium", Name: "Thorium", Bin: firstBin("thorium-browser", "thorium"), Policy: "/etc/chromium/policies/managed", Page: "chrome://extensions"},
		{ID: "vivaldi", Name: "Vivaldi", Bin: firstBin("vivaldi", "vivaldi-stable"), Policy: "/etc/opt/vivaldi/policies/managed", Page: "vivaldi://extensions"},
		{ID: "opera", Name: "Opera", Bin: firstBin("opera"), Policy: "/etc/opt/opera/policies/managed", Page: "opera://extensions"},
	}
}

func detectBrowsers() []Browser {
	out := []Browser{}
	home, _ := os.UserHomeDir()
	for _, b := range browserTable() {
		if runtime.GOOS == "darwin" {
			if _, err := os.Stat("/Applications/" + b.App + ".app"); err != nil {
				if _, err := os.Stat(filepath.Join(home, "Applications", b.App+".app")); err != nil {
					continue
				}
			}
			b.Auto = false // macOS: installazione automatica solo con MDM
		} else {
			if b.Bin == "" || (b.ID == "chromium-deb" && len(out) > 0 && out[len(out)-1].ID == "chromium") {
				continue
			}
			b.Auto = true // Linux: criteri gestiti del browser
		}
		out = append(out, b)
	}
	return out
}

func privileged(script string) error {
	if isAdmin() {
		return exec.Command("sh", "-c", script).Run()
	}
	if runtime.GOOS == "darwin" {
		return exec.Command("osascript", "-e", fmt.Sprintf("do shell script %q with administrator privileges", script)).Run()
	}
	if p := lookPath("pkexec"); p != "" {
		return exec.Command(p, "sh", "-c", script).Run()
	}
	return fmt.Errorf("permessi di amministratore non disponibili")
}

func installExtension(base string, ids []string) (string, string) {
	var sel []Browser
	for _, b := range detectBrowsers() {
		if contains(ids, b.ID) {
			sel = append(sel, b)
		}
	}
	if len(sel) == 0 {
		return "done", "Nessun browser selezionato"
	}
	if runtime.GOOS == "darwin" {
		return "warn", "Ultimo passo da fare a mano: macOS consente l'installazione automatica solo sui Mac gestiti (MDM)"
	}
	var info struct{ ID, UpdateUrl string }
	if err := getJSON(base+"/api/extension", &info); err != nil || info.ID == "" {
		return "warn", "Centro di controllo non raggiungibile: estensione da caricare a mano"
	}
	policy := fmt.Sprintf(`{"ExtensionInstallForcelist":["%s;%s"]}`, info.ID, info.UpdateUrl)
	var script []string
	var names []string
	seen := map[string]bool{}
	for _, b := range sel {
		names = append(names, b.Name)
		if seen[b.Policy] {
			continue
		}
		seen[b.Policy] = true
		script = append(script, fmt.Sprintf("mkdir -p '%s' && printf '%%s' '%s' > '%s/farmascudo.json' && chmod 644 '%s/farmascudo.json'", b.Policy, policy, b.Policy, b.Policy))
	}
	if err := privileged(strings.Join(script, " && ")); err != nil {
		return "warn", "Permessi non concessi: estensione da caricare a mano"
	}
	return "done", "Installata in " + strings.Join(names, ", ") + ": si attiva al prossimo avvio del browser"
}

func openExtensionsPage(id string) {
	for _, b := range detectBrowsers() {
		if b.ID == id || id == "" {
			if runtime.GOOS == "darwin" {
				_ = exec.Command("osascript", "-e", fmt.Sprintf(`tell application %q to open location %q`, b.App, b.Page), "-e", fmt.Sprintf(`tell application %q to activate`, b.App)).Start()
			} else {
				_ = exec.Command(b.Bin, b.Page).Start()
			}
			return
		}
	}
}

/* ------------------------------------------------------------ finestre e utilità */
func openWindow(url string) {
	if runtime.GOOS == "darwin" {
		for _, app := range []string{"Google Chrome", "Microsoft Edge", "Brave Browser"} {
			if _, err := os.Stat("/Applications/" + app + ".app"); err == nil {
				if exec.Command("open", "-na", app, "--args", "--app="+url, "--window-size=600,780").Start() == nil {
					return
				}
			}
		}
		openURL(url)
		return
	}
	for _, b := range browserTable() {
		if b.Bin != "" && exec.Command(b.Bin, "--app="+url, "--window-size=600,780").Start() == nil {
			return
		}
	}
	openURL(url)
}
func openURL(url string) {
	if runtime.GOOS == "darwin" {
		_ = exec.Command("open", url).Start()
	} else {
		_ = exec.Command("xdg-open", url).Start()
	}
}
func openFolder(p string) { openURL(p) }
func copyText(s string) {
	for _, c := range [][]string{{"pbcopy"}, {"wl-copy"}, {"xclip", "-selection", "clipboard"}, {"xsel", "--clipboard", "--input"}} {
		if lookPath(c[0]) != "" {
			cmd := exec.Command(c[0], c[1:]...)
			cmd.Stdin = strings.NewReader(s)
			if cmd.Run() == nil {
				return
			}
		}
	}
}
func showError(msg string) {
	if runtime.GOOS == "darwin" {
		_ = exec.Command("osascript", "-e", fmt.Sprintf(`display dialog %q with title "FarmaScudo" buttons {"OK"}`, msg)).Run()
	} else if lookPath("zenity") != "" {
		_ = exec.Command("zenity", "--error", "--title=FarmaScudo", "--text="+msg).Run()
	}
}

func firstBin(names ...string) string {
	for _, n := range names {
		if p := lookPath(n); p != "" {
			return p
		}
	}
	return ""
}
func contains(list []string, s string) bool {
	for _, x := range list {
		if x == s {
			return true
		}
	}
	return false
}
