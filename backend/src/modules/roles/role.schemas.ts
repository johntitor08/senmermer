import { z } from "zod";
import { paginationQuerySchema } from "../../shared/utils/pagination";

export const ROLE_CODE_REGEX = /^[A-Za-z][A-Za-z0-9_]*$/;

export const roleListQuerySchema = paginationQuerySchema.extend({
  search: z.string().max(150).optional(),
  includeInactive: z.coerce.boolean().optional().default(true),
});

export const createRoleSchema = z.object({
  code: z.string().min(1).max(100).regex(ROLE_CODE_REGEX, "Geçersiz rol kodu formatı."),
  name: z.string().min(1).max(150),
  description: z.string().max(1000).nullable().optional(),
  permissions: z.array(z.string().max(150)).default([]),
});

export const updateRoleSchema = z.object({
  name: z.string().min(1).max(150).optional(),
  description: z.string().max(1000).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const updateRolePermissionsSchema = z.object({
  permissions: z.array(z.string().max(150)),
});

export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
export type UpdateRolePermissionsInput = z.infer<typeof updateRolePermissionsSchema>;
