import { index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Datas internas em epoch ms (integer). Séries/listas em JSON (text).

export const assets = sqliteTable("assets", {
  symbol: text("symbol").primaryKey(),
  name: text("name").notNull(),
  cls: text("cls", { enum: ["acoes", "fiis", "bdrs", "stocks"] }).notNull(),
  market: text("market").notNull(),
  sector: text("sector").notNull(),
  currency: text("currency").notNull(),
  yahooSymbol: text("yahoo_symbol").notNull(),
  underlying: text("underlying"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

export const quotes = sqliteTable("quotes", {
  symbol: text("symbol").primaryKey(),
  name: text("name").notNull(),
  price: real("price").notNull(),
  change: real("change").notNull(),
  currency: text("currency"),
  spark: text("spark"),
  source: text("source").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const history = sqliteTable(
  "history",
  {
    symbol: text("symbol").notNull(),
    range: text("range", { enum: ["1D", "5D", "1M", "6M", "1A", "5A", "MÁX"] }).notNull(),
    series: text("series").notNull(),
    source: text("source").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.symbol, t.range] })],
);

export const fundamentals = sqliteTable("fundamentals", {
  symbol: text("symbol").primaryKey(),
  dy: real("dy"),
  pl: real("pl"),
  pvp: real("pvp"),
  margin: real("margin"),
  roe: real("roe"),
  marketCap: real("market_cap"),
  volume: real("volume"),
  vacancy: real("vacancy"),
  low52: real("low52"),
  high52: real("high52"),
  indicators: text("indicators").notNull(),
  source: text("source").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const calendarEvents = sqliteTable(
  "calendar_events",
  {
    id: text("id").primaryKey(),
    date: text("date").notNull(),
    time: text("time").notNull(),
    country: text("country", { enum: ["BR", "US", "CN"] }).notNull(),
    indicator: text("indicator").notNull(),
    frequency: text("frequency").notNull(),
    impact: text("impact", { enum: ["Alto", "Médio", "Baixo"] }).notNull(),
    note: text("note").notNull(),
    actual: text("actual"),
    forecast: text("forecast"),
    previous: text("previous"),
    source: text("source").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [index("calendar_date_idx").on(t.date), index("calendar_country_idx").on(t.country)],
);

export const articles = sqliteTable(
  "articles",
  {
    slug: text("slug").primaryKey(),
    tag: text("tag").notNull(),
    category: text("category"),
    title: text("title").notNull(),
    lead: text("lead").notNull(),
    excerpt: text("excerpt").notNull(),
    minutes: integer("minutes").notNull().default(1),
    image: text("image").notNull().default(""),
    date: text("date").notNull(),
    publishedAt: integer("published_at").notNull(),
    author: text("author").notNull(),
    source: text("source").notNull(),
    externalUrl: text("external_url"),
    body: text("body").notNull(),
    views: integer("views").notNull().default(0),
  },
  (t) => [
    index("articles_category_idx").on(t.category),
    index("articles_published_idx").on(t.publishedAt),
  ],
);

// Resposta final pronta, servida pela API em 1 leitura. (A tabela que você colou por engano em schemas.ts é esta.)
export const snapshots = sqliteTable("snapshots", {
  key: text("key").primaryKey(),
  json: text("json").notNull(),
  freshUntil: integer("fresh_until").notNull().default(0),
  updatedAt: integer("updated_at").notNull(),
});

// Derivados do histórico diário (Fase 5): 52 semanas e volume médio financeiro
export const priceStats = sqliteTable("price_stats", {
  symbol: text("symbol").primaryKey(),
  low52: real("low52"),
  high52: real("high52"),
  volume: real("volume"), // milhões: média do financeiro diário nos últimos 30 pregões
  updatedAt: integer("updated_at").notNull(),
});

export const apiUsage = sqliteTable(
  "api_usage",
  {
    provider: text("provider").notNull(),
    period: text("period").notNull(),
    count: integer("count").notNull().default(0),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.period] })],
);

export const jobRuns = sqliteTable(
  "job_runs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    job: text("job").notNull(),
    startedAt: integer("started_at").notNull(),
    finishedAt: integer("finished_at"),
    status: text("status", { enum: ["running", "ok", "partial", "failed"] }).notNull(),
    details: text("details"),
  },
  (t) => [index("job_runs_job_idx").on(t.job, t.startedAt)],
);
