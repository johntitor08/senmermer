import { z } from "zod";
import { PaginationMeta } from "../responses/sendSuccess";

export const MAX_PAGE_SIZE = 100;

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(20),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export function buildPaginationMeta(
  page: number,
  pageSize: number,
  total: number
): PaginationMeta {
  return {
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export function offsetOf(page: number, pageSize: number): number {
  return (page - 1) * pageSize;
}

/**
 * Sorting whitelist yardımcıcı. Kullanıcıdan gelen kolon adı asla doğrudan SQL'e eklenmez.
 */
export function safeSort(
  requested: string | undefined,
  whitelist: Record<string, string>,
  fallback: string
): string {
  if (requested && Object.prototype.hasOwnProperty.call(whitelist, requested)) {
    return whitelist[requested] as string;
  }
  return fallback;
}
