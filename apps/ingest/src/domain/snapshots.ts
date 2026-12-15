import {
  MARKET_KEYS,
  UNIVERSE,
  snapshotKey,
  type AssetClass,
  type MarketKey,
  type MarketOverviewResponse,
  type Quote,
} from "@portal/contracts";
import type { GroupId } from "../providers/types";
import type { QuoteRow, SnapshotRow } from "../store/types";
import { freshUntil } from "./freshness";

// Ordem e nomes iguais aos do ticker atual do frontend.
export const TICKER_SYMBOLS = [
  "USD/BRL",
  "IBOV",
  "IFIX",
  "BTC",
  "SPX",
  "EUR/BRL",
  "NDX",
  "SELIC",
] as const;
const TICKER_NAME_OVERRIDE: Record<string, string> = { SELIC: "Selic" };

interface MarketCfg {
  title: string;
  cls: AssetClass;
  group: GroupId;
  indexSymbol?: string;
  indexName: string;
}

const MARKETS: Record<MarketKey, MarketCfg> = {
  acoes: { title: "Ações B3", cls: "acoes", group: "b3", indexSymbol: "IBOV", indexName: "IBOV" },
  fiis: {
    title: "Fundos Imobiliários",
    cls: "fiis",
    group: "b3",
    indexSymbol: "IFIX",
    indexName: "IFIX",
  },
  // Não existe fonte grátis do BDRX: o card mostra a média das variações, rotulada como tal.
  bdrs: { title: "BDRs", cls: "bdrs", group: "b3", indexName: "Média BDRs" },
  sp500: { title: "S&P 500", cls: "stocks", group: "us", indexSymbol: "SPX", indexName: "SPX" },
};

const MIN_MEMBERS = 6;
const fmtIndex = (n: number) => Math.round(n).toLocaleString("pt-BR");

function parseSpark(raw: string | null): number[] | undefined {
  if (!raw) return undefined;
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) && v.every((x) => typeof x === "number") ? (v as number[]) : undefined;
  } catch {
    return undefined;
  }
}

function toQuote(r: QuoteRow, opts: { name?: string; spark?: boolean } = {}): Quote {
  const spark = opts.spark ? parseSpark(r.spark) : undefined;
  return {
    symbol: r.symbol,
    name: opts.name ?? r.name,
    price: r.price,
    change: r.change,
    ...(r.currency ? { currency: r.currency } : {}),
    ...(spark?.length ? { spark } : {}),
  };
}

export function buildTicker(rows: QuoteRow[]): Quote[] {
  const by = new Map(rows.map((r) => [r.symbol, r]));
  return TICKER_SYMBOLS.flatMap((s) => {
    const r = by.get(s);
    return r ? [toQuote(r, { name: TICKER_NAME_OVERRIDE[s] })] : [];
  });
}

export function buildMarket(key: MarketKey, rows: QuoteRow[]): MarketOverviewResponse | null {
  const cfg = MARKETS[key];
  const symbols = new Set(UNIVERSE.filter((a) => a.cls === cfg.cls).map((a) => a.symbol));
  const members = rows.filter((r) => symbols.has(r.symbol));
  if (members.length < MIN_MEMBERS) return null;

  const desc = [...members].sort((a, b) => b.change - a.change);
  const gainers = desc.slice(0, 5);
  const losers = [...desc]
    .reverse()
    .filter((r) => !gainers.includes(r))
    .slice(0, 5);

  const idxRow = cfg.indexSymbol ? rows.find((r) => r.symbol === cfg.indexSymbol) : undefined;
  let index: MarketOverviewResponse["index"];
  if (idxRow) {
    index = { name: cfg.indexName, value: fmtIndex(idxRow.price), change: idxRow.change };
  } else if (!cfg.indexSymbol) {
    const avg = members.reduce((s, r) => s + r.change, 0) / members.length;
    index = { name: cfg.indexName, value: "—", change: Number(avg.toFixed(2)) };
  } else {
    index = { name: cfg.indexName, value: "—", change: 0 }; // índice indisponível
  }

  return {
    title: cfg.title,
    index,
    gainers: gainers.map((r) => toQuote(r, { spark: true })),
    losers: losers.map((r) => toQuote(r, { spark: true })),
  };
}

export function buildSnapshots(rows: QuoteRow[], now: Date): SnapshotRow[] {
  const updatedAt = now.getTime();
  const out: SnapshotRow[] = [];

  const ticker = buildTicker(rows);
  if (ticker.length) {
    out.push({
      key: snapshotKey.ticker,
      json: JSON.stringify(ticker),
      freshUntil: freshUntil(["crypto"], now),
      updatedAt,
    });
  }
  for (const key of MARKET_KEYS) {
    const m = buildMarket(key, rows);
    if (m) {
      out.push({
        key: snapshotKey.market(key),
        json: JSON.stringify(m),
        freshUntil: freshUntil([MARKETS[key].group], now),
        updatedAt,
      });
    }
  }
  return out;
}
