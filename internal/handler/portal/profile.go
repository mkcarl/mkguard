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

type ProfileHandler struct {
	db  *gorm.DB
	log *zap.Logger
}

func NewProfileHandler(db *gorm.DB, log *zap.Logger) *ProfileHandler {
	return &ProfileHandler{db: db, log: log}
}

// Sync reads the caller's JWT claims and upserts their username + avatar_url in the profile table.
func (h *ProfileHandler) Sync(c *gin.Context) {
	userID, _ := middleware.GetUserID(c)
	claims, _ := middleware.GetClaims(c)

	username := ""
	avatarURL := ""
	if meta, ok := claims["user_metadata"].(map[string]interface{}); ok {
		if name, ok := meta["full_name"].(string); ok {
			username = name
		}
		if url, ok := meta["avatar_url"].(string); ok {
			avatarURL = url
		}
	}
	if username == "" {
		if email, ok := claims["email"].(string); ok {
			username = email
		}
	}

	var profile models.Profile
	if err := h.db.First(&profile, "id = ?", userID).Error; err != nil {
		if err != gorm.ErrRecordNotFound {
			h.log.Error("fetch profile for sync", zap.Error(err))
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
			return
		}
		profile = models.Profile{ID: userID, Username: username, AvatarURL: avatarURL}
		if err := h.db.Create(&profile).Error; err != nil {
			h.log.Error("create profile on sync", zap.Error(err))
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
			return
		}
	} else {
		if username != "" {
			profile.Username = username
		}
		if avatarURL != "" {
			profile.AvatarURL = avatarURL
		}
		if err := h.db.Save(&profile).Error; err != nil {
			h.log.Error("update profile on sync", zap.Error(err))
			c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
			return
		}
	}

	c.JSON(http.StatusOK, dto.ProfileResponse{
		ID:             profile.ID,
		Username:       profile.Username,
		AvatarURL:      profile.AvatarURL,
		IsAdmin:        profile.IsAdmin,
		MaxPeers:       profile.MaxPeers,
		MonthlyQuotaGB: profile.MonthlyQuotaGB,
	})
}
