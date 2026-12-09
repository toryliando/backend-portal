import { INSTRUMENTS, UNIVERSE } from "@portal/contracts";
import type { GroupId, ProviderId, Target } from "../providers/types";

// Ordem de preferência por alvo. Se o spike mostrar o Yahoo bloqueado no Actions,
// é aqui que se reordena (ex.: brapi primeiro nos ativos B3).
const INSTRUMENT_CFG: Record<string, { group: GroupId; ids: Target["ids"]; chain: ProviderId[] }> =
  {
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
    },
    SMLL: { group: "b3", ids: { brapi: "^SMLL" }, chain: ["brapi"] },
    IDIV: { group: "b3", ids: { brapi: "^IDIV" }, chain: ["brapi"] },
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
  const assets = UNIVERSE.map<Target>((a) =>
    a.cls === "stocks"
      ? {
          symbol: a.symbol,
          name: a.name,
          currency: a.currency,
          group: "us",
          ids: { yahoo: a.yahoo, finnhub: a.symbol },
          chain: ["yahoo", "finnhub"],
        }
      : {
          symbol: a.symbol,
          name: a.name,
          currency: a.currency,
          group: "b3",
          ids: { yahoo: a.yahoo, brapi: a.symbol, hgbrasil: `B3:${a.symbol}` },
          chain: ["yahoo", "brapi", "hgbrasil"],
        },
  );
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
