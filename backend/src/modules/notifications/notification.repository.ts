import { getPool, sql } from "../../config/database";
import { offsetOf } from "../../shared/utils/pagination";
import { recordsetAt } from "../../shared/utils/recordsets";
import { withTransaction } from "../../shared/utils/transactions";
import { NotificationItem } from "./notification.types";

interface NotificationRow {
  notification_id: string;
  title: string;
  body: string;
  category: string;
  severity: string;
  related_entity_type: string | null;
  related_entity_id: string | null;
  created_at: Date;
  is_direct: boolean;
  direct_is_read: boolean | null;
  direct_read_at: Date | null;
  user_is_read: boolean | null;
  user_read_at: Date | null;
}

function mapRow(row: NotificationRow): NotificationItem {
  const isRead = row.is_direct
    ? Boolean(row.direct_is_read)
    : Boolean(row.user_is_read);
  const readAt = row.is_direct ? row.direct_read_at : row.user_read_at;
  return {
    id: row.notification_id,
    title: row.title,
    body: row.body,
    category: row.category,
    severity: row.severity,
    relatedEntityType: row.related_entity_type,
    relatedEntityId: row.related_entity_id,
    isRead,
    readAt: readAt ? readAt.toISOString() : null,
    createdAt: row.created_at.toISOString(),
    isDirect: row.is_direct,
  };
}

/**
 * Kullanıcının görebileceği bildirimler:
 * - Doğrudan kendisine gönderilenler (recipient_user_id)
 * - Rollerine hedeflenenler (notification_role_targets)
 * Rol bildirimlerinin okunma durumu notification_user_reads üzerinden kullanıcı bazlıdır.
 */
const VISIBLE_QUERY = `
  SELECT n.notification_id, n.title, n.body, n.category, n.severity,
         n.related_entity_type, n.related_entity_id, n.created_at,
         CAST(CASE WHEN n.recipient_user_id = @userId THEN 1 ELSE 0 END AS bit) AS is_direct,
         n.is_read AS direct_is_read, n.read_at AS direct_read_at,
         nur.is_read AS user_is_read, nur.read_at AS user_read_at
  FROM dbo.notifications n
  LEFT JOIN dbo.notification_user_reads nur
    ON nur.notification_id = n.notification_id AND nur.user_id = @userId
  WHERE n.recipient_user_id = @userId
     OR EXISTS (
       SELECT 1 FROM dbo.notification_role_targets nrt
       INNER JOIN dbo.user_roles ur ON ur.role_id = nrt.role_id
       WHERE nrt.notification_id = n.notification_id AND ur.user_id = @userId
     )
`;

export async function listForUser(filters: {
  userId: string;
  page: number;
  pageSize: number;
  unreadOnly: boolean;
}): Promise<{ items: NotificationItem[]; total: number; unreadCount: number }> {
  const pool = await getPool();
  const request = pool
    .request()
    .input("userId", sql.UniqueIdentifier, filters.userId)
    .input("offset", sql.Int, offsetOf(filters.page, filters.pageSize))
    .input("pageSize", sql.Int, filters.pageSize);

  const unreadCondition = `
    AND (
      (n.recipient_user_id = @userId AND n.is_read = 0)
      OR (n.recipient_user_id IS NULL AND (nur.is_read IS NULL OR nur.is_read = 0))
    )
  `;

  const result = await request.query(`
    SELECT COUNT(*) AS total FROM (${VISIBLE_QUERY}) q;

    SELECT COUNT(*) AS unread FROM (
      ${VISIBLE_QUERY} ${unreadCondition}
    ) q;

    SELECT * FROM (
      ${VISIBLE_QUERY} ${filters.unreadOnly ? unreadCondition : ""}
    ) q
    ORDER BY q.created_at DESC
    OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
  `);

  const totalRow = recordsetAt<{ total: number }>(result, 0);
  const unreadRow = recordsetAt<{ unread: number }>(result, 1);
  const rows = recordsetAt<NotificationRow>(result, 2);

  return {
    items: rows.map(mapRow),
    total: filters.unreadOnly ? unreadRow[0]?.unread ?? 0 : totalRow[0]?.total ?? 0,
    unreadCount: unreadRow[0]?.unread ?? 0,
  };
}

export async function findVisibleNotification(
  notificationId: string,
  userId: string
): Promise<NotificationItem | null> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("userId", sql.UniqueIdentifier, userId)
    .input("notificationId", sql.UniqueIdentifier, notificationId)
    .query(`
      SELECT * FROM (${VISIBLE_QUERY}) q WHERE q.notification_id = @notificationId
    `);
  const row = result.recordset[0] as NotificationRow | undefined;
  return row ? mapRow(row) : null;
}

