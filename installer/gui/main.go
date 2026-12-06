// FarmaScudo – installatore con interfaccia grafica (Windows .exe, macOS .app, Linux).
//
// L'interfaccia è una pagina HTML incorporata, mostrata in una finestra dedicata (Edge/Chrome in modalità app,
// oppure il browser predefinito). Un solo pulsante "Installa"; "Personalizza" per le configurazioni avanzate.
// La configurazione preimpostata (centro di controllo, codice di collegamento) è accodata all'eseguibile
// dal centro di controllo al momento del download.
package main

import (
	"bytes"
	"crypto/rand"
	"embed"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"
)

//go:embed ui/index.html
var uiFS embed.FS

// version: impostata in compilazione da scripts/build-installers.mjs (-X main.version=…) con la versione di package.json
var version = "1.2.0"

// Config preimpostata (accodata all'eseguibile, oppure config.json accanto per il pacchetto macOS).
type Config struct {
	Hub    string `json:"hub"`    // vuoto = questo computer diventa il centro di controllo
	Code   string `json:"code"`   // codice di collegamento (6 cifre)
	Name   string `json:"name"`   // nome del computer
	System bool   `json:"system"` // blocco di sistema per tutte le app
	Source string `json:"source"` // archivio del programma (centro di controllo o GitHub)
	SubDir string `json:"subdir"` // cartella del programma dentro l'archivio
	Store  struct {
		Chrome string `json:"chrome"`
		Edge   string `json:"edge"`
	} `json:"store"`
}

// Opzioni scelte nell'interfaccia.
type Options struct {
	Mode      string   `json:"mode"` // "hub" (questo computer è il centro) | "join"
	Hub       string   `json:"hub"`
	Code      string   `json:"code"`
	Name      string   `json:"name"`
	System    bool     `json:"system"`
	Extension bool     `json:"extension"`
	Browsers  []string `json:"browsers"`
}

const githubSource = "https://github.com/GritHat/farmascudo/archive/refs/heads/main"
const githubSubdir = "farmascudo-main"
const nodeVersion = "v22.12.0"

var (
	cfg      Config
	token    string
	lastPing = time.Now()
	job      = &Job{}
)

/* ------------------------------------------------------------ configurazione */
func readConfig() Config {
	exe, _ := os.Executable()
	// 1) dati accodati all'eseguibile dal centro di controllo
	c, _ := appendedConfig(exe)
	// 2) config.json accanto all'eseguibile o nelle risorse del pacchetto macOS
	if c.Hub == "" && c.Source == "" {
		for _, p := range []string{filepath.Join(filepath.Dir(exe), "config.json"), filepath.Join(filepath.Dir(exe), "..", "Resources", "config.json")} {
			if b, err := os.ReadFile(p); err == nil {
				_ = json.Unmarshal(b, &c)
				break
			}
		}
	}
	if c.Source == "" {
		ext := ".tar.gz"
		if runtime.GOOS == "windows" {
			ext = ".zip"
		}
		c.Source, c.SubDir = githubSource+ext, githubSubdir
	}
	if c.Name == "" {
		c.Name, _ = os.Hostname()
	}
	return c
}

// appendedConfig legge la configurazione accodata a un file: [json][lunghezza uint32 little endian]["FSCONF01"].
func appendedConfig(path string) (Config, bool) {
	c := Config{}
	f, err := os.Open(path)
	if err != nil {
		return c, false
	}
	defer f.Close()
	st, err := f.Stat()
	if err != nil || st.Size() <= 12 {
		return c, false
	}
	tail := make([]byte, 12)
	if _, err := f.ReadAt(tail, st.Size()-12); err != nil || string(tail[4:]) != "FSCONF01" {
		return c, false
	}
	n := int64(binary.LittleEndian.Uint32(tail[:4]))
	if n <= 0 || n >= 65536 || n > st.Size()-12 {
		return c, false
	}
	buf := make([]byte, n)
	if _, err := f.ReadAt(buf, st.Size()-12-n); err != nil || json.Unmarshal(buf, &c) != nil {
		return Config{}, false
	}
	return c, true
}

