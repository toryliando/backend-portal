import {
  UNIVERSE,
  assetDetailSchema,
  screenerRowSchema,
  snapshotKey,
  type AssetDetailResponse,
  type ScreenerRow,
  type UniverseAsset,
} from "@portal/contracts";
import type { GroupId } from "../providers/types";
import type { FundamentalsRow, PriceStatsRow, QuoteRow, SnapshotRow } from "../store/types";
import { freshUntil } from "./freshness";
import type { Extra } from "./fundamentals";
import { underlyingOf } from "./us-fundamentals";

const r2 = (n: number) => Math.round(n * 100) / 100;
const r2n = (n: number | null) => (n == null ? null : r2(n));
const nf = (n: number, d = 2) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });

function sparkOf(raw: string | null): number[] | undefined {
  if (!raw) return undefined;
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) && v.every((x) => typeof x === "number") ? (v as number[]) : undefined;
  } catch {
    return undefined;
  }
}

function extraOf(raw: string): Extra {
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === "object" ? (v as Extra) : {};
  } catch {
    return {};
  }
}

export function buildScreenerRows(
  quotes: QuoteRow[],
  fundamentals: FundamentalsRow[],
  stats: PriceStatsRow[] = [],
): ScreenerRow[] {
  const q = new Map(quotes.map((r) => [r.symbol, r]));
  const f = new Map(fundamentals.map((r) => [r.symbol, r]));
  const s = new Map(stats.map((r) => [r.symbol, r]));
  const rows: ScreenerRow[] = [];
  for (const a of UNIVERSE) {
    const quote = q.get(a.symbol);
    const und = a.cls === "bdrs" ? underlyingOf(a) : undefined;
    const fund = f.get(und ?? a.symbol); // BDR: fundamentos da ação original
    if (!quote || !fund) continue; // sem fundamentos, sem linha (nunca inventa zero)
    const parsed = screenerRowSchema.safeParse({
      symbol: a.symbol,
      name: a.name,
      cls: a.cls,
      market: a.market,
      sector: a.sector,
      currency: a.currency,
      price: quote.price,
      change: quote.change,
      dy: r2(fund.dy ?? 0),
      pl: r2n(fund.pl),
      pvp: r2n(fund.pvp),
      margin: r2n(fund.margin),
      roe: r2n(fund.roe),
      marketCap: a.cls === "bdrs" ? null : r2n(fund.marketCap), // o valor de mercado da origem está em US$
      volume: r2n(fund.volume ?? s.get(a.symbol)?.volume ?? null),
      ...(fund.vacancy != null ? { vacancy: r2(fund.vacancy) } : {}),
      ...(und ? { underlying: und } : {}),
    });
    if (parsed.success) rows.push(parsed.data);
  }
  return rows;
}

