import { NextFunction, Request, Response, Router } from "express";
import { getPool } from "../../config/database";
import { recordsetAt } from "../../shared/utils/recordsets";
import { sendSuccess } from "../../shared/responses/sendSuccess";
import { authenticate } from "../auth/auth.middleware";
import { requirePermission } from "../rbac/permission.middleware";

export const dashboardRouter = Router();

interface MetricsRow {
  active_users: number;
  active_applications: number;
  active_sessions: number;
  locked_users: number;
  critical_notifications: number;
}

interface LoginRow {
  username: string;
  outcome: string;
  ip_address: string | null;
  created_at: Date;
}

/**
 * Yönetim dashboard metrikleri. users.read permissionı gerektirir.
 */
async function metrics(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT
        (SELECT COUNT(*) FROM dbo.users WHERE status = N'active') AS active_users,
        (SELECT COUNT(*) FROM dbo.applications WHERE is_active = 1) AS active_applications,
        (SELECT COUNT(*) FROM dbo.user_sessions WHERE revoked_at IS NULL AND expires_at > SYSUTCDATETIME()) AS active_sessions,
        (SELECT COUNT(*) FROM dbo.users WHERE locked_until_at IS NOT NULL AND locked_until_at > SYSUTCDATETIME()) AS locked_users,
        (SELECT COUNT(*) FROM dbo.notifications WHERE severity = N'critical') AS critical_notifications;

      SELECT TOP 10 username, outcome, ip_address, created_at
      FROM dbo.login_history
      ORDER BY created_at DESC;
    `);

    const metricsRow = recordsetAt<MetricsRow>(result, 0)[0];
    const recentLogins = recordsetAt<LoginRow>(result, 1).map((row) => ({
      username: row.username,
      outcome: row.outcome,
      ipAddress: row.ip_address,
      createdAt: row.created_at.toISOString(),
    }));

    sendSuccess(res, {
      activeUsers: metricsRow?.active_users ?? 0,
      activeApplications: metricsRow?.active_applications ?? 0,
      activeSessions: metricsRow?.active_sessions ?? 0,
      lockedUsers: metricsRow?.locked_users ?? 0,
      criticalNotifications: metricsRow?.critical_notifications ?? 0,
      recentLogins,
    });
  } catch (err) {
    next(err);
  }
}

dashboardRouter.get("/metrics", authenticate, requirePermission("users.read"), metrics);
