import { z } from "zod";
import { paginationQuerySchema } from "../../shared/utils/pagination";

export const departmentListQuerySchema = paginationQuerySchema.extend({
  search: z.string().max(150).optional(),
  includeInactive: z.coerce.boolean().optional().default(false),
});

export const createDepartmentSchema = z.object({
  name: z.string().min(1).max(150),
  code: z.string().min(1).max(60),
  parentDepartmentId: z.string().uuid().nullable().optional(),
});

export const updateDepartmentSchema = z.object({
  name: z.string().min(1).max(150).optional(),
  code: z.string().min(1).max(60).optional(),
  parentDepartmentId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().optional(),
});

export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;
export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>;
