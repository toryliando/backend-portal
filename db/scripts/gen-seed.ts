import { mkdirSync, writeFileSync } from "node:fs";
import { UNIVERSE } from "@portal/contracts";

const q = (s: string | undefined) => (s == null ? "NULL" : `'${s.replace(/'/g, "''")}'`);

const rows = UNIVERSE.map(
  (a) =>
    `INSERT OR REPLACE INTO assets (symbol, name, cls, market, sector, currency, yahoo_symbol, underlying, active) VALUES (${q(a.symbol)}, ${q(a.name)}, ${q(a.cls)}, ${q(a.market)}, ${q(a.sector)}, ${q(a.currency)}, ${q(a.yahoo)}, ${q(a.underlying)}, 1);`,
);

mkdirSync("seed", { recursive: true });
writeFileSync("seed/assets.sql", rows.join("\n") + "\n");
console.log(`seed/assets.sql gerado com ${rows.length} ativos`);
