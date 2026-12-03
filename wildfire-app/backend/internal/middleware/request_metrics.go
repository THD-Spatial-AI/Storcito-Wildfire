package middleware

import (
	"time"

	platformlogger "platform.local/platform/logger"

	"github.com/gin-gonic/gin"
)

// request diagnostics
func RequestMetrics() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		c.Next()
		latency := time.Since(start)
		status := c.Writer.Status()
		path := c.FullPath()

		// skip streams
		if path == "/api/notifications/stream" || c.Request.URL.Path == "/api/notifications/stream" {
			return
		}

		// skip unauthorized
		if status == 401 {
			return
		}

		// log failures
		if status >= 500 || status == 429 || latency > 5*time.Second {
			platformlogger.Logger.WithFields(map[string]interface{}{
				"path":     path,
				"method":   c.Request.Method,
				"status":   status,
				"latency":  latency.String(),
				"clientIP": c.ClientIP(),
			}).Info("request")
		}
	}
}
