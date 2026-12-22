import { buildExtraSnapshots } from "../domain/screener";
import { buildSnapshots } from "../domain/snapshots";
import type { Store } from "../store/types";

export async function runSnapshotsJob(store: Store, now: Date) {
  const [quotes, fundamentals, stats] = await Promise.all([
    store.getQuotes(),
    store.getFundamentals(),
    store.getPriceStats(),
  ]);
  const snaps = [
    ...buildSnapshots(quotes, now),
    ...buildExtraSnapshots(quotes, fundamentals, now, stats),
  ];
  if (snaps.length) await store.putSnapshots(snaps);
  return {
    quotes: quotes.length,
    fundamentals: fundamentals.length,
    priceStats: stats.length,
    written: snaps.length,
    keys: snaps.map((s) => s.key),
  };
}
