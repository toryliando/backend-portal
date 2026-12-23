import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { buildTargets } from "./domain/targets";
import { runFundamentalsJob, type FundamentalsJobResult } from "./jobs/fundamentals";
import { runHistoryJob, type HistoryJobResult } from "./jobs/history";
import { runQuotesJob, type QuotesJobResult } from "./jobs/quotes";
import { runSnapshotsJob } from "./jobs/snapshots";
import { runStockFundamentalsJob, type UsFundamentalsJobResult } from "./jobs/us-fundamentals";
import { redact } from "./lib/redact";
import { createProviders } from "./providers";
import type { GroupId } from "./providers/types";
import { D1HttpStore } from "./store/d1-http";
import { MemoryStore } from "./store/memory";
import type { Store } from "./store/types";

const GROUPS: GroupId[] = ["b3", "us", "fx", "crypto", "rate"];
const CMDS = [
  "quotes",
  "fundamentals",
  "usfundamentals",
  "history",
  "snapshots",
  "all",
  "full",
] as const;
type Cmd = (typeof CMDS)[number];
const STATE_FILE = "spike-output/dry-state.json";

function arg(args: string[], name: string): string | undefined {
  const hit = args.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return undefined;
  return hit.includes("=") ? hit.split("=")[1] : "true";
}

const sqlStr = (s: string) => `'${s.replace(/'/g, "''")}'`;

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0] as Cmd | undefined;
  if (!cmd || !CMDS.includes(cmd)) {
    console.error(
      "uso: cli.ts quotes|fundamentals|usfundamentals|history|snapshots|all|full [--store=dry|d1] [--force] [--now=ISO] [--groups=b3,us,fx,crypto,rate] [--symbols=PETR4,NVDA]",
    );
    process.exitCode = 2;
    return;
  }

  const storeKind = arg(args, "store") ?? "d1";
  const force = arg(args, "force") === "true";
  const nowArg = arg(args, "now");
  const now = nowArg ? new Date(nowArg) : new Date();
  if (Number.isNaN(now.getTime())) throw new Error("--now inválido");
  const groups = arg(args, "groups")
    ?.split(",")
    .filter((g): g is GroupId => (GROUPS as string[]).includes(g));
  const symbols = arg(args, "symbols")
    ?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  let store: Store;
  let memory: MemoryStore | undefined;
  if (storeKind === "dry") {
    memory = new MemoryStore();
    store = memory;
    // Mantém o que as rodadas anteriores coletaram (use --fresh para começar do zero)
    if (arg(args, "fresh") !== "true" && existsSync(STATE_FILE)) {
      try {
        memory.load(JSON.parse(readFileSync(STATE_FILE, "utf8")));
      } catch {
        /* estado corrompido: começa do zero */
      }
    }
  } else {
    const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID, CLOUDFLARE_API_TOKEN } = process.env;
    if (!CLOUDFLARE_ACCOUNT_ID || !CLOUDFLARE_D1_DATABASE_ID || !CLOUDFLARE_API_TOKEN) {
      throw new Error(
        "faltam CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID ou CLOUDFLARE_API_TOKEN",
      );
    }
    store = new D1HttpStore({
      accountId: CLOUDFLARE_ACCOUNT_ID,
      databaseId: CLOUDFLARE_D1_DATABASE_ID,
      apiToken: CLOUDFLARE_API_TOKEN,
    });
  }

  const wantQuotes = cmd === "quotes" || cmd === "all" || cmd === "full";
  const wantFund = cmd === "fundamentals" || cmd === "all" || cmd === "full";
  const wantUs = cmd === "usfundamentals" || cmd === "full";
  const wantHist = cmd === "history" || cmd === "full";

  let quotesResult: QuotesJobResult | undefined;
  let fundResult: FundamentalsJobResult | undefined;
  let usResult: UsFundamentalsJobResult | undefined;
  let histResult: HistoryJobResult | undefined;

  if (wantQuotes) {
    quotesResult = await runQuotesJob(
      { store, providers: createProviders(), targets: buildTargets() },
      { now, force, ...(groups?.length ? { groups } : {}) },
    );
    console.log(
      redact(
        JSON.stringify(
          { job: "quotes", store: storeKind, now: now.toISOString(), ...quotesResult },
          null,
          2,
        ),
      ),
    );
  }
  if (wantFund) {
    fundResult = await runFundamentalsJob({ store }, { now });
    console.log(
      redact(JSON.stringify({ job: "fundamentals", store: storeKind, ...fundResult }, null, 2)),
    );
  }
  if (wantUs) {
    usResult = await runStockFundamentalsJob({ store }, { now });
    console.log(
      redact(JSON.stringify({ job: "us-fundamentals", store: storeKind, ...usResult }, null, 2)),
    );
  }
  if (wantHist) {
    histResult = await runHistoryJob({ store }, { now, ...(symbols?.length ? { symbols } : {}) });
    console.log(
      redact(JSON.stringify({ job: "history", store: storeKind, ...histResult }, null, 2)),
    );
  }

  // "skipped" = nada mudou; "failed" = mantém os snapshots antigos (a API os marca como stale no prazo)
  const changed = [
    quotesResult?.status,
    fundResult?.status,
    usResult?.status,
    histResult?.status,
  ].some((s) => s === "ok" || s === "partial");
  if (cmd === "snapshots" || changed) {
    const snap = await runSnapshotsJob(store, now);
    console.log(
      JSON.stringify(
        {
          job: "snapshots",
          ...snap,
          keys: snap.keys.length > 80 ? `${snap.keys.length} chaves` : snap.keys,
        },
        null,
        2,
      ),
    );
  }

  if (memory) {
    console.table(
      [...memory.quotes.values()].map((q) => ({
        symbol: q.symbol,
        price: q.price,
        change: q.change,
        source: q.source,
      })),
    );
    mkdirSync("spike-output", { recursive: true });
    writeFileSync(STATE_FILE, JSON.stringify(memory.dump()));
    writeFileSync(
      "spike-output/quotes-dryrun.json",
      redact(JSON.stringify([...memory.quotes.values()], null, 2)),
    );
    writeFileSync(
      "spike-output/fundamentals-dryrun.json",
      JSON.stringify([...memory.fundamentals.values()], null, 2),
    );
    writeFileSync(
      "spike-output/price-stats-dryrun.json",
      JSON.stringify([...memory.priceStats.values()], null, 2),
    );
    const snaps = [...memory.snapshots.values()];
    writeFileSync(
      "spike-output/snapshots-dryrun.json",
      JSON.stringify(
        snaps.map((s) => ({ key: s.key, bytes: s.json.length, freshUntil: s.freshUntil })),
        null,
        2,
      ),
    );
    // SQL para carregar os snapshots no D1 LOCAL e testar a API sem tocar na nuvem
    const sql = snaps
      .map(
        (s) =>
          `INSERT OR REPLACE INTO snapshots (key, json, fresh_until, updated_at) VALUES (${sqlStr(s.key)}, ${sqlStr(s.json)}, ${s.freshUntil}, ${s.updatedAt});`,
      )
      .join("\n");
    writeFileSync("spike-output/snapshots.sql", sql + "\n");
  }

  const ran = [
    quotesResult?.status,
    fundResult?.status,
    usResult?.status,
    histResult?.status,
  ].filter((s): s is NonNullable<typeof s> => s !== undefined && s !== "skipped");
  if (ran.length && ran.every((s) => s === "failed")) process.exitCode = 1;
}

main().catch((e) => {
  console.error(redact(e instanceof Error ? e.message : String(e)));
  process.exitCode = 1;
});
