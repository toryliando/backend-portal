import { Hono } from "hono";
import { cors } from "hono/cors";
import { HEADER_STALE, HEADER_UPDATED_AT } from "@portal/contracts";
import { quotes } from "./routes/quotes";
import type { Bindings } from "./types";

export type { Bindings };

const DEFAULT_ORIGINS = "http://localhost:3000,http://localhost:5173";

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Regra com "*" casa subdomínios (ex.: https://*.lovable.app), nunca o domínio raiz nem domínios parecidos.
export function originAllowed(origin: string, rules: string[]): boolean {
  return rules.some((rule) => {
    if (!rule.includes("*")) return rule === origin;
    const pattern = rule.split("*").map(escapeRe).join("[a-z0-9-]+(?:\\.[a-z0-9-]+)*");
    return new RegExp(`^${pattern}$`).test(origin);
  });
}

export const app = new Hono<{ Bindings: Bindings }>();

app.use(
  "/api/*",
  cors({
    origin: (origin, c) => {
      const raw: string = c.env?.ALLOWED_ORIGINS ?? DEFAULT_ORIGINS;
      const rules = raw.split(",").map((s) => s.trim());
      return originAllowed(origin, rules) ? origin : null;
    },
    allowMethods: ["GET", "POST", "OPTIONS"],
    exposeHeaders: [HEADER_UPDATED_AT, HEADER_STALE],
    maxAge: 86400,
  }),
);

app.get("/health", (c) =>
  c.json({
    status: "ok",
    service: "portal-investidor-api",
    env: c.env?.APP_ENV ?? "dev",
    time: new Date().toISOString(),
  }),
);

app.route("/api/quotes", quotes);

app.notFound((c) => c.json({ error: "not_found" }, 404));

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: "internal_error" }, 500);
});

export default app;
