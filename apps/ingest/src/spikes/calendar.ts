import { mkdirSync, writeFileSync } from "node:fs";

const UA = "Mozilla/5.0 (compatible; PortalInvestidorBot/0.1)";
const TIMEOUT_MS = 20000;

type KeyName = "FRED_API_KEY" | "FMP_API_KEY";

interface Check {
  id: string;
  group: "BR" | "US" | "CN" | "EU";
  note: string;
  url: string; // "{KEY}" é trocado pela chave na hora; a chave nunca é gravada no relatório
  key?: KeyName;
  page?: boolean; // página HTML: só mede a resposta, sem tentar ler JSON
}

interface Result {
  id: string;
  group: string;
  note: string;
  url: string;
  status: number | string;
  ms: number;
  bytes: number;
  shape: string;
  sample: string;
}

const today = new Date().toISOString().slice(0, 10);
const fred = (path: string) =>
  `https://api.stlouisfed.org/fred/${path}${path.includes("?") ? "&" : "?"}api_key={KEY}&file_type=json`;
const sgs = (code: number) =>
  `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${code}/dados/ultimos/3?formato=json`;
const olinda = (entity: string, filter: string) =>
  `https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/${entity}?$top=5&$orderby=Data%20desc&$format=json${filter ? `&$filter=${filter}` : ""}`;
const fredRelease = (id: number) =>
  fred(
    `release/dates?release_id=${id}&include_release_dates_with_no_data=true&sort_order=desc&limit=6&realtime_start=${today}&realtime_end=9999-12-31`,
  );

const CHECKS: Check[] = [
  // Brasil: valores realizados e anteriores (BCB SGS)
  { id: "bcb-sgs-433", group: "BR", note: "IPCA variação mensal (%)", url: sgs(433) },
  { id: "bcb-sgs-13522", group: "BR", note: "IPCA acumulado 12 meses (%)", url: sgs(13522) },
  { id: "bcb-sgs-432", group: "BR", note: "Selic meta (% a.a.)", url: sgs(432) },
  { id: "bcb-sgs-24364", group: "BR", note: "IBC-Br (índice)", url: sgs(24364) },
  { id: "bcb-sgs-24369", group: "BR", note: "Desocupação PNAD (%)", url: sgs(24369) },
  // Brasil: previsão (Focus)
  {
    id: "focus-ipca-mensal",
    group: "BR",
    note: "Focus: IPCA mensal",
    url: olinda("ExpectativasMercadoMensais", "Indicador%20eq%20'IPCA'"),
  },
  {
    id: "focus-pib-anual",
    group: "BR",
    note: "Focus: PIB anual",
    url: olinda("ExpectativasMercadoAnuais", "Indicador%20eq%20'PIB%20Total'"),
  },
  {
    id: "focus-selic",
    group: "BR",
    note: "Focus: Selic por reunião do Copom",
    url: olinda("ExpectativasMercadoSelic", ""),
  },
  // Brasil: datas de divulgação
  {
    id: "ibge-calendario",
    group: "BR",
    note: "IBGE: calendário de divulgações",
    url: "https://servicodados.ibge.gov.br/api/v3/calendario/",
  },
  {
    id: "ibge-ipca",
    group: "BR",
    note: "IBGE: IPCA mensal (agregado 1737)",
    url: "https://servicodados.ibge.gov.br/api/v3/agregados/1737/periodos/-3/variaveis/63?localidades=N1[all]",
  },
  {
    id: "page-copom",
    group: "BR",
    note: "Página do calendário do Copom",
    url: "https://www.bcb.gov.br/controleinflacao/calendarioreunioescopom",
    page: true,
  },
  // EUA
  {
    id: "fred-cpi",
    group: "US",
    note: "CPI (CPIAUCSL), últimas observações",
    url: fred("series/observations?series_id=CPIAUCSL&sort_order=desc&limit=3"),
    key: "FRED_API_KEY",
  },
  {
    id: "fred-unrate",
    group: "US",
    note: "Desemprego (UNRATE)",
    url: fred("series/observations?series_id=UNRATE&sort_order=desc&limit=3"),
    key: "FRED_API_KEY",
  },
  {
    id: "fred-payems",
    group: "US",
    note: "Payroll (PAYEMS)",
    url: fred("series/observations?series_id=PAYEMS&sort_order=desc&limit=3"),
    key: "FRED_API_KEY",
  },
  {
    id: "fred-gdp",
    group: "US",
    note: "PIB real (GDPC1)",
    url: fred("series/observations?series_id=GDPC1&sort_order=desc&limit=3"),
    key: "FRED_API_KEY",
  },
  {
    id: "fred-fedfunds",
    group: "US",
    note: "Fed Funds, limite superior (DFEDTARU)",
    url: fred("series/observations?series_id=DFEDTARU&sort_order=desc&limit=3"),
    key: "FRED_API_KEY",
  },
  {
    id: "fred-dates-cpi",
    group: "US",
    note: "Datas futuras da divulgação do CPI (release 10)",
    url: fredRelease(10),
    key: "FRED_API_KEY",
  },
  {
    id: "fred-dates-nfp",
    group: "US",
    note: "Datas futuras do Payroll (release 50)",
    url: fredRelease(50),
    key: "FRED_API_KEY",
  },
  {
    id: "fred-dates-gdp",
    group: "US",
    note: "Datas futuras do PIB (release 53)",
    url: fredRelease(53),
    key: "FRED_API_KEY",
  },
  {
    id: "page-fomc",
    group: "US",
    note: "Página do calendário do FOMC",
    url: "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm",
    page: true,
  },
  {
    id: "fmp-calendar",
    group: "US",
    note: "FMP: calendário econômico (esperado bloqueado no plano grátis)",
    url: `https://financialmodelingprep.com/stable/economic-calendar?from=${today}&to=${today}&apikey={KEY}`,
    key: "FMP_API_KEY",
  },
  // China
  {
    id: "wb-cn-gdp",
    group: "CN",
    note: "Banco Mundial: PIB da China (% anual)",
    url: "https://api.worldbank.org/v2/country/CN/indicator/NY.GDP.MKTP.KD.ZG?format=json&per_page=3",
  },
  {
    id: "fred-cn-cpi",
    group: "CN",
    note: "FRED: CPI da China (checar se está atualizado)",
    url: fred("series/observations?series_id=CHNCPIALLMINMEI&sort_order=desc&limit=3"),
    key: "FRED_API_KEY",
  },
  {
    id: "page-nbs",
    group: "CN",
    note: "Escritório de Estatísticas da China: calendário",
    url: "https://www.stats.gov.cn/english/PressRelease/ReleaseCalendar/",
    page: true,
  },
  {
    id: "page-pboc",
    group: "CN",
    note: "PBoC: página em inglês",
    url: "http://www.pbc.gov.cn/en/3688006/index.html",
    page: true,
  },
  // Zona do Euro (preparação)
  {
    id: "ecb-mrr",
    group: "EU",
    note: "BCE: taxa de refinanciamento (últimas 2)",
    url: "https://data-api.ecb.europa.eu/service/data/FM/B.U2.EUR.4F.KR.MRR_FR.LEV?lastNObservations=2&format=jsondata",
  },
];

