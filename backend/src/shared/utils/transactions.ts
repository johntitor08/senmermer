import { getPool, sql } from "../../config/database";

/**
 * Transaction yaşam döngüsünü tek noktadan yönetir: begin/commit, hata
 * durumunda rollback. Rollback hatası orijinal hatayı gölgelemez.
 */
export async function withTransaction<T>(
  fn: (transaction: sql.Transaction) => Promise<T>
): Promise<T> {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const result = await fn(transaction);
    await transaction.commit();
    return result;
  } catch (err) {
    try {
      await transaction.rollback();
    } catch {
      // transaction sunucu tarafından zaten abort edilmiş olabilir
    }
    throw err;
  }
}
