//go:build windows

package main

import (
	"encoding/json"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

const createNoWindow = 0x08000000
const detached = 0x00000008

func command(name string, args ...string) *exec.Cmd {
	c := exec.Command(name, args...)
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}
	return c
}

func destDir() string { return filepath.Join(os.Getenv("LOCALAPPDATA"), "FarmaScudo") }
func exePath() string { return filepath.Join(destDir(), "FarmaScudo.exe") }
func isInstalled() bool {
	_, err := os.Stat(filepath.Join(destDir(), "service.json"))
	return err == nil
}
func isAdmin() bool { return command("net", "session").Run() == nil }

/* ------------------------------------------------------------ servizi */
// service.json: cosa avviare in background (centro di controllo, servizio di sistema).
type Service struct {
	Node  string     `json:"node"`
	Procs [][]string `json:"procs"`
	Env   []string   `json:"env,omitempty"`
}

// platformArgs gestisce le modalità non interattive dell'eseguibile.
func platformArgs(args []string) bool {
	if len(args) == 0 {
		return false
	}
	switch args[0] {
	case "--service": // avvio automatico all'accesso: supervisiona i servizi dell'utente
		supervise(filepath.Join(destDir(), "service.json"), filepath.Join(destDir(), "service.pid"))
	case "--service-system": // attività pianificata SYSTEM: servizio con blocco tramite file hosts
		supervise(filepath.Join(destDir(), "service-system.json"), filepath.Join(destDir(), "service-system.pid"))
	case "--elevated-system": // eseguito come amministratore dall'installatore
		err := setupSystemTask()
		_ = os.WriteFile(filepath.Join(destDir(), "system.result"), []byte(errString(err)), 0o644)
	case "--elevated-uninstall":
		_ = command("schtasks", "/End", "/TN", "FarmaScudo Sistema").Run()
		_ = command("schtasks", "/Delete", "/TN", "FarmaScudo Sistema", "/F").Run()
		killPidFile(filepath.Join(destDir(), "service-system.pid"))
		cleanHosts()
		_ = os.WriteFile(filepath.Join(destDir(), "system.result"), []byte("ok"), 0o644)
	default:
		return false
	}
	return true
}

func errString(err error) string {
	if err != nil {
		return err.Error()
	}
	return "ok"
}