const secrets: Record<KeyName, string> = {
  FRED_API_KEY: process.env.FRED_API_KEY ?? "",
  FMP_API_KEY: process.env.FMP_API_KEY ?? "",
};

const redact = (s: string) =>
  Object.values(secrets)
    .filter(Boolean)
    .reduce((a, k) => a.split(k).join("***"), s);

function shape(j: unknown): string {
  if (Array.isArray(j)) {
    const f = j[0];
    return (
      `array(${j.length})` +
      (f && typeof f === "object"
        ? ` chaves=${Object.keys(f as object)
            .slice(0, 10)
            .join(",")}`
        : "")
    );
  }
  if (j && typeof j === "object")
    return `objeto chaves=${Object.keys(j as object)
      .slice(0, 12)
      .join(",")}`;
  return typeof j;
}

async function run(c: Check): Promise<Result> {
  const started = Date.now();
  const base = { id: c.id, group: c.group, note: c.note, url: c.url };
  const key = c.key ? secrets[c.key] : "";
  if (c.key && !key)
    return { ...base, status: "sem_chave", ms: 0, bytes: 0, shape: "", sample: "" };
  const url = c.key ? c.url.replace("{KEY}", encodeURIComponent(key)) : c.url;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: c.page ? "text/html,*/*" : "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: "follow",
    });
    const text = await res.text();
    let sh = "";
    if (!c.page) {
      try {
        sh = shape(JSON.parse(text));
      } catch {
        sh = "não é JSON";
      }
    }
    return {
      ...base,
      status: res.status,
      ms: Date.now() - started,
      bytes: text.length,
      shape: sh,
      sample: c.page ? "" : redact(text.slice(0, 400)),
    };
  } catch (e) {
    return {
      ...base,
      status: "erro_rede",
      ms: Date.now() - started,
      bytes: 0,
      shape: e instanceof Error ? e.name : "erro",
      sample: "",
    };
  }
}

const results: Result[] = [];
for (const c of CHECKS) {
  results.push(await run(c));
  await new Promise((r) => setTimeout(r, 400));
}

mkdirSync("spike-output", { recursive: true });
const report = {
  ranAt: new Date().toISOString(),
  runner: process.env.GITHUB_ACTIONS ? "github-actions" : "local",
  fredKeyLength: secrets.FRED_API_KEY.length, // o FRED exige 32 caracteres
  fmpKeyPresent: secrets.FMP_API_KEY.length > 0,
  results,
};
writeFileSync("spike-output/calendar.json", JSON.stringify(report, null, 2));

console.table(
  results.map((r) => ({ id: r.id, status: r.status, ms: r.ms, shape: r.shape.slice(0, 70) })),
);
console.log(
  `FRED key length: ${report.fredKeyLength} (esperado 32) | FMP presente: ${report.fmpKeyPresent}`,
);
