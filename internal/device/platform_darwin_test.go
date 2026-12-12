//go:build darwin

package device

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestDarwinEjectTreatsVanishedVolumeAsSuccessAndExplainsFailures(t *testing.T) {
	parent := t.TempDir()
	root := filepath.Join(parent, "Kindle")
	if err := os.MkdirAll(filepath.Join(root, "documents"), 0755); err != nil {
		t.Fatal(err)
	}
	m := testManager(root, "usb-1", 100)
	m.command = func(context.Context, string, ...string) ([]byte, error) {
		_, err := exec.Command("sh", "-c", "echo 'Volume Kindle failed to eject: dissented by PID 42 (/usr/bin/reader)' >&2; exit 1").Output()
		return nil, err
	}
	err := m.Eject(context.Background(), selected(root, "usb-1"))
	if err == nil || !strings.Contains(err.Error(), "dissented by PID 42") || strings.Contains(err.Error(), "exit status") {
		t.Fatalf("eject error = %v, want diskutil's reason", err)
	}

	m.command = func(context.Context, string, ...string) ([]byte, error) {
		if err := os.RemoveAll(root); err != nil {
			t.Fatal(err)
		}
		return nil, errors.New("diskutil: signal: killed")
	}
	if err := m.Eject(context.Background(), selected(root, "usb-1")); err != nil {
		t.Fatalf("eject of a volume that unmounted anyway = %v, want success", err)
	}
}
