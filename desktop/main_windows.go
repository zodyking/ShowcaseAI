// The ShowcaseAI window: unpacks the app that travels inside the exe, starts its local service and shows it in a
// native WebView2 window. Closing the window ends everything it started.
package main

import (
	"bufio"
	"crypto/rand"
	_ "embed"
	"encoding/hex"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"
	"unsafe"

	web "github.com/jchv/go-webview2"
	"golang.org/x/sys/windows"
)

//go:embed payload.zip
var payload []byte

const name = "ShowcaseAI"

// What belongs to this PC: the unpacked app, the window's profile, the sealed key and the log.
func stateDir() string {
	base := os.Getenv("LOCALAPPDATA")
	if base == "" {
		base, _ = os.UserCacheDir()
	}
	d := filepath.Join(base, name)
	os.MkdirAll(d, 0700)
	return d
}

// Films live in Documents, also when that folder was moved or is kept in OneDrive.
func filmsDir() string {
	docs, e := windows.KnownFolderPath(windows.FOLDERID_Documents, windows.KF_FLAG_CREATE)
	if e != nil || docs == "" {
		home, _ := os.UserHomeDir()
		docs = filepath.Join(home, "Documents")
	}
	d := filepath.Join(docs, name)
	os.MkdirAll(d, 0700)
	return d
}

func dpapi(in []byte, protect bool) ([]byte, error) {
	if len(in) == 0 {
		return nil, fmt.Errorf("empty key")
	}
	blob, out := windows.DataBlob{Size: uint32(len(in)), Data: &in[0]}, windows.DataBlob{}
	var e error
	if protect {
		e = windows.CryptProtectData(&blob, nil, nil, 0, nil, windows.CRYPTPROTECT_UI_FORBIDDEN, &out)
	} else {
		e = windows.CryptUnprotectData(&blob, nil, nil, 0, nil, windows.CRYPTPROTECT_UI_FORBIDDEN, &out)
	}
	if e != nil {
		return nil, e
	}
	defer windows.LocalFree(windows.Handle(unsafe.Pointer(out.Data)))
	return append([]byte(nil), unsafe.Slice(out.Data, out.Size)...), nil
}

// The key that seals the saved sign-ins. Windows ties it to this account, so a copied folder opens nothing. A key that
// can't be opened any more only means signing in again, so it is replaced.
func deviceKey(dir string) (string, error) {
	f := filepath.Join(dir, "device.sealed")
	if b, e := os.ReadFile(f); e == nil {
		if k, e := dpapi(b, false); e == nil && len(k) == 32 {
			return hex.EncodeToString(k), nil
		}
	}
	k := make([]byte, 32)
	if _, e := rand.Read(k); e != nil {
		return "", e
	}
	p, e := dpapi(k, true)
	if e != nil {
		return "", e
	}
	if e = os.WriteFile(f, p, 0600); e != nil {
		return "", e
	}
	return hex.EncodeToString(k), nil
}

// A second start brings the first window forward: two services would write to the same films.
func alone() bool {
	id, _ := windows.UTF16PtrFromString("Local\\ShowcaseAI-window")
	if _, e := windows.CreateMutex(nil, false, id); e != windows.ERROR_ALREADY_EXISTS {
		return true
	}
	user := windows.NewLazySystemDLL("user32.dll")
	t, _ := windows.UTF16PtrFromString(name)
	if h, _, _ := user.NewProc("FindWindowW").Call(0, uintptr(unsafe.Pointer(t))); h != 0 {
		user.NewProc("ShowWindow").Call(h, 9)
		user.NewProc("SetForegroundWindow").Call(h)
	}
	return false
}

// Everything the service starts, such as the app being filmed, joins this job and ends with the window, even after a crash.
func leash(cmd *exec.Cmd) {
	job, e := windows.CreateJobObject(nil, nil)
	if e != nil {
		return
	}
	info := windows.JOBOBJECT_EXTENDED_LIMIT_INFORMATION{}
	info.BasicLimitInformation.LimitFlags = windows.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
	if _, e = windows.SetInformationJobObject(job, windows.JobObjectExtendedLimitInformation, uintptr(unsafe.Pointer(&info)), uint32(unsafe.Sizeof(info))); e != nil {
		return
	}
	if h, e := windows.OpenProcess(windows.PROCESS_SET_QUOTA|windows.PROCESS_TERMINATE, false, uint32(cmd.Process.Pid)); e == nil {
		windows.AssignProcessToJobObject(job, h)
		windows.CloseHandle(h)
	}
}

func run() error {
	data := stateDir()
	key, e := deviceKey(data)
	if e != nil {
		return e
	}
	app, e := unpack(data, payload)
	if e != nil {
		return e
	}
	logFile := filepath.Join(data, "app.log")
	log, _ := os.Create(logFile)
	defer log.Close()
	cmd := exec.Command(filepath.Join(app, "runtime", "node.exe"), filepath.Join(app, "server", "index.mjs"))
	cmd.Dir = app
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	cmd.Env = append(os.Environ(), "SHOWCASE_DESKTOP=1", "SHOWCASE_HOME="+filmsDir(), "SHOWCASE_STATE="+data, "SHOWCASE_KEY="+key, "NODE_OPTIONS=", "NODE_PATH=")
	cmd.Stderr = log
	stdin, _ := cmd.StdinPipe()
	out, _ := cmd.StdoutPipe()
	if e = cmd.Start(); e != nil {
		return e
	}
	leash(cmd)
	defer func() {
		stdin.Close()
		done := make(chan struct{})
		go func() { cmd.Wait(); close(done) }()
		select {
		case <-done:
		case <-time.After(7 * time.Second):
			cmd.Process.Kill()
		}
	}()
	ready := make(chan string, 1)
	go func() {
		s := bufio.NewScanner(out)
		for s.Scan() {
			if u, ok := strings.CutPrefix(s.Text(), "SHOWCASE_URL "); ok {
				ready <- u
			} else {
				fmt.Fprintln(log, s.Text())
			}
		}
		close(ready)
	}()
	var url string
	select {
	case url = <-ready:
	case <-time.After(120 * time.Second):
	}
	if url == "" {
		return fmt.Errorf("ShowcaseAI could not start.\n\nDetails are in %s", logFile)
	}
	os.Setenv("WEBVIEW2_DEFAULT_BACKGROUND_COLOR", "FF0C0D10") // the launch screen's own colour, not a white flash
	w := web.NewWithOptions(web.WebViewOptions{AutoFocus: true, DataPath: filepath.Join(data, "WebView"), WindowOptions: web.WindowOptions{Title: name, Width: 1440, Height: 900, Center: true, IconId: 1}})
	if w == nil {
		return fmt.Errorf("ShowcaseAI needs the Microsoft Edge WebView2 Runtime. Install it from microsoft.com/edge/webview2 and open ShowcaseAI again.")
	}
	defer w.Destroy()
	w.SetSize(1024, 680, web.HintMin)
	dark := int32(1)
	windows.NewLazySystemDLL("dwmapi.dll").NewProc("DwmSetWindowAttribute").Call(uintptr(w.Window()), 20, uintptr(unsafe.Pointer(&dark)), 4)
	w.Navigate(url)
	w.Run()
	return nil
}

func main() {
	if !alone() {
		return
	}
	if e := run(); e != nil {
		t, _ := windows.UTF16PtrFromString(name)
		m, _ := windows.UTF16PtrFromString(e.Error())
		windows.NewLazySystemDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(m)), uintptr(unsafe.Pointer(t)), 0x10)
		os.Exit(1)
	}
}
