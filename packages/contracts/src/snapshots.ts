import type { AssetClass, MarketKey } from "./index";

export const MARKET_KEYS: readonly MarketKey[] = ["acoes", "fiis", "bdrs", "sp500"];
export const ASSET_CLASSES: readonly AssetClass[] = ["acoes", "fiis", "bdrs", "stocks"];

export const snapshotKey = {
  ticker: "ticker",
  screener: "screener:all",
  market: (k: MarketKey) => `market:${k}`,
  asset: (symbol: string) => `asset:${symbol.toUpperCase()}`,
} as const;

export const isMarketKey = (s: string): s is MarketKey =>
  (MARKET_KEYS as readonly string[]).includes(s);
export const isAssetClass = (s: string): s is AssetClass =>
  (ASSET_CLASSES as readonly string[]).includes(s);
