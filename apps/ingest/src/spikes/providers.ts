import { UNIVERSE } from "@portal/contracts";
import { redact, timedFetch, writeOutput } from "./util";

const UA = "Mozilla/5.0 (compatible; PortalInvestidorSpike/0.1)";
type Detail = Record<string, unknown>;
interface Check {
  name: string;
  needs?: string[];
  run: () => Promise<Detail>;
}

const env = (k: string) => process.env[k] ?? "";
const iso = (d: Date) => d.toISOString().slice(0, 10);
const jsonOf = (body: string): any => {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
};
const strip = (s: string) =>
  s
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// Tabela HTML do Fundamentus: { cabeçalho -> valor } por papel
function parseFundamentus(html: string) {
  const headers = [...html.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => strip(m[1]!));
  const rows = new Map<string, Record<string, string>>();
  for (const tr of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const cells = [...tr[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => strip(m[1]!));
    if (cells.length < 3) continue;
    const row: Record<string, string> = {};
    cells.forEach((c, i) => (row[headers[i] ?? `col${i}`] = c));
    rows.set(cells[0]!, row);
  }
  return { headers, rows };
}

async function fundamentus(path: string, cls: "acoes" | "fiis"): Promise<Detail> {
  const r = await timedFetch(`https://www.fundamentus.com.br/${path}`, {
    headers: { "User-Agent": UA, "Accept-Language": "pt-BR,pt;q=0.9" },
  });
  const { headers, rows } = parseFundamentus(r.body);
  const wanted = UNIVERSE.filter((a) => a.cls === cls).map((a) => a.symbol);
  return {
    status: r.status,
    ms: r.ms,
    columns: headers,
    totalRows: rows.size,
    found: wanted.filter((s) => rows.has(s)),
    missing: wanted.filter((s) => !rows.has(s)),
    sample: rows.get(wanted[0]!) ?? null,
  };
}

async function brapi(): Promise<Detail> {
  const out: Detail = {};
  for (const sym of ["PETR4", "HGLG11", "NVDC34", "^BVSP", "^IFIX", "^IDIV", "^SMLL"]) {
    const r = await timedFetch(
      `https://brapi.dev/api/quote/${encodeURIComponent(sym)}?token=${env("BRAPI_TOKEN")}`,
      {
        headers: { "User-Agent": UA },
      },
    );
    const j = jsonOf(r.body);
    out[sym] = {
      status: r.status,
      ms: r.ms,
      price: j?.results?.[0]?.regularMarketPrice ?? null,
      error: r.status === 200 ? undefined : redact(r.body.slice(0, 160)),
      headers: r.headers,
    };
  }
  return out;
}

const checks: Check[] = [
  { name: "brapi (índices e tickers no plano grátis)", needs: ["BRAPI_TOKEN"], run: brapi },
  {
    name: "hgbrasil (IFIX, FX)",
    needs: ["HGBRASIL_KEY"],
    run: async () => {
      const r = await timedFetch(
        `https://api.hgbrasil.com/v2/finance/quotes?tickers=INDEXB3:IFIX,INDEXB3:IBOV,FOREX:USDBRL&key=${env("HGBRASIL_KEY")}`,
        { headers: { "User-Agent": UA } },
      );
      const j = jsonOf(r.body);
      return {
        status: r.status,
        ms: r.ms,
        sample: redact(JSON.stringify(j?.results ?? r.body.slice(0, 200))).slice(0, 600),
        headers: r.headers,
      };
    },
  },
  { name: "fundamentus ações (resultado.php)", run: () => fundamentus("resultado.php", "acoes") },
  {
    name: "fundamentus FIIs (fii_resultado.php)",
    run: () => fundamentus("fii_resultado.php", "fiis"),
  },
  {
    name: "bcb sgs (432 Selic meta, 433 IPCA, 1 dólar)",
    run: async () => {
      const out: Detail = {};
      for (const s of [432, 433, 1]) {
        const r = await timedFetch(
          `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${s}/dados/ultimos/2?formato=json`,
          { headers: { "User-Agent": UA } },
        );
        out[`serie_${s}`] = {
          status: r.status,
          ms: r.ms,
          data: jsonOf(r.body) ?? r.body.slice(0, 120),
        };
      }
      return out;
    },
  },
  {
    name: "bcb focus (expectativas IPCA)",
    run: async () => {
      const q = "$top=3&$orderby=Data desc&$filter=Indicador eq 'IPCA'&$format=json";
      const r = await timedFetch(
        `https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoMensais?${encodeURI(q)}`,
        { headers: { "User-Agent": UA } },
      );
      const j = jsonOf(r.body);
      return { status: r.status, ms: r.ms, sample: j?.value ?? r.body.slice(0, 160) };
    },
  },
  {
    name: "ibge calendário de divulgações",
    run: async () => {
      const r = await timedFetch("https://servicodados.ibge.gov.br/api/v3/calendario/?qtd=5", {
        headers: { "User-Agent": UA },
      });
      const j = jsonOf(r.body);
      return {
        status: r.status,
        ms: r.ms,
        keys: j ? Object.keys(j) : null,
        firstItem: j?.items?.[0] ?? r.body.slice(0, 160),
      };
    },
  },
  {
    name: "fmp economic calendar (plano Basic)",
    needs: ["FMP_API_KEY"],
    run: async () => {
      const from = iso(new Date());
      const to = iso(new Date(Date.now() + 7 * 86400000));
      const out: Detail = {};
      for (const [label, base] of [
        ["stable", "https://financialmodelingprep.com/stable/economic-calendar"],
        ["v3", "https://financialmodelingprep.com/api/v3/economic_calendar"],
      ] as const) {
        const r = await timedFetch(`${base}?from=${from}&to=${to}&apikey=${env("FMP_API_KEY")}`, {
          headers: { "User-Agent": UA },
        });
        const j = jsonOf(r.body);
        const list: any[] = Array.isArray(j) ? j : [];
        const byCountry: Record<string, number> = {};
        for (const e of list) byCountry[e.country] = (byCountry[e.country] ?? 0) + 1;
        out[label] = {
          status: r.status,
          ms: r.ms,
          events: list.length,
          byCountry,
          fields: list[0] ? Object.keys(list[0]) : null,
          error: Array.isArray(j) ? undefined : redact(r.body.slice(0, 200)),
        };
      }
      return out;
    },
  },
  {
    name: "fred (releases e CPIAUCSL)",
    needs: ["FRED_API_KEY"],
    run: async () => {
      const k = env("FRED_API_KEY");
      const a = await timedFetch(
        `https://api.stlouisfed.org/fred/releases/dates?api_key=${k}&file_type=json&limit=5&sort_order=desc`,
        { headers: { "User-Agent": UA } },
      );
      const b = await timedFetch(
        `https://api.stlouisfed.org/fred/series/observations?series_id=CPIAUCSL&api_key=${k}&file_type=json&sort_order=desc&limit=2`,
        { headers: { "User-Agent": UA } },
      );
      return {
        releasesStatus: a.status,
        releasesSample: jsonOf(a.body)?.release_dates?.slice(0, 2) ?? redact(a.body.slice(0, 120)),
        observationsStatus: b.status,
        observations: jsonOf(b.body)?.observations ?? redact(b.body.slice(0, 120)),
      };
    },
  },
  {
    name: "coingecko (bitcoin)",
    run: async () => {
      const headers: Record<string, string> = { "User-Agent": UA };
      if (env("COINGECKO_API_KEY")) headers["x-cg-demo-api-key"] = env("COINGECKO_API_KEY");
      const r = await timedFetch(
        "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true",
        { headers },
      );
      return {
        status: r.status,
        ms: r.ms,
        usedKey: Boolean(env("COINGECKO_API_KEY")),
        data: jsonOf(r.body) ?? r.body.slice(0, 120),
        headers: r.headers,
      };
    },
  },
];

async function main() {
  const results: Record<string, unknown> = {};
  for (const c of checks) {
    const missing = (c.needs ?? []).filter((n) => !env(n));
    if (missing.length) {
      results[c.name] = { skipped: `faltam variáveis: ${missing.join(", ")}` };
      continue;
    }
    try {
      results[c.name] = await c.run();
    } catch (e) {
      results[c.name] = { error: redact(String(e)).slice(0, 200) };
    }
  }
  const text = redact(JSON.stringify(results, null, 2));
  console.log(text);
  writeOutput("providers", results);
}

main().catch((e) => {
  console.error(redact(String(e)));
  process.exitCode = 0;
});
