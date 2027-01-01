package db_test

import (
	"context"
	"os"
	"testing"
	"time"

	"mkguard/internal/db"
	"mkguard/internal/models"
)

func TestClickHouseIntegration(t *testing.T) {
	dsn := os.Getenv("CLICKHOUSE_URL")
	if dsn == "" {
		t.Skip("CLICKHOUSE_URL not set")
	}

	conn, err := db.OpenClickHouse(dsn)
	if err != nil {
		t.Fatalf("OpenClickHouse: %v", err)
	}
	defer conn.Close()

	ctx := context.Background()

	if err := conn.Ping(ctx); err != nil {
		t.Fatalf("ping failed: %v", err)
	}

	// Insert a test row.
	now := time.Now().UTC().Truncate(time.Second)
	row := models.ChRawWgPeerStat{
		Ts:            now,
		UserID:        "00000000-0000-0000-0000-000000000001",
		PeerID:        "test-public-key",
		DeviceID:      "00000000-0000-0000-0000-000000000000",
		RxBytes:       1024,
		TxBytes:       2048,
		LastHandshake: now,
	}

	batch, err := conn.PrepareBatch(ctx, "INSERT INTO raw_wg_peer_stat")
	if err != nil {
		t.Fatalf("PrepareBatch: %v", err)
	}
	if err := batch.AppendStruct(&row); err != nil {
		t.Fatalf("AppendStruct: %v", err)
	}
	if err := batch.Send(); err != nil {
		t.Fatalf("batch.Send: %v", err)
	}

	// Query it back.
	var results []models.ChRawWgPeerStat
	if err := conn.Select(ctx, &results,
		"SELECT ts, user_id, peer_id, device_id, rx_bytes, tx_bytes, last_handshake FROM raw_wg_peer_stat WHERE peer_id = ? AND ts = ?",
		row.PeerID, row.Ts,
	); err != nil {
		t.Fatalf("Select: %v", err)
	}

	if len(results) == 0 {
		t.Fatal("expected at least one row, got none")
	}

	got := results[0]
	if got.UserID != row.UserID {
		t.Errorf("user_id: got %q, want %q", got.UserID, row.UserID)
	}
	if got.RxBytes != row.RxBytes {
		t.Errorf("rx_bytes: got %d, want %d", got.RxBytes, row.RxBytes)
	}
	if got.TxBytes != row.TxBytes {
		t.Errorf("tx_bytes: got %d, want %d", got.TxBytes, row.TxBytes)
	}
}
