import { mkdirSync, writeFileSync } from "node:fs";

const UA = "Mozilla/5.0 (compatible; PortalInvestidorBot/0.1)";
const FRED_KEY = process.env.FRED_API_KEY ?? "";
const out: Record<string, unknown> = {};

async function get(
  url: string,
  ua: string = UA,
): Promise<{ status: number | string; text: string }> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": ua },
      signal: AbortSignal.timeout(30000),
      redirect: "follow",
    });
    return { status: res.status, text: await res.text() };
  } catch (e) {
    return { status: e instanceof Error ? e.name : "erro_rede", text: "" };
  }
}

const parse = (t: string): unknown => {
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
};
const strip = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// 1. Focus: descobrir os nomes das entidades
const odata = "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata";
const focusEntities = [
  "ExpectativaMercadoMensais",
  "ExpectativasMercadoMensais",
  "ExpectativasMercadoTrimestrais",
  "ExpectativasMercadoInflacao12Meses",
  "ExpectativasMercadoAnuais",
];
const focus: Record<string, unknown> = {};
for (const e of focusEntities) {
  const r = await get(
    `${odata}/${e}?$top=3&$orderby=Data%20desc&$format=json&$filter=Indicador%20eq%20'IPCA'`,
  );
  const j = parse(r.text) as { value?: unknown[] } | null;
  focus[e] = {
    status: r.status,
    registros: j?.value?.length ?? 0,
    primeiro: j?.value?.[0] ?? r.text.slice(0, 160),
  };
}
out.focus = focus;

// 2. IBGE: produtos e datas futuras
interface IbgeItem {
  titulo?: string;
  data_divulgacao?: string;
  tipo?: string;
  nome_produto?: string;
  produto_id?: number;
}
const ib = await get("https://servicodados.ibge.gov.br/api/v3/calendario/");
const items = (parse(ib.text) as { items?: IbgeItem[] } | null)?.items ?? [];
const toIso = (s?: string) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/.exec(s ?? "");
  return m ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}` : "";
};
const nowIso = new Date().toISOString().slice(0, 16);
const future = items.filter((i) => toIso(i.data_divulgacao) >= nowIso);
const byProduct = new Map<string, number>();
for (const i of future) {
  const k = i.nome_produto ?? i.titulo ?? "?";
  byProduct.set(k, (byProduct.get(k) ?? 0) + 1);
}
out.ibge = {
  status: ib.status,
  total: items.length,
  futuros: future.length,
  tipos: [...new Set(items.map((i) => i.tipo))],
  produtosRelevantes: [...byProduct]
    .filter(([k]) => /ipca|pib|desocupa|pnad|varejo|industrial|inpc|servi/i.test(k))
    .map(([produto, n]) => ({ produto, n })),
  amostras: future
    .filter((i) => /ipca|pib|desocupa|varejo|industrial/i.test(i.nome_produto ?? ""))
    .sort((a, b) => toIso(a.data_divulgacao).localeCompare(toIso(b.data_divulgacao)))
    .slice(0, 15),
};

// 3. FRED: unidades que devolvem variação
if (!FRED_KEY) {
  out.fred = "sem FRED_API_KEY";
} else {
  const tests: [string, string][] = [
    ["CPIAUCSL", "pch"],
    ["CPIAUCSL", "pc1"],
    ["PAYEMS", "chg"],
    ["UNRATE", "lin"],
    ["GDPC1", "pca"],
    ["ICSA", "lin"],
  ];
  const fred: Record<string, unknown> = {};
  for (const [id, units] of tests) {
    const r = await get(
      `https://api.stlouisfed.org/fred/series/observations?series_id=${id}&units=${units}&sort_order=desc&limit=3&api_key=${encodeURIComponent(FRED_KEY)}&file_type=json`,
    );
    const j = parse(r.text) as { observations?: { date: string; value: string }[] } | null;
    fred[`${id}:${units}`] = {
      status: r.status,
      obs: (j?.observations ?? []).map((o) => ({ date: o.date, value: o.value })),
    };
  }
  out.fred = fred;
}

// 4. FOMC: reuniões de 2027
const fomc = await get("https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm");
const ft = strip(fomc.text);
const at = ft.indexOf("2027 FOMC Meetings");
const from = at >= 0 ? at : Math.max(ft.indexOf("2027"), 0);
out.fomc = { status: fomc.status, achouTitulo2027: at >= 0, trecho: ft.slice(from, from + 700) };

// 5. Copom e NBS: procurar as datas ou o endpoint por trás da casca de JavaScript
const cp = await get("https://www.bcb.gov.br/controleinflacao/calendarioreunioescopom");
out.copom = {
  status: cp.status,
  texto: strip(cp.text).slice(0, 600),
  endpoints: [...new Set(cp.text.match(/[\w./:-]*api\/servico[\w./?=&%-]*/g) ?? [])].slice(0, 10),
};
const nbs = await get("https://www.stats.gov.cn/english/PressRelease/ReleaseCalendar/");
out.nbs = { status: nbs.status, texto: strip(nbs.text).slice(0, 3000) };

// 6. BLS (.ics) e BEA: pedem User-Agent com contato
const UA_ID = "PortalInvestidorBot/0.1 (+contato@portaldosinvestimentos.com.br)";
const bls = await get("https://www.bls.gov/schedule/news_release/bls.ics", UA_ID);
out.blsIcs = {
  status: bls.status,
  bytes: bls.text.length,
  inicio: bls.text.slice(0, 1200),
  eventosRelevantes: bls.text
    .split("BEGIN:VEVENT")
    .filter((b) => /consumer price|employment situation/i.test(b))
    .slice(0, 6),
};
for (const [id, url] of [
  ["beaNextYear", "https://www.bea.gov/news/schedule/next-year"],
  ["beaFull", "https://www.bea.gov/news/schedule/full"],
] as const) {
  const r = await get(url, UA_ID);
  out[id] = { status: r.status, texto: strip(r.text).slice(0, 2500) };
}

mkdirSync("spike-output", { recursive: true });
writeFileSync(
  "spike-output/calendar-detail.json",
  JSON.stringify({ ranAt: new Date().toISOString(), ...out }, null, 2),
);
console.log("ok: spike-output/calendar-detail.json");
