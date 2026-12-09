import { mkdirSync, writeFileSync } from "node:fs";

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const SECRET_ENVS = [
  "BRAPI_TOKEN",
  "HGBRASIL_KEY",
  "FMP_API_KEY",
  "FRED_API_KEY",
  "COINGECKO_API_KEY",
];

// Nunca deixa um segredo vazar para log ou artefato (repo público).
export function redact(text: string): string {
  let out = text;
  for (const name of SECRET_ENVS) {
    const v = process.env[name];
    if (v && v.length > 3) out = out.split(v).join("***");
  }
  return out;
}

export function writeOutput(name: string, data: unknown) {
  mkdirSync("spike-output", { recursive: true });
  writeFileSync(`spike-output/${name}.json`, redact(JSON.stringify(data, null, 2)));
}

export interface TimedResult {
  status: number;
  ms: number;
  headers: Record<string, string>;
  body: string;
}

const HEADER_HINT = /rate|limit|remaining|usage|quota|retry/i;

export async function timedFetch(
  url: string,
  init: RequestInit = {},
  timeoutMs = 20000,
): Promise<TimedResult> {
  const t0 = performance.now();
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  const buf = await res.arrayBuffer();
  const ms = Math.round(performance.now() - t0);
  const headers: Record<string, string> = {};
  res.headers.forEach((v, k) => {
    if (HEADER_HINT.test(k)) headers[k] = v;
  });
  const charset = /charset=([\w-]+)/i.exec(res.headers.get("content-type") ?? "")?.[1] ?? "utf-8";
  let body: string;
  try {
    body = new TextDecoder(charset).decode(buf);
  } catch {
    body = new TextDecoder("utf-8").decode(buf);
  }
  return { status: res.status, ms, headers, body };
}

export const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
};
