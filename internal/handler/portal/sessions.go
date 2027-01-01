package portal

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"mkguard/internal/dto"
)

type SessionHandler struct{}

func NewSessionHandler() *SessionHandler { return &SessionHandler{} }

func (h *SessionHandler) List(c *gin.Context) {
	c.JSON(http.StatusOK, []dto.SessionResponse{
		{DeviceName: "arch-workstation", ServerName: "SG-VUL-01", Flag: "\U0001f1f8\U0001f1ec", Duration: "4h 12m", DataUsed: "2.87 GB", IsOnline: true},
		{DeviceName: "pixel-9-pro", ServerName: "JP-VUL-01", Flag: "\U0001f1ef\U0001f1f5", Duration: "2h 08m", DataUsed: "398 MB", IsOnline: false},
		{DeviceName: "vps-dev-sg", ServerName: "SG-VUL-01", Flag: "\U0001f1f8\U0001f1ec", Duration: "0h 34m", DataUsed: "154 MB", IsOnline: true},
		{DeviceName: "arch-workstation", ServerName: "DE-VUL-01", Flag: "\U0001f1e9\U0001f1ea", Duration: "6h 55m", DataUsed: "4.12 GB", IsOnline: false},
	})
}