// supervise avvia i processi senza finestre e li riavvia se si fermano.
func supervise(cfgFile, pidFile string) {
	b, err := os.ReadFile(cfgFile)
	if err != nil {
		return
	}
	var s Service
	if json.Unmarshal(b, &s) != nil {
		return
	}
	_ = os.WriteFile(pidFile, []byte(strconv.Itoa(os.Getpid())), 0o644)
	done := make(chan struct{})
	for _, p := range s.Procs {
		go func(args []string) {
			for {
				c := command(s.Node, args...)
				c.Dir = destDir()
				c.Env = append(os.Environ(), s.Env...)
				log, _ := os.OpenFile(filepath.Join(destDir(), "farmascudo.log"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
				c.Stdout, c.Stderr = log, log
				_ = c.Run()
				if log != nil {
					log.Close()
				}
				time.Sleep(5 * time.Second)
			}
		}(p)
	}
	<-done
}

func killPidFile(f string) {
	if b, err := os.ReadFile(f); err == nil {
		_ = command("taskkill", "/PID", strings.TrimSpace(string(b)), "/T", "/F").Run()
		_ = os.Remove(f)
	}
}

func setupSystemTask() error {
	if err := command("schtasks", "/Create", "/TN", "FarmaScudo Sistema", "/SC", "ONSTART", "/RU", "SYSTEM", "/RL", "HIGHEST",
		"/TR", fmt.Sprintf(`"%s" --service-system`, exePath()), "/F").Run(); err != nil {
		return fmt.Errorf("attività di sistema non creata")
	}
	return command("schtasks", "/Run", "/TN", "FarmaScudo Sistema").Run()
}

func cleanHosts() {
	p := filepath.Join(os.Getenv("SystemRoot"), "System32", "drivers", "etc", "hosts")
	b, err := os.ReadFile(p)
	if err != nil {
		return
	}
	s := string(b)
	changed := false
	for {
		i := strings.Index(s, "# >>> FarmaScudo")
		if i < 0 {
			break
		}
		j := strings.Index(s[i:], "# <<< FarmaScudo")
		if j < 0 {
			break
		}
		s = s[:i] + s[i+j+len("# <<< FarmaScudo"):]
		changed = true
	}
	if changed {
		_ = os.WriteFile(p, []byte(s), 0o644)
	}
}

// runElevated riavvia questo eseguibile come amministratore (finestra di conferma di Windows) e attende l'esito.
func runElevated(arg string) error {
	res := filepath.Join(destDir(), "system.result")
	_ = os.Remove(res)
	shell := syscall.NewLazyDLL("shell32.dll").NewProc("ShellExecuteW")
	verb, _ := syscall.UTF16PtrFromString("runas")
	file, _ := syscall.UTF16PtrFromString(exePath())
	params, _ := syscall.UTF16PtrFromString(arg)
	r, _, _ := shell.Call(0, uintptr(unsafe.Pointer(verb)), uintptr(unsafe.Pointer(file)), uintptr(unsafe.Pointer(params)), 0, 0)
	if r <= 32 {
		return fmt.Errorf("permessi di amministratore non concessi")
	}
	for end := time.Now().Add(90 * time.Second); time.Now().Before(end); time.Sleep(time.Second) {
		if b, err := os.ReadFile(res); err == nil {
			if string(b) == "ok" {
				return nil
			}
			return fmt.Errorf("%s", b)
		}
	}
	return fmt.Errorf("tempo scaduto in attesa dei permessi di amministratore")
}

func installServices(node, dest string, o Options) error {
	// L'installatore resta nella cartella di FarmaScudo: fa da avvio automatico e da programma di disinstallazione
	self, _ := os.Executable()
	if !strings.EqualFold(self, exePath()) {
		killPidFile(filepath.Join(dest, "service.pid"))
		time.Sleep(500 * time.Millisecond)
		if err := copyFile(self, exePath()); err != nil {
			return fmt.Errorf("copia non riuscita: %v", err)
		}
	} else {
		killPidFile(filepath.Join(dest, "service.pid"))
	}
	agent := []string{filepath.Join(dest, "agent", "agent.mjs")}
	hubURL := o.Hub
	var procs [][]string
	if o.Mode != "join" {
		procs = append(procs, []string{filepath.Join(dest, "hub", "server.mjs"), "8080", "--host", "0.0.0.0"})
		hubURL = "http://127.0.0.1:8080"
	}
	agent = append(agent, "--hub", hubURL)
	if o.Code != "" {
		agent = append(agent, "--code", o.Code)
	}
	if o.Name != "" {
		agent = append(agent, "--name", strings.ReplaceAll(o.Name, " ", "_"))
	}
	if o.System {
		sys := Service{Node: node, Procs: [][]string{append(append([]string{}, agent...), "--hosts", "--no-notify")}, Env: []string{"FARMASCUDO_HOME=" + filepath.Join(os.Getenv("ProgramData"), "FarmaScudo")}}
		if err := writeJSON(filepath.Join(dest, "service-system.json"), sys); err != nil {
			return err
		}
		if err := runElevated("--elevated-system"); err != nil {
			return err
		}
	} else {
		procs = append(procs, agent)
	}
	if err := writeJSON(filepath.Join(dest, "service.json"), Service{Node: node, Procs: procs}); err != nil {
		return err
	}
	// Avvio automatico all'accesso (senza permessi di amministratore) e avvio immediato
	if err := command("reg", "add", `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`, "/v", "FarmaScudo", "/t", "REG_SZ",
		"/d", fmt.Sprintf(`"%s" --service`, exePath()), "/f").Run(); err != nil {
		return fmt.Errorf("avvio automatico non configurato")
	}
	c := exec.Command(exePath(), "--service")
	c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow | detached}
	return c.Start()
}

func removeAll(dest string) error {
	if _, err := os.Stat(filepath.Join(dest, "service-system.json")); err == nil {
		if err := runElevated("--elevated-uninstall"); err != nil {
			return err
		}
	}
	killPidFile(filepath.Join(dest, "service.pid"))
	_ = command("reg", "delete", `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`, "/v", "FarmaScudo", "/f").Run()
	for _, b := range browserTable() {
		for _, id := range []string{cfg.Store.Chrome, cfg.Store.Edge} {
			if id != "" {
				_ = command("reg", "delete", b.Reg+`\`+id, "/f").Run()
			}
		}
	}
	time.Sleep(time.Second)
	// L'eseguibile in uso non si può cancellare: lo rimuove Windows al riavvio
	self, _ := os.Executable()
	entries, _ := os.ReadDir(dest)
	for _, e := range entries {
		p := filepath.Join(dest, e.Name())
		if strings.EqualFold(p, self) {
			continue
		}
		_ = os.RemoveAll(p)
	}
	if !strings.EqualFold(filepath.Dir(self), dest) {
		_ = os.RemoveAll(dest)
	} else {
		mv := syscall.NewLazyDLL("kernel32.dll").NewProc("MoveFileExW")
		p, _ := syscall.UTF16PtrFromString(self)
		mv.Call(uintptr(unsafe.Pointer(p)), 0, 4) // MOVEFILE_DELAY_UNTIL_REBOOT
	}
	return nil
}

/* ------------------------------------------------------------ browser ed estensione */
type Browser struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Auto bool   `json:"auto"` // installazione automatica possibile (estensione pubblicata nello store)
	Path string `json:"-"`
	Reg  string `json:"-"`
	Page string `json:"-"`
	Upd  string `json:"-"`
}

func browserTable() []Browser {
	pf, pf86, lad := os.Getenv("ProgramFiles"), os.Getenv("ProgramFiles(x86)"), os.Getenv("LOCALAPPDATA")
	return []Browser{
		{ID: "edge", Name: "Microsoft Edge", Path: firstExisting(filepath.Join(pf86, `Microsoft\Edge\Application\msedge.exe`), filepath.Join(pf, `Microsoft\Edge\Application\msedge.exe`)),
			Reg: `HKCU\Software\Microsoft\Edge\Extensions`, Page: "edge://extensions", Upd: "https://edge.microsoft.com/extensionwebstorebase/v1/crx"},
		{ID: "chrome", Name: "Google Chrome", Path: firstExisting(filepath.Join(pf, `Google\Chrome\Application\chrome.exe`), filepath.Join(pf86, `Google\Chrome\Application\chrome.exe`), filepath.Join(lad, `Google\Chrome\Application\chrome.exe`)),
			Reg: `HKCU\Software\Google\Chrome\Extensions`, Page: "chrome://extensions", Upd: "https://clients2.google.com/service/update2/crx"},
		{ID: "brave", Name: "Brave", Path: firstExisting(filepath.Join(pf, `BraveSoftware\Brave-Browser\Application\brave.exe`), filepath.Join(lad, `BraveSoftware\Brave-Browser\Application\brave.exe`)),
			Reg: `HKCU\Software\BraveSoftware\Brave-Browser\Extensions`, Page: "brave://extensions", Upd: "https://clients2.google.com/service/update2/crx"},
	}
}

func detectBrowsers() []Browser {
	out := []Browser{}
	for _, b := range browserTable() {
		if b.Path != "" {
			b.Auto = (b.ID == "edge" && cfg.Store.Edge != "") || (b.ID != "edge" && cfg.Store.Chrome != "")
			out = append(out, b)
		}
	}
	return out
}

func installExtension(base string, ids []string) (string, string) {
	var auto, manual []string
	for _, b := range detectBrowsers() {
		if !contains(ids, b.ID) {
			continue
		}
		store := cfg.Store.Chrome
		if b.ID == "edge" {
			store = cfg.Store.Edge
		}
		if store != "" && command("reg", "add", b.Reg+`\`+store, "/v", "update_url", "/t", "REG_SZ", "/d", b.Upd, "/f").Run() == nil {
			auto = append(auto, b.Name)
		} else {
			manual = append(manual, b.Name)
		}
	}
	if len(manual) > 0 {
		return "warn", "Ultimo passo da fare a mano in " + strings.Join(manual, ", ") + " (Windows lo richiede per le estensioni fuori dallo store)"
	}
	if len(auto) > 0 {
		return "done", "Al prossimo avvio di " + strings.Join(auto, ", ") + " premi «Attiva» sull'avviso di FarmaScudo"
	}
	return "done", "Nessun browser selezionato"
}

func openExtensionsPage(id string) {
	for _, b := range detectBrowsers() {
		if b.ID == id || id == "" {
			_ = exec.Command(b.Path, b.Page).Start()
			return
		}
	}
}

/* ------------------------------------------------------------ finestre e utilità */
func openWindow(url string) {
	for _, b := range browserTable() {
		if b.Path != "" && (b.ID == "edge" || b.ID == "chrome") {
			if exec.Command(b.Path, "--app="+url, "--window-size=600,780", "--new-window").Start() == nil {
				return
			}
		}
	}
	openURL(url)
}
func openURL(url string)  { _ = command("rundll32", "url.dll,FileProtocolHandler", url).Start() }
func openFolder(p string) { _ = exec.Command("explorer.exe", p).Start() }
func copyText(s string) {
	c := command("clip")
	in, _ := c.StdinPipe()
	_ = c.Start()
	// clip.exe legge UTF-16 con BOM per i caratteri non ASCII
	u := syscall.StringToUTF16(s)
	buf := []byte{0xFF, 0xFE}
	for _, r := range u[:len(u)-1] {
		buf = append(buf, byte(r), byte(r>>8))
	}
	_, _ = in.Write(buf)
	in.Close()
	_ = c.Wait()
}
func showError(msg string) {
	box := syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW")
	t, _ := syscall.UTF16PtrFromString(msg)
	c, _ := syscall.UTF16PtrFromString("FarmaScudo")
	box.Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(c)), 0x10)
}

func firstExisting(paths ...string) string {
	for _, p := range paths {
		if p != "" {
			if _, err := os.Stat(p); err == nil {
				return p
			}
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
func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	_ = os.MkdirAll(filepath.Dir(dst), 0o755)
	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	_, err = io.Copy(out, in)
	if cerr := out.Close(); err == nil {
		err = cerr
	}
	return err
}
func writeJSON(path string, v any) error {
	b, _ := json.MarshalIndent(v, "", "  ")
	return os.WriteFile(path, b, 0o644)
}
