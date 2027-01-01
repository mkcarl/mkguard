package admin

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
	"gorm.io/gorm"

	"mkguard/internal/dto"
	"mkguard/internal/middleware"
	"mkguard/internal/models"
)

type ProfileHandler struct {
	db  *gorm.DB
	log *zap.Logger
}

func NewProfileHandler(db *gorm.DB, log *zap.Logger) *ProfileHandler {
	return &ProfileHandler{db: db, log: log}
}

func (h *ProfileHandler) List(c *gin.Context) {
	var profiles []models.Profile
	if err := h.db.Find(&profiles).Error; err != nil {
		h.log.Error("list profiles", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	resp := make([]dto.ProfileResponse, len(profiles))
	for i, p := range profiles {
		resp[i] = profileToResponse(p)
	}
	c.JSON(http.StatusOK, resp)
}

func (h *ProfileHandler) Get(c *gin.Context) {
	id := c.Param("id")
	var profile models.Profile
	if err := h.db.First(&profile, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
		} else {
			h.log.Error("get profile", zap.Error(err))
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		}
		return
	}
	c.JSON(http.StatusOK, profileToResponse(profile))
}

func (h *ProfileHandler) Patch(c *gin.Context) {
	id := c.Param("id")
	var req dto.PatchProfileRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	var profile models.Profile
	if err := h.db.First(&profile, "id = ?", id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
		} else {
			h.log.Error("get profile for patch", zap.Error(err))
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		}
		return
	}
	callerID, _ := middleware.GetUserID(c)
	if id == callerID && !req.IsAdmin {
		c.JSON(http.StatusForbidden, gin.H{"error": "cannot remove your own admin access"})
		return
	}

	profile.IsAdmin = req.IsAdmin
	if req.MaxPeers != nil {
		profile.MaxPeers = *req.MaxPeers
	}
	if req.MonthlyQuotaGB != nil {
		profile.MonthlyQuotaGB = req.MonthlyQuotaGB
	}
	if err := h.db.Save(&profile).Error; err != nil {
		h.log.Error("patch profile", zap.Error(err))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	c.JSON(http.StatusOK, profileToResponse(profile))
}

func profileToResponse(p models.Profile) dto.ProfileResponse {
	return dto.ProfileResponse{
		ID:             p.ID,
		Username:       p.Username,
		AvatarURL:      p.AvatarURL,
		IsAdmin:        p.IsAdmin,
		MaxPeers:       p.MaxPeers,
		MonthlyQuotaGB: p.MonthlyQuotaGB,
	}
}
