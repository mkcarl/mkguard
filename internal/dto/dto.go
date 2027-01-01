package dto

// --- Request types ---

type CreateEndpointRequest struct {
	Name            string   `json:"name" binding:"required"`
	Country         string   `json:"country"`
	PublicIP        string   `json:"public_ip" binding:"required"`
	Port            int      `json:"port" binding:"required,min=1,max=65535"`
	ServerPublicKey string   `json:"server_public_key" binding:"required"`
	Subnet          string   `json:"subnet" binding:"required,cidr"`
	Tags            []string `json:"tags"`
	Description     string   `json:"description"`
}

type UpdateEndpointRequest struct {
	Name            string   `json:"name"`
	Country         string   `json:"country"`
	PublicIP        string   `json:"public_ip"`
	Port            int      `json:"port" binding:"omitempty,min=1,max=65535"`
	ServerPublicKey string   `json:"server_public_key"`
	Subnet          string   `json:"subnet" binding:"omitempty,cidr"`
	Tags            []string `json:"tags"`
	Description     string   `json:"description"`
}

type CreatePeerRequest struct {
	UserID        string `json:"user_id" binding:"required,uuid"`
	VpnEndpointID int64  `json:"vpn_endpoint_id" binding:"required"`
	Name          string `json:"name"`
}

type CreatePortalPeerRequest struct {
	VpnEndpointID int64  `json:"vpn_endpoint_id" binding:"required"`
	Name          string `json:"name"`
}

type PatchPeerStatusRequest struct {
	Status string `json:"status" binding:"required"`
}

type PatchProfileRequest struct {
	IsAdmin        bool `json:"is_admin"`
	MaxPeers       *int `json:"max_peers"`
	MonthlyQuotaGB *int `json:"monthly_quota_gb"`
}

// --- Response types ---

type EndpointResponse struct {
	ID              int64    `json:"id"`
	Name            string   `json:"name"`
	Country         string   `json:"country"`
	PublicIP        string   `json:"public_ip"`
	Port            int      `json:"port"`
	ServerPublicKey string   `json:"server_public_key"`
	Subnet          string   `json:"subnet"`
	Tags            []string `json:"tags"`
	Description     string   `json:"description"`
	CreatedAt       string   `json:"created_at"`
}

type PeerResponse struct {
	ID                int64  `json:"id"`
	UserID            string `json:"user_id"`
	VpnEndpointID     int64  `json:"vpn_endpoint_id"`
	Name              string `json:"name"`
	VpnIP             string `json:"vpn_ip"`
	PublicKey         string `json:"public_key"`
	PresharedKey      string `json:"preshared_key"`
	Status            string `json:"status"`
	CreatedAt         string `json:"created_at"`
	IsOnline          bool   `json:"is_online"`
	LastHandshakeText string `json:"last_handshake_text"`
	RxBytesText       string `json:"rx_bytes_text"`
	TxBytesText       string `json:"tx_bytes_text"`
}

type CreatePeerResponse struct {
	PeerResponse
	PrivateKey string `json:"private_key"`
}

type PortalCreatePeerResponse struct {
	PeerResponse
	PrivateKey string `json:"private_key"`
	Config     string `json:"config"`
}

type ProfileResponse struct {
	ID             string `json:"id"`
	Username       string `json:"username"`
	AvatarURL      string `json:"avatar_url"`
	IsAdmin        bool   `json:"is_admin"`
	MaxPeers       int    `json:"max_peers"`
	MonthlyQuotaGB *int   `json:"monthly_quota_gb"`
}

type PortalEndpointResponse struct {
	ID          int64    `json:"id"`
	Name        string   `json:"name"`
	Country     string   `json:"country"`
	PublicIP    string   `json:"public_ip"`
	Port        int      `json:"port"`
	Tags        []string `json:"tags"`
	Description string   `json:"description"`
	LatencyMs   *int     `json:"latency_ms"`
	PeerCount   int      `json:"peer_count"`
	Status      string   `json:"status"` // "ok" | "degraded" | "offline"
}

type SessionResponse struct {
	DeviceName string `json:"device_name"`
	ServerName string `json:"server_name"`
	Flag       string `json:"flag"`
	Duration   string `json:"duration"`
	DataUsed   string `json:"data_used"`
	IsOnline   bool   `json:"is_online"`
}

type PeerConfigResponse struct {
	Config string `json:"config"`
}

// --- Analytics response types ---

type AnalyticsSessionResponse struct {
	PeerID       string `json:"peer_id"`
	DeviceName   string `json:"device_name"`
	EndpointName string `json:"endpoint_name"`
	Country      string `json:"country"`
	StartedAt    string `json:"started_at"`
	EndedAt      string `json:"ended_at"`
	DurationS    int64  `json:"duration_s"`
	TotalBytes   uint64 `json:"total_bytes"`
	IsOnline     bool   `json:"is_online"`
}

type MonthlyUsageResponse struct {
	Month      string `json:"month"`
	RxBytes    uint64 `json:"rx_bytes"`
	TxBytes    uint64 `json:"tx_bytes"`
	QuotaBytes *int64 `json:"quota_bytes"`
}

type TimeseriesPoint struct {
	Ts      string `json:"ts"`
	RxBytes uint64 `json:"rx_bytes"`
	TxBytes uint64 `json:"tx_bytes"`
}

type TimeseriesSummary struct {
	RxBytes              uint64 `json:"rx_bytes"`
	TxBytes              uint64 `json:"tx_bytes"`
	PeakRxBytesPerBucket uint64 `json:"peak_rx_bytes_per_bucket"`
	PeakTs               string `json:"peak_ts"`
}

type TimeseriesResponse struct {
	From    string            `json:"from"`
	To      string            `json:"to"`
	Points  []TimeseriesPoint `json:"points"`
	Summary TimeseriesSummary `json:"summary"`
}

type DeviceUsageItem struct {
	PeerID  string `json:"peer_id"`
	RxBytes uint64 `json:"rx_bytes"`
	TxBytes uint64 `json:"tx_bytes"`
}

type DeviceStatusItem struct {
	PeerID        string `json:"peer_id"`
	IsOnline      bool   `json:"is_online"`
	LastHandshake string `json:"last_handshake"`
}
