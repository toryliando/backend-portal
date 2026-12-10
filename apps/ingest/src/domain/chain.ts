import type { BudgetGuard } from "./budget";
import {
  ProviderError,
  type ProviderErrorKind,
  type ProviderId,
  type ProviderQuote,
  type QuoteProvider,
  type Target,
} from "../providers/types";

export type AttemptOutcome =
  "ok" | ProviderErrorKind | "skipped_breaker" | "budget_exhausted" | "no_credentials" | "no_id";

export interface Attempt {
  provider: ProviderId;
  outcome: AttemptOutcome;
}

export type FetchOutcome =
  | { ok: true; quote: ProviderQuote; source: ProviderId; attempts: Attempt[] }
  | { ok: false; attempts: Attempt[] };

// Abre depois de N falhas seguidas "de infraestrutura" (bloqueio, auth, rede) e
// pula o provedor no resto da execução. not_found/parse não contam.
export class CircuitBreaker {
  private fails = new Map<ProviderId, number>();
  constructor(private threshold = 3) {}
  isOpen(id: ProviderId) {
    return (this.fails.get(id) ?? 0) >= this.threshold;
  }
  success(id: ProviderId) {
    this.fails.set(id, 0);
  }
  failure(id: ProviderId, kind: ProviderErrorKind) {
    if (kind === "rate_limited" || kind === "auth" || kind === "network") {
      this.fails.set(id, (this.fails.get(id) ?? 0) + 1);
    }
  }
}

export class RateGate {
  private last = new Map<ProviderId, number>();
  constructor(
    private now: () => number,
    private sleep: (ms: number) => Promise<void>,
  ) {}
  async wait(id: ProviderId, minMs: number) {
    const prev = this.last.get(id);
    if (prev !== undefined) {
      const w = prev + minMs - this.now();
      if (w > 0) await this.sleep(w);
    }
    this.last.set(id, this.now());
  }
}

export interface ChainDeps {
  providers: Partial<Record<ProviderId, QuoteProvider>>;
  budget: BudgetGuard;
  breaker: CircuitBreaker;
  gate: RateGate;
}

export async function fetchWithFallback(target: Target, d: ChainDeps): Promise<FetchOutcome> {
  const attempts: Attempt[] = [];
  for (const id of target.chain) {
    const provider = d.providers[id];
    const providerSymbol = target.ids[id];
    if (!provider) {
      attempts.push({ provider: id, outcome: "no_credentials" });
      continue;
    }
    if (!providerSymbol) {
      attempts.push({ provider: id, outcome: "no_id" });
      continue;
    }
    if (d.breaker.isOpen(id)) {
      attempts.push({ provider: id, outcome: "skipped_breaker" });
      continue;
    }
    if (!d.budget.tryConsume(id)) {
      attempts.push({ provider: id, outcome: "budget_exhausted" });
      continue;
    }
    await d.gate.wait(id, provider.minIntervalMs);
    try {
      const quote = await provider.fetchQuote(providerSymbol, target);
      d.breaker.success(id);
      attempts.push({ provider: id, outcome: "ok" });
      return { ok: true, quote, source: id, attempts };
    } catch (e) {
      const kind = e instanceof ProviderError ? e.kind : "http";
      d.breaker.failure(id, kind);
      attempts.push({ provider: id, outcome: kind });
    }
  }
  return { ok: false, attempts };
}