export async function createNotification(entry: {
  title: string;
  body: string;
  category: string;
  severity: string;
  recipientUserId: string | null;
  targetRoleIds: string[];
  relatedEntityType: string | null;
  relatedEntityId: string | null;
}): Promise<string> {
  return withTransaction(async (transaction) => {
    const insertResult = await transaction
      .request()
      .input("recipientUserId", sql.UniqueIdentifier, entry.recipientUserId)
      .input("title", sql.NVarChar(250), entry.title)
      .input("body", sql.NVarChar(2000), entry.body)
      .input("category", sql.NVarChar(30), entry.category)
      .input("severity", sql.NVarChar(30), entry.severity)
      .input("relatedEntityType", sql.NVarChar(100), entry.relatedEntityType)
      .input("relatedEntityId", sql.NVarChar(150), entry.relatedEntityId)
      .query(`
        INSERT INTO dbo.notifications
          (recipient_user_id, title, body, category, severity, related_entity_type, related_entity_id, created_at)
        OUTPUT INSERTED.notification_id
        VALUES (@recipientUserId, @title, @body, @category, @severity, @relatedEntityType, @relatedEntityId, SYSUTCDATETIME())
      `);
    const notificationId = (insertResult.recordset[0] as { notification_id: string })
      .notification_id;

    if (entry.targetRoleIds.length > 0) {
      const targetRequest = transaction
        .request()
        .input("notificationId", sql.UniqueIdentifier, notificationId);
      const values = entry.targetRoleIds
        .map((roleId, i) => {
          targetRequest.input(`role${i}`, sql.UniqueIdentifier, roleId);
          return `(@notificationId, @role${i}, SYSUTCDATETIME())`;
        })
        .join(", ");
      await targetRequest.query(`
        INSERT INTO dbo.notification_role_targets (notification_id, role_id, created_at)
        VALUES ${values}
      `);
    }

    return notificationId;
  });
}

export async function setReadState(
  notificationId: string,
  userId: string,
  isDirect: boolean,
  isRead: boolean
): Promise<void> {
  const pool = await getPool();
  if (isDirect) {
    await pool
      .request()
      .input("notificationId", sql.UniqueIdentifier, notificationId)
      .input("isRead", sql.Bit, isRead)
      .query(`
        UPDATE dbo.notifications
        SET is_read = @isRead,
            read_at = CASE WHEN @isRead = 1 THEN SYSUTCDATETIME() ELSE NULL END
        WHERE notification_id = @notificationId
      `);
    return;
  }

  await pool
    .request()
    .input("notificationId", sql.UniqueIdentifier, notificationId)
    .input("userId", sql.UniqueIdentifier, userId)
    .input("isRead", sql.Bit, isRead)
    .query(`
      MERGE dbo.notification_user_reads AS target
      USING (SELECT @notificationId AS notification_id, @userId AS user_id) AS source
        ON target.notification_id = source.notification_id AND target.user_id = source.user_id
      WHEN MATCHED THEN UPDATE SET
        is_read = @isRead,
        read_at = CASE WHEN @isRead = 1 THEN SYSUTCDATETIME() ELSE NULL END,
        updated_at = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN INSERT (notification_id, user_id, is_read, read_at, updated_at)
        VALUES (@notificationId, @userId, @isRead,
                CASE WHEN @isRead = 1 THEN SYSUTCDATETIME() ELSE NULL END,
                SYSUTCDATETIME());
    `);
}

export async function markAllRead(userId: string): Promise<void> {
  const pool = await getPool();
  await pool
    .request()
    .input("userId", sql.UniqueIdentifier, userId)
    .query(`
      UPDATE dbo.notifications
      SET is_read = 1, read_at = SYSUTCDATETIME()
      WHERE recipient_user_id = @userId AND is_read = 0;

      MERGE dbo.notification_user_reads AS target
      USING (
        SELECT n.notification_id, @userId AS user_id
        FROM dbo.notifications n
        WHERE n.recipient_user_id IS NULL
          AND EXISTS (
            SELECT 1 FROM dbo.notification_role_targets nrt
            INNER JOIN dbo.user_roles ur ON ur.role_id = nrt.role_id
            WHERE nrt.notification_id = n.notification_id AND ur.user_id = @userId
          )
      ) AS source
        ON target.notification_id = source.notification_id AND target.user_id = source.user_id
      WHEN MATCHED THEN UPDATE SET is_read = 1, read_at = SYSUTCDATETIME(), updated_at = SYSUTCDATETIME()
      WHEN NOT MATCHED THEN INSERT (notification_id, user_id, is_read, read_at, updated_at)
        VALUES (source.notification_id, source.user_id, 1, SYSUTCDATETIME(), SYSUTCDATETIME());
    `);
}

export async function deleteNotification(notificationId: string): Promise<boolean> {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("notificationId", sql.UniqueIdentifier, notificationId)
    .query("DELETE FROM dbo.notifications WHERE notification_id = @notificationId");
  return (result.rowsAffected[0] ?? 0) > 0;
}
