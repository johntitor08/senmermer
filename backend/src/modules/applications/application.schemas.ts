import { z } from "zod";
import { paginationQuerySchema } from "../../shared/utils/pagination";

const APP_KEY_REGEX = /^[a-z][a-z0-9_]{1,99}$/;

const safeUrl = z
  .string()
  .min(1)
  .max(1000)
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }, "Geçerli bir http/https URL olmalıdır.");

const scopeAssignmentSchema = z.object({
  roleCodes: z.array(z.string().max(100)).default([]),
  userIds: z.array(z.string().uuid()).default([]),
});

export const scopePermissionsSchema = z.object({
  view: scopeAssignmentSchema.default({ roleCodes: [], userIds: [] }),
  edit: scopeAssignmentSchema.default({ roleCodes: [], userIds: [] }),
  delete: scopeAssignmentSchema.default({ roleCodes: [], userIds: [] }),
  admin: scopeAssignmentSchema.default({ roleCodes: [], userIds: [] }),
});

export const applicationListQuerySchema = paginationQuerySchema.extend({
  search: z.string().max(150).optional(),
  status: z.enum(["active", "inactive"]).optional(),
});

export const createApplicationSchema = z.object({
  appKey: z.string().regex(APP_KEY_REGEX, "Geçersiz app key formatı (örn: filo_yonetimi)."),
  name: z.string().min(1).max(150),
  description: z.string().max(1000).nullable().optional(),
  iconUrl: safeUrl.nullable().optional(),
  launchUrl: safeUrl,
  status: z.enum(["active", "inactive"]).default("active"),
  accessRoleCodes: z.array(z.string().max(100)).default([]),
  accessUserIds: z.array(z.string().uuid()).default([]),
  permissions: scopePermissionsSchema.optional(),
});

export const updateApplicationSchema = z.object({
  name: z.string().min(1).max(150).optional(),
  description: z.string().max(1000).nullable().optional(),
  iconUrl: safeUrl.nullable().optional(),
  launchUrl: safeUrl.optional(),
  status: z.enum(["active", "inactive"]).optional(),
});

export const accessRolesSchema = z.object({
  roleCodes: z.array(z.string().max(100)),
});

export const accessUsersSchema = z.object({
  userIds: z.array(z.string().uuid()),
});

export const overridesSchema = z.object({
  overrides: z.array(
    z.object({
      userId: z.string().uuid(),
      accessType: z.enum(["allow", "deny"]),
      reason: z.string().max(1000).nullable().optional(),
    })
  ),
});

export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;
export type UpdateApplicationInput = z.infer<typeof updateApplicationSchema>;
export type ScopePermissionsInput = z.infer<typeof scopePermissionsSchema>;
export type AccessRolesInput = z.infer<typeof accessRolesSchema>;
export type AccessUsersInput = z.infer<typeof accessUsersSchema>;
export type OverridesInput = z.infer<typeof overridesSchema>;
