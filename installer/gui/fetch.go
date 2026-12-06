package main

import (
	"archive/tar"
	"archive/zip"
	"compress/gzip"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"
)

// download scarica un URL in un file temporaneo, con nuovi tentativi.
func download(url string) (string, error) {
	var last error
	for try := 0; try < 3; try++ {
		f, err := os.CreateTemp("", "farmascudo-*")
		if err != nil {
			return "", err
		}
		c := http.Client{Timeout: 10 * time.Minute}
		r, err := c.Get(url)
		if err == nil && r.StatusCode != 200 {
			err = fmt.Errorf("HTTP %d", r.StatusCode)
			r.Body.Close()
		}
		if err == nil {
			_, err = io.Copy(f, r.Body)
			r.Body.Close()
		}
		f.Close()
		if err == nil {
			return f.Name(), nil
		}
		os.Remove(f.Name())
		last = err
		time.Sleep(time.Duration(try+1) * 2 * time.Second)
	}
	return "", last
}

// extract estrae un .zip o .tar.gz in dest, togliendo il prefisso indicato (es. "farmascudo/").
// insideDir dice se path è dentro dir (o è dir stessa).
func insideDir(dir, path string) bool {
	rel, err := filepath.Rel(filepath.Clean(dir), filepath.Clean(path))
	return err == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator)) && !filepath.IsAbs(rel)
}

// extract estrae un archivio zip o tar.gz in dest, tenendo solo i file sotto prefix (che viene tolto dai percorsi).
// Nomi con "..", percorsi assoluti e collegamenti che escono da dest vengono ignorati.
func extract(archive, dest, prefix string) error {
	prefix = strings.Trim(filepath.ToSlash(prefix), "/")
	place := func(name string) (string, bool) {
		name = filepath.ToSlash(name)
		if prefix != "" {
			if !strings.HasPrefix(name, prefix+"/") {
				return "", false
			}
			name = strings.TrimPrefix(name, prefix+"/")
		}
		if name == "" || strings.Contains(name, "..") || strings.HasPrefix(name, "/") {
			return "", false
		}
		p := filepath.Join(dest, filepath.FromSlash(name))
		return p, insideDir(dest, p)
	}
	write := func(path string, r io.Reader, mode os.FileMode) error {
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			return err
		}
		f, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, mode)
		if err != nil {
			return err
		}
		_, err = io.Copy(f, r)
		f.Close()
		return err
	}
	if zr, err := zip.OpenReader(archive); err == nil {
		defer zr.Close()
		for _, f := range zr.File {
			path, ok := place(f.Name)
			if !ok || f.FileInfo().IsDir() {
				continue
			}
			rc, err := f.Open()
			if err != nil {
				return err
			}
			mode := f.Mode().Perm()
			if mode == 0 {
				mode = 0o644
			}
			err = write(path, rc, mode|0o200)
			rc.Close()
			if err != nil {
				return err
			}
		}
		return nil
	}
	fh, err := os.Open(archive)
	if err != nil {
		return err
	}
	defer fh.Close()
	gz, err := gzip.NewReader(fh)
	if err != nil {
		return fmt.Errorf("archivio non valido")
	}
	tr := tar.NewReader(gz)
	for {
		h, err := tr.Next()
		if err == io.EOF {
			return nil
		}
		if err != nil {
			return err
		}
		path, ok := place(h.Name)
		if !ok {
			continue
		}
		switch h.Typeflag {
		case tar.TypeReg:
			if err := write(path, tr, os.FileMode(h.Mode).Perm()|0o200); err != nil {
				return err
			}
		case tar.TypeSymlink:
			// Solo collegamenti relativi che restano nella cartella di destinazione (es. bin/npm di Node.js)
			if !insideDir(dest, filepath.Join(filepath.Dir(path), filepath.FromSlash(h.Linkname))) || filepath.IsAbs(h.Linkname) {
				continue
			}
			_ = os.MkdirAll(filepath.Dir(path), 0o755)
			_ = os.Remove(path)
			_ = os.Symlink(h.Linkname, path)
		}
	}
}

// ensureNode usa Node.js 18+ se già presente, altrimenti scarica la versione ufficiale nella cartella di FarmaScudo.
func ensureNode(dest string) (string, error) {
	local := filepath.Join(dest, "node", "bin", "node")
	if runtime.GOOS == "windows" {
		local = filepath.Join(dest, "node", "node.exe")
	}
	for _, cand := range []string{local, lookPath("node")} {
		if cand == "" {
			continue
		}
		if out, err := command(cand, "-p", "process.versions.node.split('.')[0]").Output(); err == nil {
			if v, _ := strconv.Atoi(strings.TrimSpace(string(out))); v >= 18 {
				return cand, nil
			}
		}
	}
	arch := map[string]string{"amd64": "x64", "arm64": "arm64", "arm": "armv7l"}[runtime.GOARCH]
	osn := map[string]string{"windows": "win", "darwin": "darwin", "linux": "linux"}[runtime.GOOS]
	ext := ".tar.gz"
	if runtime.GOOS == "windows" {
		ext = ".zip"
	}
	name := fmt.Sprintf("node-%s-%s-%s", nodeVersion, osn, arch)
	file, err := download(fmt.Sprintf("https://nodejs.org/dist/%s/%s%s", nodeVersion, name, ext))
	if err != nil {
		return "", err
	}
	defer os.Remove(file)
	_ = os.RemoveAll(filepath.Join(dest, "node"))
	if err := extract(file, filepath.Join(dest, "node"), name); err != nil {
		return "", err
	}
	return local, nil
}

// fetchProgram scarica FarmaScudo (dal centro di controllo o da GitHub) mantenendo lo stato locale.
func fetchProgram(dest string) error {
	file, err := download(cfg.Source)
	if err != nil {
		return err
	}
	defer os.Remove(file)
	if err := os.MkdirAll(dest, 0o755); err != nil {
		return err
	}
	return extract(file, dest, cfg.SubDir)
}

// buildProgram prepara i componenti generati (app/lib, extension/lib, icone dell'estensione) con scripts/build.mjs.
func buildProgram(node, dest string) error {
	script := filepath.Join(dest, "scripts", "build.mjs")
	if _, err := os.Stat(script); err != nil {
		return nil // pacchetto già pronto (versioni precedenti)
	}
	c := command(node, script)
	c.Dir = dest
	if out, err := c.CombinedOutput(); err != nil {
		lines := strings.Split(strings.TrimSpace(string(out)), "\n")
		return fmt.Errorf("%s", lines[len(lines)-1])
	}
	return nil
}

func lookPath(name string) string {
	p, err := exec.LookPath(name)
	if err != nil {
		return ""
	}
	return p
}
