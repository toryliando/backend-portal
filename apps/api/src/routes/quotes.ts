import { Hono } from "hono";
import { isMarketKey, snapshotKey } from "@portal/contracts";
import { serveSnapshot } from "../lib/serve";
import type { Bindings } from "../types";
import { assetHandler } from "./asset";
import { screenerHandler } from "./screener";
import { historyHandler } from "./history";

export const quotes = new Hono<{ Bindings: Bindings }>();

quotes.get("/ticker", (c) => serveSnapshot(c, snapshotKey.ticker));
quotes.get("/screener", screenerHandler);
quotes.get("/:ticker/history", historyHandler);

// chave de mercado (acoes|fiis|bdrs|sp500) serve o card; qualquer outra coisa cai na rota de ativo
quotes.get("/:marketKey", async (c, next) => {
  const key = c.req.param("marketKey");
  if (!isMarketKey(key)) return next();
  return serveSnapshot(c, snapshotKey.market(key));
});
quotes.get("/:ticker", assetHandler);
