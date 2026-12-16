export function normalizeDecimalInput(raw: string): string {
  return raw.trim().replace(/,/g, '.');
}

export function parseSafeFloat(raw: string): number {
  const normalized = normalizeDecimalInput(raw);
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}
