import { z } from "zod";
import { paginationQuerySchema } from "../../shared/utils/pagination";

export const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,60}$/;

export const userListQuerySchema = paginationQuerySchema.extend({
  search: z.string().max(150).optional(),
  status: z.enum(["active", "inactive", "locked"]).optional(),
  departmentId: z.string().uuid().optional(),
  roleCode: z.string().max(100).optional(),
});

export const createUserSchema = z.object({
  username: z.string().regex(USERNAME_REGEX, "Geçersiz kullanıcı adı formatı."),
  displayName: z.string().min(1).max(150),
  email: z.string().email().max(255).nullable().optional(),
  departmentId: z.string().uuid().nullable().optional(),
  roleCodes: z.array(z.string().max(100)).default([]),
  status: z.enum(["active", "inactive"]).default("active"),
  initialPassword: z.string().min(8).max(200),
});

export const updateUserSchema = z.object({
  displayName: z.string().min(1).max(150).optional(),
  email: z.string().email().max(255).nullable().optional(),
  departmentId: z.string().uuid().nullable().optional(),
  username: z.string().regex(USERNAME_REGEX, "Geçersiz kullanıcı adı formatı.").optional(),
});

export const updateUserPasswordSchema = z.object({
  newPassword: z.string().min(8).max(200),
  revokeSessions: z.boolean().optional().default(true),
});

export const updateUserStatusSchema = z.object({
  status: z.enum(["active", "inactive"]),
  unlock: z.boolean().optional().default(false),
});

export const updateUserRolesSchema = z.object({
  roleCodes: z.array(z.string().max(100)),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type UpdateUserPasswordInput = z.infer<typeof updateUserPasswordSchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
export type UpdateUserRolesInput = z.infer<typeof updateUserRolesSchema>;
