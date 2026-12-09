import { redact } from "../lib/redact";
import { ProviderError, type ProviderErrorKind, type ProviderId } from "./types";

export async function httpGet(
  provider: ProviderId,
  url: string,
  init: RequestInit = {},
  timeoutMs = 15000,
): Promise<{ status: number; text: string }> {
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    return { status: res.status, text: await res.text() };
  } catch (e) {
    // Nunca inclui a URL na mensagem (pode conter token).
    throw new ProviderError(
      provider,
      "network",
      redact(`${provider} falha de rede: ${e instanceof Error ? e.name : "erro"}`),
    );
  }
}

export function classifyStatus(
  status: number,
  blocked: number[] = [429, 402],
): ProviderErrorKind | null {
  if (status >= 200 && status < 300) return null;
  if (blocked.includes(status)) return "rate_limited";
  if (status === 401 || status === 403) return "auth";
  if (status === 404) return "not_found";
  return "http";
}

export function assertOk(provider: ProviderId, status: number, blocked?: number[]) {
  const kind = classifyStatus(status, blocked);
  if (kind) throw new ProviderError(provider, kind, `${provider} HTTP ${status}`, status);
}

export function parseJson<T = any>(provider: ProviderId, text: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ProviderError(provider, "parse", `${provider} resposta não é JSON`);
  }
}

export const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
