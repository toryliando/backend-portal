import type { ProviderId } from "../providers/types";

export interface BudgetRule {
  period: "month" | "day" | "none";
  limit: number;
}

export const CAP_RATIO = 0.8;

// Limites de cada plano grátis (conferidos em 2026-11; revalide antes de depender).
// yahoo e finnhub: não há cota formal diária aqui, os valores são autoimpostos.
// Planos grátis reais (prints das contas, 2026-12-09). Revalide se o provedor mudar o plano.
export const BUDGET_RULES: Record<ProviderId, BudgetRule> = {
  yahoo: { period: "day", limit: 3000 }, // autoimposto: não há cota formal
  // 1.000 req em 30 dias móveis = ~33/dia. Em base diária o teto de 80% dá 26/dia (~780 por 30 dias).
  brapi: { period: "day", limit: 33 },
  hgbrasil: { period: "day", limit: 30 }, // 30 req/dia no plano grátis
  coingecko: { period: "month", limit: 10000 },
  finnhub: { period: "day", limit: 5000 }, // autoimposto
  bcb: { period: "none", limit: 0 },
  fundamentus: { period: "day", limit: 20 }, // cortesia: o job faz 2 requisições por dia
  fmp: { period: "day", limit: 250 }, // FMP grátis: 250 chamadas por dia
};

// Dia/mês calculados em America/Sao_Paulo (pode desalinhar até 3h do reset real
// de cada provedor; a folga de 20% absorve isso).
export function periodKey(rule: BudgetRule, now: Date): string {
  if (rule.period === "none") return "-";
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return rule.period === "day" ? ymd : ymd.slice(0, 7);
}

export class BudgetGuard {
  private pending = new Map<string, number>();

  constructor(
    private now: Date,
    private initial: Map<string, number> = new Map(),
    private rules: Record<ProviderId, BudgetRule> = BUDGET_RULES,
    private cap = CAP_RATIO,
  ) {}

  static periodsFor(providers: ProviderId[], now: Date, rules = BUDGET_RULES): string[] {
    const set = new Set<string>();
    for (const p of providers) {
      const k = periodKey(rules[p], now);
      if (k !== "-") set.add(k);
    }
    return [...set];
  }

  private key(p: ProviderId) {
    return `${p}|${periodKey(this.rules[p], this.now)}`;
  }

  used(p: ProviderId): number {
    const k = this.key(p);
    return (this.initial.get(k) ?? 0) + (this.pending.get(k) ?? 0);
  }

  tryConsume(p: ProviderId): boolean {
    const rule = this.rules[p];
    if (rule.period !== "none" && this.used(p) >= Math.floor(rule.limit * this.cap)) return false;
    const k = this.key(p);
    this.pending.set(k, (this.pending.get(k) ?? 0) + 1);
    return true;
  }

  increments(): { provider: ProviderId; period: string; count: number }[] {
    const out: { provider: ProviderId; period: string; count: number }[] = [];
    for (const [k, count] of this.pending) {
      const [provider, period] = k.split("|") as [ProviderId, string];
      if (period !== "-") out.push({ provider, period, count });
    }
    return out;
  }
}
