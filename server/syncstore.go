package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"sync"
	"time"
)

// syncStore keeps what settings sync needs on disk, in plain files under one
// folder, each replaced whole (written to a temporary file, then renamed):
//
//	tokens.json          {"tokens":{"<sha256 of a device token>":{"user","nick","created","used"}}}
//	settings/<user>.json {"version":n,"data":{...}}  (data null once deleted)
//
// The device tokens themselves are never kept, only their SHA-256.
type syncStore struct {
	dir    string
	mu     sync.Mutex
	tokens map[string]*deviceToken
}

type deviceToken struct {
	User    string `json:"user"`
	Nick    string `json:"nick"`
	Created int64  `json:"created"`
	Used    int64  `json:"used"`
}

type settingsFile struct {
	Version int64           `json:"version"`
	Data    json.RawMessage `json:"data"`
}

const (
	// A device token unused this long stops working.
	tokenLifetime = 180 * 24 * time.Hour
	// Last-used times are written at most this often per token.
	usedEvery = time.Hour
)

var userShape = regexp.MustCompile(`^\d{1,20}$`)

func openSyncStore(dir string) (*syncStore, error) {
	if err := os.MkdirAll(filepath.Join(dir, "settings"), 0o700); err != nil {
		return nil, err
	}
	s := &syncStore{dir: dir, tokens: map[string]*deviceToken{}}
	raw, err := os.ReadFile(filepath.Join(dir, "tokens.json"))
	switch {
	case errors.Is(err, os.ErrNotExist):
	case err != nil:
		return nil, err
	default:
		var file struct {
			Tokens map[string]*deviceToken `json:"tokens"`
		}
		if err := json.Unmarshal(raw, &file); err != nil {
			return nil, fmt.Errorf("tokens.json: %w", err)
		}
		if file.Tokens != nil {
			s.tokens = file.Tokens
		}
	}
	// Writing is checked now, so a folder that can't be written turns sync off at start.
	if err := s.saveTokens(); err != nil {
		return nil, err
	}
	return s, nil
}

// addToken keeps a new device's token (by its hash) for [user].
func (s *syncStore) addToken(hash, user, nick string, now time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	ms := now.UnixMilli()
	s.tokens[hash] = &deviceToken{User: user, Nick: nick, Created: ms, Used: ms}
	return s.saveTokens()
}

// token is the device with this token hash, or nil when there is none or it has expired.
func (s *syncStore) token(hash string, now time.Time) *deviceToken {
	s.mu.Lock()
	defer s.mu.Unlock()
	t := s.tokens[hash]
	if t == nil {
		return nil
	}
	ms := now.UnixMilli()
	if ms-t.Used > tokenLifetime.Milliseconds() {
		delete(s.tokens, hash)
		s.saveTokensOrLog()
		return nil
	}
	if ms-t.Used > usedEvery.Milliseconds() {
		t.Used = ms
		s.saveTokensOrLog()
	}
	copied := *t
	return &copied
}

func (s *syncStore) removeToken(hash string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.tokens[hash]; !ok {
		return nil
	}
	delete(s.tokens, hash)
	return s.saveTokens()
}

// sweep drops expired tokens; it returns how many devices are left.
func (s *syncStore) sweep(now time.Time) int {
	s.mu.Lock()
	defer s.mu.Unlock()
	changed := false
	for hash, t := range s.tokens {
		if now.UnixMilli()-t.Used > tokenLifetime.Milliseconds() {
			delete(s.tokens, hash)
			changed = true
		}
	}
	if changed {
		s.saveTokensOrLog()
	}
	return len(s.tokens)
}

func (s *syncStore) devices() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return len(s.tokens)
}

// settings is the account's stored settings and their version: no file is version 0 with no data.
func (s *syncStore) settings(user string) (settingsFile, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.readSettings(user)
}

// putSettings stores [data] if [version] is the current one, and gives the new version.
// Otherwise it gives the current file and ok false.
func (s *syncStore) putSettings(user string, data json.RawMessage, version int64) (settingsFile, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	current, err := s.readSettings(user)
	if err != nil {
		return settingsFile{}, false, err
	}
	if current.Version != version {
		return current, false, nil
	}
	next := settingsFile{Version: version + 1, Data: data}
	if err := s.writeSettings(user, next); err != nil {
		return settingsFile{}, false, err
	}
	return next, true, nil
}

// deleteSettings removes the account's settings. Only the version number is kept, so a
// device holding an older version can't write over what another put there since.
func (s *syncStore) deleteSettings(user string) (int64, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	current, err := s.readSettings(user)
	if err != nil {
		return 0, err
	}
	next := settingsFile{Version: current.Version + 1, Data: nil}
	return next.Version, s.writeSettings(user, next)
}

func (s *syncStore) settingsPath(user string) (string, error) {
	if !userShape.MatchString(user) {
		return "", fmt.Errorf("not a user id")
	}
	return filepath.Join(s.dir, "settings", user+".json"), nil
}

func (s *syncStore) readSettings(user string) (settingsFile, error) {
	path, err := s.settingsPath(user)
	if err != nil {
		return settingsFile{}, err
	}
	raw, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return settingsFile{}, nil
	}
	if err != nil {
		return settingsFile{}, err
	}
	var f settingsFile
	if err := json.Unmarshal(raw, &f); err != nil {
		return settingsFile{}, fmt.Errorf("settings file: %w", err)
	}
	if string(f.Data) == "null" {
		f.Data = nil
	}
	return f, nil
}

func (s *syncStore) writeSettings(user string, f settingsFile) error {
	path, err := s.settingsPath(user)
	if err != nil {
		return err
	}
	raw, err := json.Marshal(f)
	if err != nil {
		return err
	}
	return writeAtomic(path, raw)
}

func (s *syncStore) saveTokens() error {
	raw, err := json.Marshal(map[string]any{"tokens": s.tokens})
	if err != nil {
		return err
	}
	return writeAtomic(filepath.Join(s.dir, "tokens.json"), raw)
}

func (s *syncStore) saveTokensOrLog() {
	if err := s.saveTokens(); err != nil {
		logf("sync: couldn't save device tokens: %v", err)
	}
}

// writeAtomic replaces [path] whole: a reader sees the old file or the new one, never part of one.
func writeAtomic(path string, data []byte) error {
	tmp, err := os.CreateTemp(filepath.Dir(path), ".tmp-*")
	if err != nil {
		return err
	}
	name := tmp.Name()
	_, err = tmp.Write(data)
	if err == nil {
		err = tmp.Sync()
	}
	if closeErr := tmp.Close(); err == nil {
		err = closeErr
	}
	if err == nil {
		err = os.Rename(name, path)
	}
	if err != nil {
		_ = os.Remove(name)
	}
	return err
}
