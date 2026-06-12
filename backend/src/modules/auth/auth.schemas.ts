import { z } from "zod";

export const loginSchema = z.object({
  username: z.string().min(1).max(60),
  password: z.string().min(1).max(200),
  deviceId: z.string().max(255).optional(),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(20).max(1000),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(8).max(200),
  revokeOtherSessions: z.boolean().optional().default(false),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
