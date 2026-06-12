import type { IResult } from "mssql";

/**
 * mssql `recordsets` alanına güvenli indeksli erişim.
 * Çoklu SELECT içeren batch sorgularında kullanılır.
 */
export function recordsetAt<T>(result: IResult<unknown>, index: number): T[] {
  const sets = result.recordsets as unknown as T[][];
  return sets[index] ?? [];
}