/* ------------------------------------------------------------ avanzamento */
type Step struct {
	ID     string `json:"id"`
	Label  string `json:"label"`
	Status string `json:"status"` // run | done | warn | error
	Detail string `json:"detail,omitempty"`
}
type Job struct {
	mu       sync.Mutex
	Running  bool              `json:"running"`
	Done     bool              `json:"done"`
	Failed   bool              `json:"failed"`
	Steps    []Step            `json:"steps"`
	Result   map[string]string `json:"result"`
	Progress float64           `json:"progress"`
}

func (j *Job) step(id, label, status, detail string) {
	j.mu.Lock()
	defer j.mu.Unlock()
	for i := range j.Steps {
		if j.Steps[i].ID == id {
			j.Steps[i].Status, j.Steps[i].Detail = status, detail
			if label != "" {
				j.Steps[i].Label = label
			}
			return
		}
	}
	j.Steps = append(j.Steps, Step{ID: id, Label: label, Status: status, Detail: detail})
}
func (j *Job) set(k, v string)    { j.mu.Lock(); j.Result[k] = v; j.mu.Unlock() }
func (j *Job) progress(p float64) { j.mu.Lock(); j.Progress = p; j.mu.Unlock() }
func (j *Job) snapshot() []byte   { j.mu.Lock(); defer j.mu.Unlock(); b, _ := json.Marshal(j); return b }

