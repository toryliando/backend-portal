import type { EconomicEvent } from "@portal/contracts";
import { makeEvent } from "./events";

// LPR: dia 20 de cada mês; fim de semana adia para a segunda. Feriados chineses não são conhecidos aqui.
export function lprDate(year: number, month: number): string {
  const d = new Date(Date.UTC(year, month - 1, 20));
  const dow = d.getUTCDay();
  if (dow === 6) d.setUTCDate(22);
  if (dow === 0) d.setUTCDate(21);
  return d.toISOString().slice(0, 10);
}

// fromMonth no formato "YYYY-MM"
export function generateLprEvents(fromMonth: string, count: number): EconomicEvent[] {
  const [y, m] = fromMonth.split("-").map(Number);
  const out: EconomicEvent[] = [];
  for (let k = 0; k < count; k++) {
    const idx = y! * 12 + (m! - 1) + k;
    const year = Math.floor(idx / 12);
    const month = (idx % 12) + 1;
    out.push(
      makeEvent({
        country: "CN",
        indicator: "Juros PBoC (LPR de 1 e 5 anos)",
        indicatorCode: "lpr",
        localDate: lprDate(year, month),
        localTime: "09:00",
        tz: "Asia/Shanghai",
        frequency: "Mensal",
        impact: "Alto",
        note: "Data estimada pela regra do dia 20 (adiada para dia útil); confirmar feriados no calendário oficial.",
        unit: "%",
        source: "Regra",
        refUrl: "http://www.pbc.gov.cn/en/3688006/index.html",
      }),
    );
  }
  return out;
}
