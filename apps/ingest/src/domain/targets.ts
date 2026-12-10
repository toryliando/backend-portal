import { INSTRUMENTS, UNIVERSE } from "@portal/contracts";
import type { GroupId, ProviderId, Target } from "../providers/types";

interface InstrumentCfg {
  group: GroupId;
  ids: Target["ids"];
  chain: ProviderId[];
  refreshMinutes?: number;
}

// IFIX/SMLL/IDIV só existem na brapi/HG (planos grátis: 33 e 30 req/dia): atualizam a cada 150 min.
// Se o spike mostrar que a brapi grátis não entrega esses índices, o fallback é o HG (também limitado).
const INSTRUMENT_CFG: Record<string, InstrumentCfg> = {
  "USD/BRL": {
    group: "fx",
    ids: { yahoo: "BRL=X", hgbrasil: "FOREX:USDBRL" },
    chain: ["yahoo", "hgbrasil"],
  },
  "EUR/BRL": {
    group: "fx",
    ids: { yahoo: "EURBRL=X", hgbrasil: "FOREX:EURBRL" },
    chain: ["yahoo", "hgbrasil"],
  },
  IBOV: {
    group: "b3",
    ids: { yahoo: "^BVSP", brapi: "^BVSP", hgbrasil: "INDEXB3:IBOV" },
    chain: ["yahoo", "brapi", "hgbrasil"],
  },
  IFIX: {
    group: "b3",
    ids: { brapi: "^IFIX", hgbrasil: "INDEXB3:IFIX" },
    chain: ["brapi", "hgbrasil"],
    refreshMinutes: 150,
  },
  SMLL: { group: "b3", ids: { brapi: "^SMLL" }, chain: ["brapi"], refreshMinutes: 150 },
  IDIV: { group: "b3", ids: { brapi: "^IDIV" }, chain: ["brapi"], refreshMinutes: 150 },
  BTC: {
    group: "crypto",
    ids: { coingecko: "bitcoin", yahoo: "BTC-USD" },
    chain: ["coingecko", "yahoo"],
  },
  SPX: { group: "us", ids: { yahoo: "^GSPC" }, chain: ["yahoo"] },
  NDX: { group: "us", ids: { yahoo: "^NDX" }, chain: ["yahoo"] },
  SELIC: { group: "rate", ids: { bcb: "432" }, chain: ["bcb"] },
};

export function buildTargets(): Target[] {
  const assets = UNIVERSE.map<Target>((a) => {
    const base = { symbol: a.symbol, name: a.name, currency: a.currency };
    if (a.cls === "stocks") {
      return {
        ...base,
        group: "us",
        ids: { yahoo: a.yahoo, finnhub: a.symbol },
        chain: ["yahoo", "finnhub"],
      };
    }
    if (a.cls === "fiis") {
      // brapi grátis não entrega FIIs
      return {
        ...base,
        group: "b3",
        ids: { yahoo: a.yahoo, hgbrasil: `B3:${a.symbol}` },
        chain: ["yahoo", "hgbrasil"],
      };
    }
    if (a.cls === "bdrs") {
      // brapi grátis para BDR: não confirmado; se o spike falhar, remova brapi daqui
      return {
        ...base,
        group: "b3",
        ids: { yahoo: a.yahoo, brapi: a.symbol },
        chain: ["yahoo", "brapi"],
      };
    }
    return {
      ...base,
      group: "b3",
      ids: { yahoo: a.yahoo, brapi: a.symbol, hgbrasil: `B3:${a.symbol}` },
      chain: ["yahoo", "brapi", "hgbrasil"],
    };
  });

  const instruments = INSTRUMENTS.map<Target>((i) => {
    const cfg = INSTRUMENT_CFG[i.symbol];
    if (!cfg) throw new Error(`instrumento sem configuração: ${i.symbol}`);
    return {
      symbol: i.symbol,
      name: i.name,
      ...(i.currency ? { currency: i.currency } : {}),
      ...cfg,
    };
  });

  return [...assets, ...instruments];
}
