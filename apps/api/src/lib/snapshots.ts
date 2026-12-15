export interface SnapshotDb {
  prepare(sql: string): {
    bind(...values: unknown[]): { first<T = unknown>(): Promise<T | null> };
  };
}

export interface SnapshotRecord {
  json: string;
  fresh_until: number;
  updated_at: number;
}

export async function readSnapshot(
  db: SnapshotDb | undefined,
  key: string,
): Promise<SnapshotRecord | null> {
  if (!db) return null;
  return db
    .prepare("SELECT json, fresh_until, updated_at FROM snapshots WHERE key = ?")
    .bind(key)
    .first<SnapshotRecord>();
}
