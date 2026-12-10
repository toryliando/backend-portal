import { mkdirSync, writeFileSync } from "node:fs";
import process from "node:process";
import { buildTargets } from "./domain/targets";
import { runQuotesJob } from "./jobs/quotes";
import { redact } from "./lib/redact";
import type { GroupId } from "./providers/types";
import { createProviders } from "../src/providers";
import { D1HttpStore } from "./store/d1-http";
import { MemoryStore } from "./store/memory";
import type { Store } from "./store/types";

const GROUPS: GroupId[] = ["b3", "us", "fx", "crypto", "rate"];

function arg(args: string[], name: string): string | undefined {
  const hit = args.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return undefined;
  return hit.includes("=") ? hit.split("=")[1] : "true";
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] !== "quotes") {
    console.error(
      "uso: cli.ts quotes [--store=dry|d1] [--force] [--now=ISO] [--groups=b3,us,fx,crypto,rate]",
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

  let store: Store;
  let memory: MemoryStore | undefined;
  if (storeKind === "dry") {
    memory = new MemoryStore();
    store = memory;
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

  const result = await runQuotesJob(
    { store, providers: createProviders(), targets: buildTargets() },
    { now, force, ...(groups?.length ? { groups } : {}) },
  );

  console.log(
    redact(JSON.stringify({ store: storeKind, now: now.toISOString(), ...result }, null, 2)),
  );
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
    writeFileSync(
      "spike-output/quotes-dryrun.json",
      redact(JSON.stringify([...memory.quotes.values()], null, 2)),
    );
  }
  if (result.status === "failed") process.exitCode = 1;
}

main().catch((e) => {
  console.error(redact(e instanceof Error ? e.message : String(e)));
  process.exitCode = 1;
});
