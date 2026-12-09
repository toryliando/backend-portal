const SECRET_ENVS = [
  "BRAPI_TOKEN",
  "HGBRASIL_KEY",
  "FMP_API_KEY",
  "FRED_API_KEY",
  "COINGECKO_API_KEY",
  "FINNHUB_API_KEY",
  "CLOUDFLARE_API_TOKEN",
];

// Repo público: nenhum segredo pode ir para log, erro ou artefato.
export function redact(
  text: string,
  env: Record<string, string | undefined> = process.env,
): string {
  let out = text;
  for (const name of SECRET_ENVS) {
    const v = env[name];
    if (v && v.length > 3) out = out.split(v).join("***");
  }
  return out;
}
