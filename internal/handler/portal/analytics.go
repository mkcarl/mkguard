package portal

import (
	"net/http"
	"time"

	"github.com/ClickHouse/clickhouse-go/v2/lib/driver"
	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
	"gorm.io/gorm"

	"mkguard/internal/dto"
	"mkguard/internal/middleware"
	"mkguard/internal/models"
)

// tzParam reads the ?tz= query param and validates it against the system tz database.
// Falls back to UTC if absent or unrecognised.
func tzParam(c *gin.Context) string {
	tz := c.Query("tz")
	if tz == "" {
		return "UTC"
	}
	if _, err := time.LoadLocation(tz); err != nil {
		return "UTC"
	}
	return tz
}

type AnalyticsHandler struct {
	db  *gorm.DB
	ch  driver.Conn
	log *zap.Logger
}

func NewAnalyticsHandler(db *gorm.DB, ch driver.Conn, log *zap.Logger) *AnalyticsHandler {
	return &AnalyticsHandler{db: db, ch: ch, log: log}
}

func (h *AnalyticsHandler) Sessions(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	tz := tzParam(c)
	ctx := c.Request.Context()

	const query = `
	WITH cte1 AS (
		SELECT
			peer_id,
			toStartOfInterval(ts, INTERVAL 5 MINUTE) AS bucket,
			sum(tx_bytes + rx_bytes) AS total_bytes,
			total_bytes < 10485760 AS is_idle
		FROM mkguard.raw_wg_peer_stat
		WHERE user_id = ?
		  AND ts > toStartOfDay(now() - INTERVAL 30 DAY, ?)
		GROUP BY peer_id, bucket
	),
	cte2 AS (
		SELECT *,
		       lagInFrame(is_idle, 1, 0) OVER (PARTITION BY peer_id ORDER BY bucket) AS prev_idle
		FROM cte1
	),
	cte3 AS (
		SELECT *, (is_idle <> prev_idle) AS is_transition FROM cte2
	),
	cte4 AS (
		SELECT *,
		       sum(is_transition) OVER (PARTITION BY peer_id ORDER BY bucket ROWS UNBOUNDED PRECEDING) AS session_id
		FROM cte3
	),
	cte5 AS (
		SELECT
			peer_id,
			session_id,
			sum(total_bytes) AS total_bytes,
			min(bucket) AS started_at,
			max(bucket) AS ended_at,
			dateDiff('second', min(bucket), max(bucket)) + 300 AS duration_s,
			any(is_idle) AS is_idle
		FROM cte4
		GROUP BY peer_id, session_id
	)
	SELECT peer_id, total_bytes, started_at, ended_at, toInt64(duration_s) AS duration_s
	FROM cte5
	WHERE is_idle = 0
	ORDER BY ended_at DESC
	LIMIT 5
	`

	rows, err := h.ch.Query(ctx, query, userID, tz)
	if err != nil {
		h.log.Error("sessions ch query", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	defer rows.Close()

	type chRow struct {
		PeerID     string
		TotalBytes uint64
		StartedAt  time.Time
		EndedAt    time.Time
		DurationS  int64
	}

	var chRows []chRow
	peerIDSet := make(map[string]struct{})
	for rows.Next() {
		var r chRow
		if err := rows.Scan(&r.PeerID, &r.TotalBytes, &r.StartedAt, &r.EndedAt, &r.DurationS); err != nil {
			h.log.Error("sessions scan", zap.Error(err))
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
			return
		}
		chRows = append(chRows, r)
		peerIDSet[r.PeerID] = struct{}{}
	}
	if err := rows.Err(); err != nil {
		h.log.Error("sessions rows err", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}

	type peerMeta struct {
		DeviceName   string
		EndpointName string
		Country      string
	}
	enrichment := make(map[string]peerMeta)

	if len(peerIDSet) > 0 {
		peerIDs := make([]string, 0, len(peerIDSet))
		for id := range peerIDSet {
			peerIDs = append(peerIDs, id)
		}
		type joinRow struct {
			PublicKey    string
			Name         string
			EndpointName string
			Country      string
		}
		var joinRows []joinRow
		h.db.WithContext(ctx).
			Model(&models.VpnPeer{}).
			Select("vpn_peers.public_key, vpn_peers.name, vpn_endpoints.name AS endpoint_name, vpn_endpoints.country").
			Joins("JOIN vpn_endpoints ON vpn_endpoints.id = vpn_peers.vpn_endpoint_id").
			Where("vpn_peers.user_id = ? AND vpn_peers.public_key IN ?", userID, peerIDs).
			Scan(&joinRows)
		for _, r := range joinRows {
			enrichment[r.PublicKey] = peerMeta{
				DeviceName:   r.Name,
				EndpointName: r.EndpointName,
				Country:      r.Country,
			}
		}
	}

	onlineThreshold := 5 * time.Minute
	now := time.Now()

	resp := make([]dto.AnalyticsSessionResponse, len(chRows))
	for i, r := range chRows {
		meta := enrichment[r.PeerID]
		resp[i] = dto.AnalyticsSessionResponse{
			PeerID:       r.PeerID,
			DeviceName:   meta.DeviceName,
			EndpointName: meta.EndpointName,
			Country:      meta.Country,
			StartedAt:    r.StartedAt.UTC().Format(time.RFC3339),
			EndedAt:      r.EndedAt.UTC().Format(time.RFC3339),
			DurationS:    r.DurationS,
			TotalBytes:   r.TotalBytes,
			IsOnline:     now.Sub(r.EndedAt) < onlineThreshold,
		}
	}
	c.JSON(http.StatusOK, resp)
}

func (h *AnalyticsHandler) MonthlyUsage(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	tz := tzParam(c)
	ctx := c.Request.Context()

	const query = `
	SELECT sum(tx_bytes) AS total_tx, sum(rx_bytes) AS total_rx
	FROM mkguard.raw_wg_peer_stat
	WHERE user_id = ?
	  AND ts > toStartOfMonth(now(), ?)
	`

	var totalTx, totalRx uint64
	if err := h.ch.QueryRow(ctx, query, userID, tz).Scan(&totalTx, &totalRx); err != nil {
		h.log.Error("monthly usage ch query", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}

	var profile models.Profile
	var quotaBytes *int64
	if err := h.db.WithContext(ctx).Select("monthly_quota_gb").First(&profile, "id = ?", userID).Error; err == nil {
		if profile.MonthlyQuotaGB != nil {
			q := int64(*profile.MonthlyQuotaGB) * 1024 * 1024 * 1024
			quotaBytes = &q
		}
	}

	c.JSON(http.StatusOK, dto.MonthlyUsageResponse{
		Month:      time.Now().UTC().Format("2006-01"),
		RxBytes:    totalRx,
		TxBytes:    totalTx,
		QuotaBytes: quotaBytes,
	})
}

func (h *AnalyticsHandler) Timeseries(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	tz := tzParam(c)
	ctx := c.Request.Context()

	to := time.Now().UTC()
	from := to.Add(-24 * time.Hour)

	if s := c.Query("from"); s != "" {
		if t, err := time.Parse(time.RFC3339, s); err == nil {
			from = t
		}
	}
	if s := c.Query("to"); s != "" {
		if t, err := time.Parse(time.RFC3339, s); err == nil {
			to = t
		}
	}

	const query = `
	SELECT
		toStartOfHour(ts, ?) AS bucket,
		sum(rx_bytes) AS total_rx,
		sum(tx_bytes) AS total_tx
	FROM mkguard.raw_wg_peer_stat
	WHERE user_id = ?
	  AND ts >= ?
	  AND ts < ?
	GROUP BY bucket
	ORDER BY bucket
	`

	rows, err := h.ch.Query(ctx, query, tz, userID, from, to)
	if err != nil {
		h.log.Error("timeseries ch query", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	defer rows.Close()

	points := make([]dto.TimeseriesPoint, 0)
	var totalRx, totalTx, peakRx uint64
	var peakTs time.Time

	for rows.Next() {
		var bucket time.Time
		var rx, tx uint64
		if err := rows.Scan(&bucket, &rx, &tx); err != nil {
			h.log.Error("timeseries scan", zap.Error(err))
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
			return
		}
		points = append(points, dto.TimeseriesPoint{
			Ts:      bucket.UTC().Format(time.RFC3339),
			RxBytes: rx,
			TxBytes: tx,
		})
		totalRx += rx
		totalTx += tx
		if rx > peakRx {
			peakRx = rx
			peakTs = bucket
		}
	}
	if err := rows.Err(); err != nil {
		h.log.Error("timeseries rows err", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}

	c.JSON(http.StatusOK, dto.TimeseriesResponse{
		From:   from.Format(time.RFC3339),
		To:     to.Format(time.RFC3339),
		Points: points,
		Summary: dto.TimeseriesSummary{
			RxBytes:              totalRx,
			TxBytes:              totalTx,
			PeakRxBytesPerBucket: peakRx,
			PeakTs:               peakTs.UTC().Format(time.RFC3339),
		},
	})
}

func (h *AnalyticsHandler) DeviceUsage(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	ctx := c.Request.Context()

	const query = `
	SELECT peer_id, sum(rx_bytes) AS total_rx, sum(tx_bytes) AS total_tx
	FROM mkguard.raw_wg_peer_stat
	WHERE user_id = ?
	GROUP BY peer_id
	`

	rows, err := h.ch.Query(ctx, query, userID)
	if err != nil {
		h.log.Error("device usage ch query", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	defer rows.Close()

	items := make([]dto.DeviceUsageItem, 0)
	for rows.Next() {
		var item dto.DeviceUsageItem
		if err := rows.Scan(&item.PeerID, &item.RxBytes, &item.TxBytes); err != nil {
			h.log.Error("device usage scan", zap.Error(err))
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
			return
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		h.log.Error("device usage rows err", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	c.JSON(http.StatusOK, items)
}

func (h *AnalyticsHandler) DeviceStatus(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	ctx := c.Request.Context()

	const query = `
	SELECT peer_id, last_handshake, last_handshake > now() - INTERVAL 5 MINUTE AS is_online
	FROM (
		SELECT peer_id, max(last_handshake) AS last_handshake
		FROM mkguard.raw_wg_peer_stat
		WHERE user_id = ?
		  AND ts > now() - INTERVAL 30 DAY
		GROUP BY peer_id
	)
	`

	rows, err := h.ch.Query(ctx, query, userID)
	if err != nil {
		h.log.Error("device status ch query", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	defer rows.Close()

	items := make([]dto.DeviceStatusItem, 0)
	for rows.Next() {
		var peerID string
		var lastHandshake time.Time
		var isOnline uint8
		if err := rows.Scan(&peerID, &lastHandshake, &isOnline); err != nil {
			h.log.Error("device status scan", zap.Error(err))
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
			return
		}
		items = append(items, dto.DeviceStatusItem{
			PeerID:        peerID,
			IsOnline:      isOnline == 1,
			LastHandshake: lastHandshake.UTC().Format(time.RFC3339),
		})
	}
	if err := rows.Err(); err != nil {
		h.log.Error("device status rows err", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	c.JSON(http.StatusOK, items)
}