function indicatorsFor(
  asset: UniverseAsset,
  f: FundamentalsRow | undefined,
): Record<string, string | number> {
  if (!f) return {};
  const x = extraOf(f.indicators);
  const ind: Record<string, string | number> = {};
  if (asset.cls === "acoes" || asset.cls === "stocks") {
    if (f.pl != null) ind["P/L"] = nf(f.pl);
    if (f.dy != null) ind["Dividend Yield"] = `${nf(f.dy)}%`;
    if (f.pvp != null) ind["P/VP"] = nf(f.pvp);
    if (f.roe != null) ind["ROE"] = `${nf(f.roe)}%`;
    if (f.margin != null) ind["Margem líquida"] = `${nf(f.margin)}%`;
    if (x.divLiqEbitda != null) ind["Dív. Líq. / EBITDA"] = nf(x.divLiqEbitda);
    if (x.lpa != null) ind["LPA (Lucro por Ação)"] = nf(x.lpa);
    if (x.vpa != null) ind["VPA (Valor Patr./Ação)"] = nf(x.vpa);
  } else if (asset.cls === "bdrs") {
    // Indicadores da ação original: o sufixo deixa isso explícito em cada cartão. Sem LPA e VPA (moeda e paridade)
    const tag = ` · ${underlyingOf(asset) ?? "origem"}`;
    if (f.pl != null) ind[`P/L${tag}`] = nf(f.pl);
    if (f.dy != null) ind[`Dividend Yield${tag}`] = `${nf(f.dy)}%`;
    if (f.pvp != null) ind[`P/VP${tag}`] = nf(f.pvp);
    if (f.roe != null) ind[`ROE${tag}`] = `${nf(f.roe)}%`;
    if (f.margin != null) ind[`Margem líquida${tag}`] = `${nf(f.margin)}%`;
    if (x.divLiqEbitda != null) ind[`Dív. Líq. / EBITDA${tag}`] = nf(x.divLiqEbitda);
  } else if (asset.cls === "fiis") {
    if (f.dy != null) ind["Dividend Yield"] = `${nf(f.dy)}%`;
    if (f.pvp != null) ind["P/VP"] = nf(f.pvp);
    if (x.rendMensal != null) ind["Rendimento médio mensal (12m)"] = `R$ ${nf(x.rendMensal)}`;
    if (f.vacancy != null) ind["Vacância física"] = `${nf(f.vacancy)}%`;
    if (x.patrimonioBi != null) ind["Patrimônio líquido"] = `R$ ${nf(x.patrimonioBi)} bi`;
    if (f.volume != null) ind["Liquidez diária"] = `R$ ${nf(f.volume, 1)} mi`;
    if (x.vpa != null) ind["VPA (Valor Patrimonial)"] = `R$ ${nf(x.vpa)}`;
  }
  return ind;
}

export function buildAssetDetail(
  asset: UniverseAsset,
  q: QuoteRow,
  f?: FundamentalsRow,
  stats?: PriceStatsRow,
): AssetDetailResponse | null {
  const spark = sparkOf(q.spark);
  // Fundamentus (liquidez de 2 meses) tem prioridade no volume; as 52 semanas vêm do histórico
  const volume = f?.volume ?? stats?.volume ?? null;
  const parsed = assetDetailSchema.safeParse({
    symbol: asset.symbol,
    name: asset.name,
    market: asset.market,
    sector: asset.sector,
    price: q.price,
    change: q.change,
    currency: asset.currency,
    low52: stats?.low52 ?? f?.low52 ?? null,
    high52: stats?.high52 ?? f?.high52 ?? null,
    volume: volume != null ? `${nf(volume, 1)} mi` : null,
    marketCap: asset.cls !== "bdrs" && f && f.marketCap != null ? `${nf(f.marketCap, 1)} bi` : null,
    series: spark && spark.length >= 2 ? spark : [q.price, q.price],
    indicators: indicatorsFor(asset, f),
  });
  return parsed.success ? parsed.data : null;
}

export function buildExtraSnapshots(
  quotes: QuoteRow[],
  fundamentals: FundamentalsRow[],
  now: Date,
  stats: PriceStatsRow[] = [],
): SnapshotRow[] {
  const updatedAt = now.getTime();
  const out: SnapshotRow[] = [];

  const rows = buildScreenerRows(quotes, fundamentals, stats);
  if (rows.length) {
    out.push({
      key: snapshotKey.screener,
      json: JSON.stringify(rows),
      freshUntil: freshUntil(["b3"], now),
      updatedAt,
    });
  }

  const q = new Map(quotes.map((r) => [r.symbol, r]));
  const f = new Map(fundamentals.map((r) => [r.symbol, r]));
  const s = new Map(stats.map((r) => [r.symbol, r]));
  for (const a of UNIVERSE) {
    const quote = q.get(a.symbol);
    if (!quote) continue;
    const fund = f.get((a.cls === "bdrs" ? underlyingOf(a) : undefined) ?? a.symbol);
    const detail = buildAssetDetail(a, quote, fund, s.get(a.symbol));
    if (!detail) continue;
    const group: GroupId = a.cls === "stocks" ? "us" : "b3";
    out.push({
      key: snapshotKey.asset(a.symbol),
      json: JSON.stringify(detail),
      freshUntil: freshUntil([group], now),
      updatedAt,
    });
  }
  return out;
}
