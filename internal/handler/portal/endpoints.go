package portal

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
	"gorm.io/gorm"

	"mkguard/internal/dto"
	"mkguard/internal/middleware"
	"mkguard/internal/models"
)

type EndpointHandler struct {
	db  *gorm.DB
	log *zap.Logger
}

func NewEndpointHandler(db *gorm.DB, log *zap.Logger) *EndpointHandler {
	return &EndpointHandler{db: db, log: log}
}

func (h *EndpointHandler) List(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)

	var endpoints []models.VpnEndpoint
	if err := h.db.Find(&endpoints).Error; err != nil {
		h.log.Error("list portal endpoints", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}

	type epCount struct {
		VpnEndpointID int64
		Count         int
	}
	var counts []epCount
	h.db.Model(&models.VpnPeer{}).
		Select("vpn_endpoint_id, count(*) as count").
		Where("user_id = ?", userID).
		Group("vpn_endpoint_id").
		Scan(&counts)

	countMap := make(map[int64]int)
	for _, pc := range counts {
		countMap[pc.VpnEndpointID] = pc.Count
	}

	mockLats := []int{8, 18, 42, 142}
	mockStatuses := []string{"ok", "ok", "degraded", "offline"}

	resp := make([]dto.PortalEndpointResponse, len(endpoints))
	for i, e := range endpoints {
		status := mockStatuses[i%len(mockStatuses)]
		var latency *int
		if status != "offline" {
			lat := mockLats[i%len(mockLats)]
			latency = &lat
		}
		tags := e.Tags
		if tags == nil {
			tags = []string{}
		}
		resp[i] = dto.PortalEndpointResponse{
			ID:          e.ID,
			Name:        e.Name,
			Country:     e.Country,
			PublicIP:    e.PublicIP,
			Port:        e.Port,
			Tags:        tags,
			Description: e.Description,
			LatencyMs:   latency,
			PeerCount:   countMap[e.ID],
			Status:      status,
		}
	}
	c.JSON(http.StatusOK, resp)
}
