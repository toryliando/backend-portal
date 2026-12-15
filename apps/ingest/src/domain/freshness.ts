import type { GroupId } from "../providers/types";
import { nextOpen } from "./market-hours";

const RUN_INTERVAL_MS = 30 * 60000; // cadência das execuções em pregão
const GRACE_MS = 150 * 60000; // tolerância: ~5 rodadas perdidas (atrasos do cron do Actions)

// Até quando o snapshot é considerado fresco: a próxima atualização esperada + tolerância.
// Mercado fechado: conta a partir da próxima abertura, então fim de semana e noite não viram "atraso".
export function freshUntil(groups: GroupId[], now: Date): number {
  const from = new Date(now.getTime() + RUN_INTERVAL_MS);
  const opens = groups
    .filter((g) => g !== "rate")
    .map((g) => nextOpen(g, from))
    .filter((d): d is Date => d !== null);
  if (!opens.length) return now.getTime() + RUN_INTERVAL_MS + GRACE_MS;
  return Math.min(...opens.map((d) => d.getTime())) + GRACE_MS;
}
