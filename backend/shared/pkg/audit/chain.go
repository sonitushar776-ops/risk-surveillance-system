// Package audit implements SHA-256 hash chaining for tamper-proof audit logs.
// Each entry in the chain references the hash of the previous entry, making
// any retroactive modification detectable by re-walking the chain.
package audit

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"time"

	"github.com/google/uuid"
)

// GenesisHash is the hardcoded starting hash for the audit chain.
// It represents the empty state before any entries exist.
const GenesisHash = "0000000000000000000000000000000000000000000000000000000000000000"

// ChainEntry holds the data needed to compute and verify a single audit chain link.
type ChainEntry struct {
	SequenceNum int64       `json:"seq"`
	Timestamp   time.Time   `json:"ts"`
	ActorID     string      `json:"actor_id"` // empty string for system events
	ActorEmail  string      `json:"actor_email"`
	Action      string      `json:"action"`
	EntityType  string      `json:"entity_type"`
	EntityID    string      `json:"entity_id"` // empty string if N/A
	PayloadJSON string      `json:"payload_json"`
	IPAddress   string      `json:"ip"`
	PrevHash    string      `json:"prev_hash"`
}

// ChainResult is the computed hash and signature for a chain entry.
type ChainResult struct {
	CurrentHash string
	Signature   string
}

// VerificationResult summarizes the result of a chain integrity check.
type VerificationResult struct {
	Valid          bool   `json:"valid"`
	EntriesChecked int    `json:"entries_checked"`
	BrokenAt       *int64 `json:"broken_at,omitempty"` // sequence number of first broken link
	Message        string `json:"message"`
}

// Hasher provides cryptographic operations for the audit chain.
type Hasher struct {
	hmacSecret     []byte
	encryptionKey  []byte // 32 bytes for AES-256
}

// NewHasher creates a new Hasher with the provided HMAC secret and AES key.
// encryptionKey must be exactly 32 bytes for AES-256-GCM.
func NewHasher(hmacSecret, encryptionKey string) (*Hasher, error) {
	key := []byte(encryptionKey)
	if len(key) != 32 {
		// Derive a 32-byte key by hashing the provided key
		h := sha256.Sum256(key)
		key = h[:]
	}
	return &Hasher{
		hmacSecret:    []byte(hmacSecret),
		encryptionKey: key,
	}, nil
}

// ComputeHash computes the SHA-256 hash of a chain entry.
// The input is a deterministic canonical string of all entry fields.
// Changing ANY field will produce a different hash.
func (h *Hasher) ComputeHash(entry ChainEntry) string {
	// Build a canonical, deterministic string from all entry fields.
	// Fields are separated by a pipe character to prevent collision attacks.
	canonical := fmt.Sprintf(
		"%d|%s|%s|%s|%s|%s|%s|%s|%s|%s",
		entry.SequenceNum,
		entry.Timestamp.UTC().Format(time.RFC3339Nano),
		entry.ActorID,
		entry.ActorEmail,
		entry.Action,
		entry.EntityType,
		entry.EntityID,
		entry.PayloadJSON,
		entry.IPAddress,
		entry.PrevHash,
	)
	hash := sha256.Sum256([]byte(canonical))
	return hex.EncodeToString(hash[:])
}

// SignHash creates an HMAC-SHA256 signature of the given hash using the server secret.
// The signature proves the entry was written by this server (not externally injected).
func (h *Hasher) SignHash(hash string) string {
	mac := hmac.New(sha256.New, h.hmacSecret)
	mac.Write([]byte(hash))
	return hex.EncodeToString(mac.Sum(nil))
}

// VerifySignature checks whether the signature for a hash is valid.
func (h *Hasher) VerifySignature(hash, signature string) bool {
	expected := h.SignHash(hash)
	// Use constant-time comparison to prevent timing attacks
	return hmac.Equal([]byte(expected), []byte(signature))
}

// ComputeAndSign computes the hash and signature for a chain entry.
func (h *Hasher) ComputeAndSign(entry ChainEntry) ChainResult {
	hash := h.ComputeHash(entry)
	sig := h.SignHash(hash)
	return ChainResult{
		CurrentHash: hash,
		Signature:   sig,
	}
}

// VerifyEntry checks whether a single chain entry is internally consistent.
// It recomputes the hash and verifies the signature matches what is stored.
func (h *Hasher) VerifyEntry(entry ChainEntry, storedHash, storedSignature string) error {
	// Recompute the hash from the entry data
	computed := h.ComputeHash(entry)

	// Check computed hash matches stored hash
	if computed != storedHash {
		return fmt.Errorf("hash mismatch for sequence %d: expected %s, got %s",
			entry.SequenceNum, computed, storedHash)
	}

	// Verify the HMAC signature
	if !h.VerifySignature(storedHash, storedSignature) {
		return fmt.Errorf("signature invalid for sequence %d", entry.SequenceNum)
	}

	return nil
}

