package main

import (
	"os/exec"
	"regexp"
	"runtime"
	"strings"
	"sync"
)

// Lettura ad alta voce con la voce del sistema: serve quando la finestra dell'installatore (Chrome/Edge in
// modalità app) non ha voci, come su Linux senza --enable-speech-dispatcher.
var (
	speakMu  sync.Mutex
	speakCmd *exec.Cmd
	emojiRe  = regexp.MustCompile(`[\x{1F000}-\x{1FAFF}\x{2600}-\x{27BF}\x{FE0F}]`)
)

func stopSpeaking() {
	speakMu.Lock()
	defer speakMu.Unlock()
	if speakCmd != nil && speakCmd.Process != nil {
		_ = speakCmd.Process.Kill()
	}
	speakCmd = nil
	if runtime.GOOS == "linux" {
		_ = exec.Command("spd-say", "-C").Run()
	}
}

func speakText(text string) bool {
	text = strings.TrimSpace(emojiRe.ReplaceAllString(text, ""))
	if len(text) > 4000 {
		text = text[:4000]
	}
	stopSpeaking()
	if text == "" {
		return false
	}
	var c *exec.Cmd
	switch runtime.GOOS {
	case "linux":
		c = command("spd-say", "-l", "it", "-w", text)
	case "darwin":
		c = command("say", text)
	case "windows":
		c = command("powershell.exe", "-NoProfile", "-NonInteractive", "-Command",
			`Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; `+
				`$v = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like "it*" } | Select-Object -First 1; if ($v) { $s.SelectVoice($v.VoiceInfo.Name) }; `+
				`$s.Speak([Console]::In.ReadToEnd())`)
		c.Stdin = strings.NewReader(text)
	default:
		return false
	}
	if err := c.Start(); err != nil {
		return false
	}
	speakMu.Lock()
	speakCmd = c
	speakMu.Unlock()
	go func() { _ = c.Wait() }()
	return true
}
