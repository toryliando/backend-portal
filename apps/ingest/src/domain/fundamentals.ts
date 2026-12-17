import { parseNumberBR } from "../providers/fundamentus";

export interface Extra {
  lpa?: number;
  vpa?: number;
  divLiqEbitda?: number;
  patrimonioBi?: number; // FII: patrimônio líquido estimado (R$ bilhões)
  rendMensal?: number; // FII: rendimento médio mensal em 12 meses (R$ por cota)
}

export interface FundamentalsValues {
  dy: number;
  pl: number | null;
  pvp: number | null;
  margin: number | null;
  roe: number | null;
  marketCap: number | null; // bilhões
  volume: number | null; // milhões
  vacancy: number | null;
  extra: Extra;
}

type Row = Record<string, string>;
const n = (row: Row, key: string) => parseNumberBR(row[key]);
const pos = (x: number | null) => (x != null && x > 0 ? x : null);
// O Fundamentus mostra 0,00% quando não calcula a margem (bancos, seguradoras): sem dado, não zero
const zeroAsNull = (x: number | null) => (x === 0 ? null : x);

// Dív. Líq./EBITDA não faz sentido para bancos e seguradoras.
const FINANCIAL_SECTORS = new Set(["Financeiro e Bancos", "Seguros"]);

export function mapAcao(row: Row, sector: string): FundamentalsValues | null {
  const price = n(row, "cotacao");
  const dy = n(row, "divyield");
  if (price == null || dy == null) return null;

  const pl = pos(n(row, "pl")); // P/L negativo ou zero = sem sentido
  const pvp = pos(n(row, "pvp"));
  const patrim = n(row, "patrimliq");
  const liq = n(row, "liq2meses");
  const dliqPatrim = n(row, "divliqpatrim");
  const evEbitda = n(row, "evebitda");

  // Aproximação: com várias classes de ação, usa o preço da classe cotada para o total.
  const marketCap = pvp != null && patrim != null && patrim > 0 ? (pvp * patrim) / 1e9 : null;

  const extra: Extra = {};
  if (pl != null) extra.lpa = price / pl;
  if (pvp != null) extra.vpa = price / pvp;
  if (
    !FINANCIAL_SECTORS.has(sector) &&
    pvp != null &&
    dliqPatrim != null &&
    evEbitda != null &&
    evEbitda > 0 &&
    pvp + dliqPatrim > 0
  ) {
    extra.divLiqEbitda = (dliqPatrim * evEbitda) / (pvp + dliqPatrim);
  }

  return {
    dy,
    pl,
    pvp,
    margin: zeroAsNull(n(row, "mrgliq")),
    roe: n(row, "roe"),
    marketCap,
    volume: liq != null ? liq / 1e6 : null,
    vacancy: null,
    extra,
  };
}

export function mapFii(row: Row, sector: string): FundamentalsValues | null {
  const price = n(row, "cotacao");
  const dy = n(row, "dividendyield");
  if (price == null || dy == null) return null;

  const pvp = pos(n(row, "pvp"));
  const vm = n(row, "valordemercado");
  const liq = n(row, "liquidez");
  const marketCap = vm != null && vm > 0 ? vm / 1e9 : null;

  const extra: Extra = { rendMensal: (price * dy) / 100 / 12 };
  if (pvp != null) extra.vpa = price / pvp;
  if (pvp != null && marketCap != null) extra.patrimonioBi = marketCap / pvp;

  return {
    dy,
    pl: null,
    pvp,
    margin: null,
    roe: null,
    marketCap,
    volume: liq != null ? liq / 1e6 : null,
    vacancy: sector.includes("Papel") ? null : n(row, "vacanciamedia"), // FII de papel não tem vacância física
    extra,
  };
}
