package main

import (
	"archive/tar"
	"archive/zip"
	"bytes"
	"compress/gzip"
	"encoding/binary"
	"encoding/json"
	"os"
	"path/filepath"
	"runtime"
	"testing"
)

type entry struct {
	name, body, link string
	mode             int64
}

func writeTarGz(t *testing.T, entries []entry) string {
	t.Helper()
	var buf bytes.Buffer
	gz := gzip.NewWriter(&buf)
	tw := tar.NewWriter(gz)
	for _, e := range entries {
		h := &tar.Header{Name: e.name, Mode: e.mode, Size: int64(len(e.body)), Typeflag: tar.TypeReg}
		if h.Mode == 0 {
			h.Mode = 0o644
		}
		if e.link != "" {
			h.Typeflag, h.Linkname, h.Size = tar.TypeSymlink, e.link, 0
		}
		if err := tw.WriteHeader(h); err != nil {
			t.Fatal(err)
		}
		if e.link == "" {
			if _, err := tw.Write([]byte(e.body)); err != nil {
				t.Fatal(err)
			}
		}
	}
	tw.Close()
	gz.Close()
	p := filepath.Join(t.TempDir(), "program.tar.gz")
	if err := os.WriteFile(p, buf.Bytes(), 0o644); err != nil {
		t.Fatal(err)
	}
	return p
}

func TestExtractTarGzWithPrefix(t *testing.T) {
	archive := writeTarGz(t, []entry{
		{name: "farmascudo/hub/server.mjs", body: "// hub"},
		{name: "farmascudo/installer/install.sh", body: "#!/bin/sh", mode: 0o755},
		{name: "altro/file.txt", body: "fuori dal programma"},
	})
	dest := t.TempDir()
	if err := extract(archive, dest, "farmascudo"); err != nil {
		t.Fatal(err)
	}
	if b, err := os.ReadFile(filepath.Join(dest, "hub", "server.mjs")); err != nil || string(b) != "// hub" {
		t.Fatalf("hub/server.mjs: %q %v", b, err)
	}
	if _, err := os.Stat(filepath.Join(dest, "file.txt")); !os.IsNotExist(err) {
		t.Fatal("file fuori dal prefisso estratto")
	}
	if runtime.GOOS != "windows" {
		if st, _ := os.Stat(filepath.Join(dest, "installer", "install.sh")); st.Mode().Perm()&0o100 == 0 {
			t.Fatal("permesso di esecuzione perso")
		}
	}
}

func TestExtractRejectsPathTraversal(t *testing.T) {
	root := t.TempDir()
	dest := filepath.Join(root, "dest")
	archive := writeTarGz(t, []entry{
		{name: "p/../../evaso.txt", body: "x"},
		{name: "p/ok.txt", body: "ok"},
	})
	if err := extract(archive, dest, "p"); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(root, "evaso.txt")); !os.IsNotExist(err) {
		t.Fatal("file scritto fuori dalla destinazione")
	}
	if _, err := os.Stat(filepath.Join(dest, "ok.txt")); err != nil {
		t.Fatal(err)
	}
}

func TestExtractSymlinks(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("collegamenti simbolici non usati su Windows")
	}
	root := t.TempDir()
	dest := filepath.Join(root, "dest")
	archive := writeTarGz(t, []entry{
		{name: "node/lib/npm-cli.js", body: "// npm"},
		{name: "node/bin/npm", link: "../lib/npm-cli.js"},
		{name: "node/bin/fuga", link: "../../../"},
		{name: "node/bin/assoluto", link: "/etc/passwd"},
	})
	if err := extract(archive, dest, "node"); err != nil {
		t.Fatal(err)
	}
	if target, err := os.Readlink(filepath.Join(dest, "bin", "npm")); err != nil || target != "../lib/npm-cli.js" {
		t.Fatalf("collegamento di npm: %q %v", target, err)
	}
	for _, n := range []string{"fuga", "assoluto"} {
		if _, err := os.Lstat(filepath.Join(dest, "bin", n)); !os.IsNotExist(err) {
			t.Fatalf("collegamento %s che esce dalla destinazione creato", n)
		}
	}
}

