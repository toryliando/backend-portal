import { INSTRUMENTS, UNIVERSE } from "@portal/contracts";
import { median, sleep, timedFetch, writeOutput } from "./util";

const UA = "Mozilla/5.0 (compatible; PortalInvestidorSpike/0.1; +https://github.com)";
const DELAY_MS = 350;

interface SymbolReport {
  symbol: string;
  status: number | "erro";
  ms: number;
  price?: number;
  chartPreviousClose?: number;
  prevDayClose?: number;
  changePct?: number;
  points?: number;
  currency?: string;
  exchange?: string;
  ageMinutes?: number;
  note?: string;
}

async function chart(symbol: string, range: string, interval: string) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}&includePrePost=false`;
  return timedFetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
}

function parse(body: string) {
  const json = JSON.parse(body) as any;
  const r = json?.chart?.result?.[0];
  if (!r) return { error: json?.chart?.error?.description ?? "sem resultado" };
  const ts: number[] = r.timestamp ?? [];
  const closes: (number | null)[] = r.indicators?.quote?.[0]?.close ?? [];
  const off: number = r.meta?.gmtoffset ?? 0;
  const dayOf = (t: number) => new Date((t + off) * 1000).toISOString().slice(0, 10);
  const lastDay = ts.length ? dayOf(ts[ts.length - 1]!) : "";
  let prevDayClose: number | undefined;
  for (let i = ts.length - 1; i >= 0; i--) {
    if (dayOf(ts[i]!) !== lastDay && closes[i] != null) {
      prevDayClose = closes[i]!;
      break;
    }
  }
  return { r, ts, closes, prevDayClose };
}

async function main() {
  const symbols = [
    ...UNIVERSE.map((a) => a.yahoo),
    ...INSTRUMENTS.filter((i) => i.yahoo).map((i) => i.yahoo as string),
  ];
  const reports: SymbolReport[] = [];

  for (const symbol of symbols) {
    try {
      const res = await chart(symbol, "5d", "15m");
      if (res.status !== 200) {
        reports.push({ symbol, status: res.status, ms: res.ms, note: res.body.slice(0, 120) });
      } else {
        const p = parse(res.body);
        if ("error" in p) {
          reports.push({ symbol, status: 200, ms: res.ms, note: p.error });
        } else {
          const price = p.r.meta?.regularMarketPrice as number | undefined;
          const lastTs = p.ts[p.ts.length - 1];
          reports.push({
            symbol,
            status: 200,
            ms: res.ms,
            price,
            chartPreviousClose: p.r.meta?.chartPreviousClose,
            prevDayClose: p.prevDayClose,
            changePct:
              price && p.prevDayClose
                ? +((price / p.prevDayClose - 1) * 100).toFixed(2)
                : undefined,
            points: p.closes.filter((c) => c != null).length,
            currency: p.r.meta?.currency,
            exchange: p.r.meta?.exchangeName,
            ageMinutes: lastTs ? Math.round((Date.now() / 1000 - lastTs) / 60) : undefined,
          });
        }
      }
    } catch (e) {
      reports.push({ symbol, status: "erro", ms: 0, note: String(e).slice(0, 120) });
    }
    await sleep(DELAY_MS);
  }

  // Séries longas (insumo da Issue #15) em 3 símbolos de amostra
  const histSamples = ["PETR4.SA", "NVDA", "HGLG11.SA"];
  const history: Record<string, Record<string, number | string>> = {};
  for (const s of histSamples) {
    history[s] = {};
    for (const [range, interval] of [
      ["1y", "1d"],
      ["5y", "1wk"],
      ["max", "1mo"],
    ] as const) {
      try {
        const res = await chart(s, range, interval);
        const p = res.status === 200 ? parse(res.body) : { error: `HTTP ${res.status}` };
        history[s]![`${range}/${interval}`] =
          "error" in p ? String(p.error) : p.closes.filter((c) => c != null).length;
      } catch (e) {
        history[s]![`${range}/${interval}`] = String(e).slice(0, 80);
      }
      await sleep(DELAY_MS);
    }
  }

  const ok = reports.filter((r) => r.status === 200 && r.price != null);
  const summary = {
    ranAt: new Date().toISOString(),
    runner: process.env.GITHUB_ACTIONS ? "github-actions" : "local",
    total: reports.length,
    ok: ok.length,
    http429: reports.filter((r) => r.status === 429).length,
    failures: reports
      .filter((r) => !(r.status === 200 && r.price != null))
      .map((r) => ({ s: r.symbol, status: r.status, note: r.note })),
    medianLatencyMs: median(ok.map((r) => r.ms)),
    maxAgeMinutes: Math.max(0, ...ok.map((r) => r.ageMinutes ?? 0)),
  };
  console.log(JSON.stringify(summary, null, 2));
  writeOutput(`yahoo-${summary.runner}`, { summary, reports, history });
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 0; // spike nunca derruba o workflow
});
