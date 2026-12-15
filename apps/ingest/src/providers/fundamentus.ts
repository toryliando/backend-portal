import { assertOk } from "./http";
import { ProviderError } from "./types";

const UA = "Mozilla/5.0 (compatible; PortalInvestidorBot/0.1)";

// "Mrg. Líq." -> "mrgliq", "Dív.Líq/ Patrim." -> "divliqpatrim"
export const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const strip = (s: string) =>
  s
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

export function parseNumberBR(raw: string | undefined): number | null {
  if (raw == null) return null;
  const t = raw.replace(/%/g, "").replace(/\s/g, "");
  if (!t || t === "-" || t === "–") return null;
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

// Papel -> { cabeçalhoNormalizado: texto da célula }
export function parseFundamentusTable(html: string): Map<string, Record<string, string>> {
  const headers = [...html.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) =>
    norm(strip(m[1] ?? "")),
  );
  const rows = new Map<string, Record<string, string>>();
  for (const tr of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const cells = [...(tr[1] ?? "").matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) =>
      strip(m[1] ?? ""),
    );
    if (cells.length < 3) continue;
    const row: Record<string, string> = {};
    cells.forEach((c, i) => {
      const h = headers[i];
      if (h) row[h] = c;
    });
    const papel = cells[0];
    if (papel) rows.set(papel, row);
  }
  return rows;
}

function decode(buf: ArrayBuffer, contentType: string | null): string {
  const charset = /charset=([\w-]+)/i.exec(contentType ?? "")?.[1]?.toLowerCase();
  if (charset) {
    try {
      return new TextDecoder(charset).decode(buf);
    } catch {
      /* cai na heurística abaixo */
    }
  }
  const utf8 = new TextDecoder("utf-8").decode(buf);
  return utf8.includes("\uFFFD") ? new TextDecoder("latin1").decode(buf) : utf8;
}

export async function fetchFundamentusHtml(path: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`https://www.fundamentus.com.br/${path}`, {
      headers: { "User-Agent": UA, "Accept-Language": "pt-BR,pt;q=0.9" },
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new ProviderError("fundamentus", "network", "fundamentus falha de rede");
  }
  assertOk("fundamentus", res.status);
  return decode(await res.arrayBuffer(), res.headers.get("content-type"));
}
