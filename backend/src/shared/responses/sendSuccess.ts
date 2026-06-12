import { Response } from "express";

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  options?: { statusCode?: number; pagination?: PaginationMeta }
): void {
  const meta: Record<string, unknown> = {
    requestId: res.req.requestId,
    timestamp: new Date().toISOString(),
  };
  if (options?.pagination) {
    meta.pagination = options.pagination;
  }
  res.status(options?.statusCode ?? 200).json({
    success: true,
    data,
    meta,
  });
}
