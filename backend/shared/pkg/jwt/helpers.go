package jwt

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"io"
)

// randRead is a testable wrapper around crypto/rand.Read.
var randRead = func(b []byte) (int, error) {
	return io.ReadFull(rand.Reader, b)
}

// hashSHA256Hex returns the lowercase hex SHA-256 hash of the input string.
func hashSHA256Hex(s string) string {
	h := sha256.Sum256([]byte(s))
	return hex.EncodeToString(h[:])
}

// encodeHex returns the lowercase hex encoding of bytes.
func encodeHex(b []byte) string {
	return hex.EncodeToString(b)
}