/* ------------------------------------------------------------ server dell'interfaccia */
func main() {
	cfg = readConfig()
	if handled := platformArgs(os.Args[1:]); handled {
		return
	}
	// Disinstallazione senza interfaccia (per i test): FarmaScudo-Installa --uninstall
	if len(os.Args) > 1 && os.Args[1] == "--uninstall" {
		if err := removeAll(destDir()); err != nil {
			fmt.Println("Disinstallazione non completa:", err)
			os.Exit(1)
		}
		fmt.Println("FarmaScudo è stato disinstallato. Riavvia il browser per rimuovere l'estensione installata automaticamente.")
		return
	}
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	token = hex.EncodeToString(b)

	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		fatal("Impossibile avviare l'installatore: " + err.Error())
	}
	mux := http.NewServeMux()
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" || r.URL.Query().Get("t") != token {
			http.NotFound(w, r)
			return
		}
		page, _ := uiFS.ReadFile("ui/index.html")
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Content-Security-Policy", "default-src 'self' 'unsafe-inline'; img-src 'self' data:")
		_, _ = w.Write(bytes.Replace(page, []byte("__TOKEN__"), []byte(token), 1))
	})
	api := func(path string, h func(w http.ResponseWriter, r *http.Request)) {
		mux.HandleFunc(path, func(w http.ResponseWriter, r *http.Request) {
			if r.Header.Get("X-Token") != token {
				http.Error(w, "non autorizzato", http.StatusForbidden)
				return
			}
			lastPing = time.Now()
			w.Header().Set("Content-Type", "application/json")
			h(w, r)
		})
	}
	api("/api/speak", func(w http.ResponseWriter, r *http.Request) {
		var b struct {
			Text string `json:"text"`
			Stop bool   `json:"stop"`
		}
		_ = json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&b)
		if b.Stop {
			stopSpeaking()
			_, _ = w.Write([]byte(`{"ok":true}`))
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]bool{"ok": speakText(b.Text)})
	})
	api("/api/state", func(w http.ResponseWriter, r *http.Request) {
		st := map[string]any{"os": runtime.GOOS, "arch": runtime.GOARCH, "version": version, "config": cfg,
			"browsers": detectBrowsers(), "installed": isInstalled(), "dest": destDir(), "admin": isAdmin()}
		_ = json.NewEncoder(w).Encode(st)
	})
	api("/api/install", func(w http.ResponseWriter, r *http.Request) {
		var o Options
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&o); err != nil {
			http.Error(w, `{"error":"richiesta non valida"}`, 400)
			return
		}
		job.mu.Lock()
		if job.Running {
			job.mu.Unlock()
			_, _ = w.Write([]byte(`{"ok":false}`))
			return
		}
		job.Running, job.Done, job.Failed, job.Steps, job.Result, job.Progress = true, false, false, nil, map[string]string{}, 0
		job.mu.Unlock()
		go install(o)
		_, _ = w.Write([]byte(`{"ok":true}`))
	})
	api("/api/uninstall", func(w http.ResponseWriter, r *http.Request) {
		job.mu.Lock()
		job.Running, job.Done, job.Failed, job.Steps, job.Result, job.Progress = true, false, false, nil, map[string]string{}, 0
		job.mu.Unlock()
		go uninstall()
		_, _ = w.Write([]byte(`{"ok":true}`))
	})
	api("/api/progress", func(w http.ResponseWriter, r *http.Request) { _, _ = w.Write(job.snapshot()) })
	api("/api/open", func(w http.ResponseWriter, r *http.Request) {
		var q struct{ What, Browser, URL string }
		_ = json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&q)
		switch q.What {
		case "app":
			openURL(q.URL)
		case "extensions":
			openExtensionsPage(q.Browser)
		case "folder":
			openFolder(filepath.Join(destDir(), "extension"))
		case "copy":
			copyText(filepath.Join(destDir(), "extension"))
		}
		_, _ = w.Write([]byte(`{"ok":true}`))
	})
	api("/api/ping", func(w http.ResponseWriter, r *http.Request) { _, _ = w.Write([]byte(`{}`)) })
	api("/api/quit", func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{}`))
		go func() { time.Sleep(300 * time.Millisecond); os.Exit(0) }()
	})

	url := fmt.Sprintf("http://%s/?t=%s", ln.Addr().String(), token)
	if os.Getenv("FS_NO_WINDOW") != "" { // solo per i test automatici
		fmt.Println(url)
	} else {
		go func() { time.Sleep(200 * time.Millisecond); openWindow(url) }()
	}
	// Chiude l'installatore quando la finestra non risponde più (e non sta installando)
	go func() {
		for range time.Tick(5 * time.Second) {
			job.mu.Lock()
			running := job.Running
			job.mu.Unlock()
			if !running && time.Since(lastPing) > 45*time.Second {
				os.Exit(0)
			}
		}
	}()
	_ = http.Serve(ln, mux)
}

/* ------------------------------------------------------------ installazione */
func install(o Options) {
	defer func() {
		job.mu.Lock()
		job.Running, job.Done = false, true
		job.mu.Unlock()
	}()
	fail := func(id, msg string) {
		job.step(id, "", "error", msg)
		job.mu.Lock()
		job.Failed = true
		job.mu.Unlock()
	}
	dest := destDir()
	if o.Mode == "join" {
		o.Hub = strings.TrimRight(strings.TrimSpace(o.Hub), "/")
		if !strings.HasPrefix(o.Hub, "http") {
			fail("prep", "Indirizzo del centro di controllo non valido")
			return
		}
		if cfg.Hub == "" || cfg.Hub != o.Hub { // collegamento a un centro indicato a mano: scarica da lì
			ext := "tar.gz"
			if runtime.GOOS == "windows" {
				ext = "zip"
			}
			cfg.Source, cfg.SubDir = o.Hub+"/dist/farmascudo."+ext, "farmascudo"
		}
	} else {
		o.Hub, o.Code = "", ""
	}

	// 1. Node.js
	job.step("node", "Motore di FarmaScudo (Node.js)", "run", "")
	node, err := ensureNode(dest)
	if err != nil {
		fail("node", "Download non riuscito: "+err.Error())
		return
	}
	job.step("node", "", "done", "")
	job.progress(.25)

	// 2. Programma
	job.step("app", "Download di FarmaScudo", "run", "")
	if err := fetchProgram(dest); err != nil {
		fail("app", "Download non riuscito: "+err.Error())
		return
	}
	// Motore e dati copiati nell'app e nell'estensione (servono anche se l'archivio viene da GitHub)
	if err := buildProgram(node, dest); err != nil {
		fail("app", "Preparazione non riuscita: "+err.Error())
		return
	}
	job.step("app", "", "done", dest)
	job.progress(.5)

	// 3. Servizi con avvio automatico
	label := "Servizio di sistema"
	if o.Mode != "join" {
		label = "Centro di controllo e servizio di sistema"
	}
	job.step("svc", label, "run", "")
	if os.Getenv("FS_DRY_RUN") != "" { // solo per i test automatici: niente servizi né criteri
		job.step("svc", "", "done", "prova: servizi non installati")
		job.step("ext", "Estensione nei browser", "warn", "prova: nessuna modifica ai browser")
		job.set("manualExtension", "1")
		job.set("app", "http://127.0.0.1:8080/app/")
		job.progress(1)
		return
	}
	if err := installServices(node, dest, o); err != nil {
		fail("svc", err.Error())
		return
	}
	detail := "Si avvia da solo a ogni accensione"
	if o.System {
		detail += " · blocco dei siti per tutti i browser e le app"
	}
	job.step("svc", "", "done", detail)
	job.progress(.75)

	base := o.Hub
	if base == "" {
		base = "http://127.0.0.1:8080"
	}
	job.set("app", base+"/app/")
	waitHTTP(base+"/api/hello", 25*time.Second)

	// 4. Estensione nei browser
	if !o.Extension && len(detectBrowsers()) == 0 {
		job.step("ext", "Estensione nei browser", "warn", "Nessun browser compatibile trovato: FarmaScudo funziona con Chrome, Edge, Brave, Chromium, Thorium, Vivaldi e Opera. Firefox non è ancora supportato.")
	}
	if o.Extension {
		job.step("ext", "Estensione nei browser", "run", "")
		status, msg := installExtension(base, o.Browsers)
		job.step("ext", "", status, msg)
		if status == "warn" {
			job.set("manualExtension", "1")
		}
	}
	job.progress(1)
	job.step("end", "FarmaScudo è pronto", "done", "")
}

func uninstall() {
	defer func() { job.mu.Lock(); job.Running, job.Done = false, true; job.mu.Unlock() }()
	job.step("rm", "Rimozione di FarmaScudo", "run", "")
	if err := removeAll(destDir()); err != nil {
		job.step("rm", "", "error", err.Error())
		job.mu.Lock()
		job.Failed = true
		job.mu.Unlock()
		return
	}
	job.step("rm", "", "done", "Servizi, avvio automatico e programma rimossi. L'estensione si rimuove dalla pagina delle estensioni del browser.")
	job.set("uninstalled", "1")
}

func waitHTTP(url string, max time.Duration) bool {
	c := http.Client{Timeout: 2 * time.Second}
	for end := time.Now().Add(max); time.Now().Before(end); time.Sleep(time.Second) {
		if r, err := c.Get(url); err == nil {
			r.Body.Close()
			if r.StatusCode == 200 {
				return true
			}
		}
	}
	return false
}

func getJSON(url string, v any) error {
	c := http.Client{Timeout: 8 * time.Second}
	r, err := c.Get(url)
	if err != nil {
		return err
	}
	defer r.Body.Close()
	if r.StatusCode != 200 {
		return fmt.Errorf("HTTP %d", r.StatusCode)
	}
	return json.NewDecoder(r.Body).Decode(v)
}

func fatal(msg string) {
	fmt.Fprintln(os.Stderr, msg)
	showError(msg)
	os.Exit(1)
}