func TestExtractZip(t *testing.T) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for name, body := range map[string]string{"pkg/agent/agent.mjs": "// agent", "pkg/../fuori.txt": "x"} {
		w, _ := zw.Create(name)
		w.Write([]byte(body))
	}
	zw.Close()
	root := t.TempDir()
	archive := filepath.Join(root, "program.zip")
	os.WriteFile(archive, buf.Bytes(), 0o644)
	dest := filepath.Join(root, "dest")
	if err := extract(archive, dest, "pkg"); err != nil {
		t.Fatal(err)
	}
	if b, _ := os.ReadFile(filepath.Join(dest, "agent", "agent.mjs")); string(b) != "// agent" {
		t.Fatal("agent/agent.mjs mancante")
	}
	if _, err := os.Stat(filepath.Join(root, "fuori.txt")); !os.IsNotExist(err) {
		t.Fatal("file scritto fuori dalla destinazione")
	}
}

func TestExtractInvalidArchive(t *testing.T) {
	p := filepath.Join(t.TempDir(), "rotto.tar.gz")
	os.WriteFile(p, []byte("non è un archivio"), 0o644)
	if err := extract(p, t.TempDir(), ""); err == nil {
		t.Fatal("archivio non valido accettato")
	}
}

func appendConfig(t *testing.T, payload []byte) string {
	t.Helper()
	var buf bytes.Buffer
	buf.WriteString("MZ... eseguibile finto ...")
	buf.Write(payload)
	n := make([]byte, 4)
	binary.LittleEndian.PutUint32(n, uint32(len(payload)))
	buf.Write(n)
	buf.WriteString("FSCONF01")
	p := filepath.Join(t.TempDir(), "FarmaScudo-Installa.exe")
	os.WriteFile(p, buf.Bytes(), 0o755)
	return p
}

func TestAppendedConfig(t *testing.T) {
	want := Config{Hub: "http://192.168.1.10:8080", Code: "123456", Name: "PC di casa", System: true}
	payload, _ := json.Marshal(want)
	got, ok := appendedConfig(appendConfig(t, payload))
	if !ok || got.Hub != want.Hub || got.Code != want.Code || got.Name != want.Name || !got.System {
		t.Fatalf("configurazione letta: %+v %v", got, ok)
	}
}

func TestAppendedConfigInvalid(t *testing.T) {
	plain := filepath.Join(t.TempDir(), "senza-config.exe")
	os.WriteFile(plain, []byte("eseguibile senza configurazione accodata"), 0o755)
	if _, ok := appendedConfig(plain); ok {
		t.Fatal("configurazione trovata in un file che non la contiene")
	}
	if _, ok := appendedConfig(appendConfig(t, []byte("{non json"))); ok {
		t.Fatal("JSON non valido accettato")
	}
	// Lunghezza dichiarata più grande del file
	p := appendConfig(t, []byte(`{"hub":"x"}`))
	b, _ := os.ReadFile(p)
	binary.LittleEndian.PutUint32(b[len(b)-12:], 60000)
	os.WriteFile(p, b, 0o755)
	if _, ok := appendedConfig(p); ok {
		t.Fatal("lunghezza non valida accettata")
	}
	if _, ok := appendedConfig(filepath.Join(t.TempDir(), "inesistente")); ok {
		t.Fatal("file inesistente")
	}
}

func TestInsideDir(t *testing.T) {
	d := filepath.Join(t.TempDir(), "dest")
	for p, want := range map[string]bool{
		d:                                 true,
		filepath.Join(d, "a", "b"):        true,
		filepath.Join(d, "..", "x"):       false,
		filepath.Join(d+"-altro", "file"): false,
		filepath.Dir(d):                   false,
	} {
		if got := insideDir(d, p); got != want {
			t.Errorf("insideDir(%q) = %v, atteso %v", p, got, want)
		}
	}
}
