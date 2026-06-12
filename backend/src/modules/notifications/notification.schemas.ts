import { z } from "zod";
import { paginationQuerySchema } from "../../shared/utils/pagination";

export const notificationListQuerySchema = paginationQuerySchema.extend({
  unreadOnly: z.coerce.boolean().optional().default(false),
});

export const createNotificationSchema = z
  .object({
    title: z.string().min(1).max(250),
    body: z.string().min(1).max(2000),
    category: z.enum(["security", "authorization", "account", "system"]),
    severity: z.enum(["info", "warning", "critical"]),
    recipientUserId: z.string().uuid().nullable().optional(),
    targetRoleCodes: z.array(z.string().max(100)).default([]),
    relatedEntityType: z.string().max(100).nullable().optional(),
    relatedEntityId: z.string().max(150).nullable().optional(),
  })
  .refine(
    (value) => value.recipientUserId != null || value.targetRoleCodes.length > 0,
    "Bildirim bir kullanıcıya veya en az bir role hedeflenmelidir."
  );

export type CreateNotificationInput = z.infer<typeof createNotificationSchema>;
