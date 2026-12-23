import { UNIVERSE, type UniverseAsset } from "@portal/contracts";
import type { Extra, FundamentalsValues } from "./fundamentals";

type Rec = Record<string, unknown>;

// Reserva caso o universo não traga o campo "underlying" nos BDRs
const FALLBACK_UNDERLYING: Record<string, string> = {
  NVDC34: "NVDA",
  AAPL34: "AAPL",
  MSFT34: "MSFT",
  AMZO34: "AMZN",
  GOGL34: "GOOGL",
  M1TA34: "META",
  TSLA34: "TSLA",
  JPMC34: "JPM",
  COCA34: "KO",
  DISB34: "DIS",
};

export const underlyingOf = (a: UniverseAsset): string | undefined =>
  a.underlying ?? FALLBACK_UNDERLYING[a.symbol];

// Stocks do universo + ações originais dos BDRs (KO e DIS não estão no universo)
export function usFundamentalSymbols(): string[] {
  const set = new Set<string>();
  for (const a of UNIVERSE) {
    if (a.cls === "stocks") set.add(a.symbol);
    if (a.cls === "bdrs") {
      const u = underlyingOf(a);
      if (u) set.add(u);
    }
  }
  return [...set];
}

const num = (o: Rec, k: string): number | null => {
  const v = o[k];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
};
const pos = (x: number | null) => (x != null && x > 0 ? x : null);
const x100 = (x: number | null) => (x == null ? null : x * 100);

export function mapUsStock(profile: Rec, ratios: Rec, metrics: Rec): FundamentalsValues | null {
  const price = num(profile, "price");
  if (price == null || price <= 0) return null;

  // DY pelos dividendos dos 12 meses: o campo pronto do provedor diverge muito entre fontes
  const dps = num(ratios, "dividendPerShareTTM");
  const dy = dps != null && dps >= 0 ? (dps / price) * 100 : 0;

  const mc = num(profile, "marketCap");
  const financial = profile["sector"] === "Financial Services";

  const extra: Extra = {};
  const lpa = num(ratios, "netIncomePerShareTTM");
  const vpa = num(ratios, "bookValuePerShareTTM");
  const nd = num(metrics, "netDebtToEBITDATTM");
  if (lpa != null) extra.lpa = lpa;
  if (vpa != null) extra.vpa = vpa;
  if (!financial && nd != null) extra.divLiqEbitda = nd; // sem sentido para bancos

  return {
    dy,
    pl: pos(num(ratios, "priceToEarningsRatioTTM")),
    pvp: pos(num(ratios, "priceToBookRatioTTM")),
    margin: x100(num(ratios, "netProfitMarginTTM")),
    roe: x100(num(metrics, "returnOnEquityTTM")),
    marketCap: mc != null && mc > 0 ? mc / 1e9 : null,
    volume: null, // o volume vem do histórico (price_stats)
    vacancy: null,
    extra,
  };
}
