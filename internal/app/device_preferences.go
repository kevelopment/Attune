package app

import (
	"errors"
	"fmt"

	"attune/internal/model"
)

// DevicePreferences exposes the effective transfer defaults plus whether the
// user has saved an override for this physical device.
type DevicePreferences struct {
	Folders    []string `json:"folders"`
	Formats    []string `json:"formats"`
	Customized bool     `json:"customized"`
}

// applyDevicePreferences replaces profile defaults with saved overrides.
// Devices with fixed transfer settings ignore overrides, including ones saved
// by older versions, so a wrong folder or format cannot hide their books.
func (a *App) applyDevicePreferences(d *model.Device) error {
	if d.FixedTransferSettings {
		return nil
	}
	folders, formats, found, err := a.store.LoadDevicePreferences(d.ID)
	if err != nil || !found {
		return err
	}
	d.BookFolders = folders
	d.TransferFormats = formats
	if d.ProfileID == "generic" {
		d.RequiresExplicitSelection = len(folders) == 0 || len(formats) == 0
	}
	return nil
}

func (a *App) GetDevicePreferences(deviceID string) (DevicePreferences, error) {
	d, err := a.findDevice(deviceID)
	if err != nil {
		return DevicePreferences{}, err
	}
	// findDevice already applied any saved overrides.
	found := false
	if !d.FixedTransferSettings {
		if _, _, found, err = a.store.LoadDevicePreferences(d.ID); err != nil {
			return DevicePreferences{}, err
		}
	}
	folders := append([]string(nil), d.BookFolders...)
	formats := append([]string(nil), d.TransferFormats...)
	if folders == nil {
		folders = []string{}
	}
	if formats == nil {
		formats = []string{}
	}
	return DevicePreferences{Folders: folders, Formats: formats, Customized: found}, nil
}

func (a *App) SaveDevicePreferences(deviceID string, folders, formats []string) error {
	if err := a.ready(); err != nil {
		return err
	}
	d, err := a.findDevice(deviceID)
	if err != nil {
		return err
	}
	if d.FixedTransferSettings {
		return fmt.Errorf("%s transfer settings are managed by Attune", d.Name)
	}
	if len(folders) == 0 {
		return errors.New("add at least one relative book folder")
	}
	if len(formats) == 0 {
		return errors.New("choose at least one format this reader can open")
	}
	if err = a.store.SaveDevicePreferences(d.ID, folders, formats); err != nil {
		return err
	}
	a.event("devices:changed")
	return nil
}

func (a *App) ResetDevicePreferences(deviceID string) error {
	if err := a.ready(); err != nil {
		return err
	}
	d, err := a.findDevice(deviceID)
	if err != nil {
		return err
	}
	if err = a.store.ClearDevicePreferences(d.ID); err != nil {
		return err
	}
	a.event("devices:changed")
	return nil
}