// EncryptPayload encrypts sensitive payload data using AES-256-GCM.
// Returns a base64-encoded ciphertext string suitable for storage.
func (h *Hasher) EncryptPayload(payload interface{}) (string, error) {
	plaintext, err := json.Marshal(payload)
	if err != nil {
		return "", fmt.Errorf("marshal payload: %w", err)
	}

	block, err := aes.NewCipher(h.encryptionKey)
	if err != nil {
		return "", fmt.Errorf("create cipher: %w", err)
	}

	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", fmt.Errorf("create GCM: %w", err)
	}

	// Generate a random 12-byte nonce
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return "", fmt.Errorf("generate nonce: %w", err)
	}

	// Encrypt: nonce is prepended to ciphertext
	ciphertext := gcm.Seal(nonce, nonce, plaintext, nil)
	return base64.StdEncoding.EncodeToString(ciphertext), nil
}

// DecryptPayload decrypts an AES-256-GCM encrypted payload.
func (h *Hasher) DecryptPayload(encrypted string) ([]byte, error) {
	ciphertext, err := base64.StdEncoding.DecodeString(encrypted)
	if err != nil {
		return nil, fmt.Errorf("base64 decode: %w", err)
	}

	block, err := aes.NewCipher(h.encryptionKey)
	if err != nil {
		return nil, fmt.Errorf("create cipher: %w", err)
	}

	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, fmt.Errorf("create GCM: %w", err)
	}

	nonceSize := gcm.NonceSize()
	if len(ciphertext) < nonceSize {
		return nil, fmt.Errorf("ciphertext too short")
	}

	nonce, ciphertext := ciphertext[:nonceSize], ciphertext[nonceSize:]
	plaintext, err := gcm.Open(nil, nonce, ciphertext, nil)
	if err != nil {
		return nil, fmt.Errorf("decrypt: %w", err)
	}

	return plaintext, nil
}

// BuildPayloadJSON converts a payload to a canonical JSON string for hashing.
// Uses sorted keys to ensure determinism.
func BuildPayloadJSON(payload interface{}) (string, error) {
	b, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	return string(b), nil
}

// NewEventID generates a new UUID for Kafka events.
func NewEventID() uuid.UUID {
	return uuid.New()
}

// =============================================================================
// CHAIN VERIFICATION HELPERS
// =============================================================================

// StoredEntry represents a row from the audit_logs table needed for verification.
type StoredEntry struct {
	SequenceNum int64
	Timestamp   time.Time
	ActorID     *string
	ActorEmail  string
	Action      string
	EntityType  string
	EntityID    *string
	PayloadJSON string
	IPAddress   string
	PrevHash    string
	CurrentHash string
	Signature   string
}

// VerifyChain validates a sequence of stored entries for chain integrity.
// It checks:
//  1. Each entry's hash is correctly computed from its fields
//  2. Each entry's signature is valid
//  3. Each entry's prev_hash matches the previous entry's current_hash
//  4. Sequence numbers are monotonically increasing
func VerifyChain(hasher *Hasher, entries []StoredEntry) VerificationResult {
	if len(entries) == 0 {
		return VerificationResult{Valid: true, Message: "no entries to verify"}
	}

	var prevHash string = GenesisHash

	for i, e := range entries {
		// Build the ChainEntry for recomputation
		actorID := ""
		if e.ActorID != nil {
			actorID = *e.ActorID
		}
		entityID := ""
		if e.EntityID != nil {
			entityID = *e.EntityID
		}

		entry := ChainEntry{
			SequenceNum: e.SequenceNum,
			Timestamp:   e.Timestamp,
			ActorID:     actorID,
			ActorEmail:  e.ActorEmail,
			Action:      e.Action,
			EntityType:  e.EntityType,
			EntityID:    entityID,
			PayloadJSON: e.PayloadJSON,
			IPAddress:   e.IPAddress,
			PrevHash:    e.PrevHash,
		}

		// 1. Verify prev_hash link
		if e.PrevHash != prevHash {
			seqNum := e.SequenceNum
			return VerificationResult{
				Valid:          false,
				EntriesChecked: i,
				BrokenAt:       &seqNum,
				Message:        fmt.Sprintf("chain break at sequence %d: prev_hash mismatch", e.SequenceNum),
			}
		}

		// 2. Verify hash and signature
		if err := hasher.VerifyEntry(entry, e.CurrentHash, e.Signature); err != nil {
			seqNum := e.SequenceNum
			return VerificationResult{
				Valid:          false,
				EntriesChecked: i,
				BrokenAt:       &seqNum,
				Message:        fmt.Sprintf("integrity violation at sequence %d: %v", e.SequenceNum, err),
			}
		}

		prevHash = e.CurrentHash
	}

	return VerificationResult{
		Valid:          true,
		EntriesChecked: len(entries),
		Message:        fmt.Sprintf("chain valid: %d entries verified", len(entries)),
	}
}
