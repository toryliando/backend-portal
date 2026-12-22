import { mkdirSync, writeFileSync } from "node:fs";

const UA = "Mozilla/5.0 (compatible; PortalInvestidorSpike/0.1)";
const SECRETS = [process.env.FMP_API_KEY, process.env.FINNHUB_API_KEY].filter(
  (s): s is string => !!s && s.length > 3,
);
const mask = (s: string) => SECRETS.reduce((acc, k) => acc.split(k).join("***"), s);
const WANT =
  /(peratio|priceearnings|pricetoearn|pricetobook|book|roe|returnonequity|margin|yield|marketcap|debttoequity|52week|range|beta)/i;

async function call(url: string) {
  const t0 = Date.now();
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(20000),
    });
    const body = await res.text();
    return { status: res.status, ms: Date.now() - t0, body };
  } catch (e) {
    return { status: 0, ms: Date.now() - t0, body: String(e) };
  }
}

function summarize(r: { status: number; ms: number; body: string }) {
  let j: any;
  try {
    j = JSON.parse(r.body);
  } catch {
    j = undefined;
  }
  const item = Array.isArray(j) ? j[0] : (j?.metric ?? j);
  const picked =
    item && typeof item === "object"
      ? Object.fromEntries(
          Object.entries(item)
            .filter(([k, v]) => WANT.test(k) && (typeof v === "number" || typeof v === "string"))
            .slice(0, 30),
        )
      : {};
  return {
    status: r.status,
    ms: r.ms,
    keys: item && typeof item === "object" ? Object.keys(item).slice(0, 80) : null,
    picked,
    error: r.status === 200 ? undefined : mask(r.body.slice(0, 200)),
  };
}

async function main() {
  const out: Record<string, unknown> = { ranAt: new Date().toISOString() };
  const fmp = process.env.FMP_API_KEY;
  if (fmp) {
    for (const [name, path] of [
      ["fmp profile NVDA", "profile?symbol=NVDA"],
      ["fmp quote NVDA", "quote?symbol=NVDA"],
      ["fmp ratios-ttm NVDA", "ratios-ttm?symbol=NVDA"],
      ["fmp key-metrics-ttm NVDA", "key-metrics-ttm?symbol=NVDA"],
      ["fmp profile LLY", "profile?symbol=LLY"],
    ] as const) {
      out[name] = summarize(
        await call(`https://financialmodelingprep.com/stable/${path}&apikey=${fmp}`),
      );
    }
  } else out["fmp"] = "sem FMP_API_KEY";

  const fh = process.env.FINNHUB_API_KEY;
  if (fh)
    out["finnhub metric NVDA"] = summarize(
      await call(`https://finnhub.io/api/v1/stock/metric?symbol=NVDA&metric=all&token=${fh}`),
    );
  else out["finnhub"] = "sem FINNHUB_API_KEY";

  // esperado: 401 (exige crumb). Documenta por que não usamos esse endpoint
  out["yahoo quoteSummary NVDA"] = summarize(
    await call(
      "https://query1.finance.yahoo.com/v10/finance/quoteSummary/NVDA?modules=summaryDetail",
    ),
  );

  mkdirSync("spike-output", { recursive: true });
  writeFileSync("spike-output/stocks.json", mask(JSON.stringify(out, null, 2)));
  console.log(mask(JSON.stringify(out, null, 2)));
}

main().catch((e) => {
  console.error(mask(String(e)));
  process.exitCode = 1;
});
