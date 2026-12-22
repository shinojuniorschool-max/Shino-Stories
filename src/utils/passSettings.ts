import type { PassSettings } from '../types/story';

export const DEFAULT_PASS_SETTINGS: PassSettings = {
  id: 1,
  price: 29.9,
  durationMonths: 6,
  asaasUrl: null,
  promoBadge: 'PASSE SHINO STORIES • PIX 6 MESES',
};

export interface SupabaseSettingsRow {
  id?: number | string | null;
  price?: number | string | null;
  duration_months?: number | string | null;
  asaas_url?: string | null;
  promo_badge?: string | null;
}

/**
 * Formats a numeric BRL amount reliably as "R$ 29,90" across all browsers/WebViews
 * (avoids Intl.NumberFormat non-breaking space inconsistencies on older iOS/Android).
 */
export function formatCurrencyBRL(value: number): string {
  const safe = Number.isFinite(value) && value >= 0 ? value : DEFAULT_PASS_SETTINGS.price;
  const fixed = safe.toFixed(2);
  const [intPart, decPart] = fixed.split('.');
  const withThousands = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `R$ ${withThousands},${decPart}`;
}

/**
 * Formats duration in Portuguese ("1 mês" or "N meses").
 */
export function formatDurationLabel(months: number): string {
  const safe = Number.isFinite(months) && months >= 1 ? Math.round(months) : DEFAULT_PASS_SETTINGS.durationMonths;
  return safe === 1 ? '1 mês' : `${safe} meses`;
}

/**
 * Returns a natural Portuguese payment frequency label based on durationMonths.
 */
export function formatPlanFrequencyLabel(months: number): string {
  const safe = Number.isFinite(months) && months >= 1 ? Math.round(months) : DEFAULT_PASS_SETTINGS.durationMonths;
  if (safe === 1) return 'Pagamento único mensal';
  if (safe === 3) return 'Pagamento único trimestral';
  if (safe === 6) return 'Pagamento único semestral';
  if (safe === 12) return 'Pagamento único anual';
  return `Pagamento único (${safe} meses)`;
}

/**
 * Computes the monthly equivalent breakdown text:
 * e.g. R$ 29,90 / 6 -> "Menos de R$ 4,99 por mês" (or exact "Apenas R$ 5,00 por mês").
 */
export function formatMonthlyBreakdownText(
  price: number,
  durationMonths: number
): string {
  const safePrice =
    Number.isFinite(price) && price > 0 ? price : DEFAULT_PASS_SETTINGS.price;
  const safeMonths =
    Number.isFinite(durationMonths) && durationMonths >= 1
      ? Math.round(durationMonths)
      : DEFAULT_PASS_SETTINGS.durationMonths;

  const rawMonthly = safePrice / safeMonths;
  const roundedCents = Math.round(rawMonthly * 100);
  const isExactCent = Math.abs(rawMonthly * 100 - roundedCents) < 1e-6;

  if (isExactCent) {
    return `Apenas ${formatCurrencyBRL(roundedCents / 100)} por mês`;
  }

  const ceilingMonthly = Math.ceil(rawMonthly * 100) / 100;
  return `Menos de ${formatCurrencyBRL(ceilingMonthly)} por mês`;
}

/**
 * Parses a price input string accepting Brazilian comma ("29,90"), dot ("29.90"),
 * or currency prefix ("R$ 29,90"). Returns null if invalid.
 */
export function parsePriceInput(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/^r\$\s*/i, '')
    .replace(/\s+/g, '');

  if (!cleaned) return null;

  // Handle Brazilian thousands + decimal format like "1.299,90" vs simple "29,90" or "29.90"
  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (cleaned.includes(',')) {
    normalized = cleaned.replace(',', '.');
  }

  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return null;
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 99999.99) {
    return null;
  }

  return Math.round(parsed * 100) / 100;
}

/**
 * Parses duration in months (integer between 1 and 60). Returns null if invalid.
 */
export function parseDurationMonthsInput(raw: string): number | null {
  const cleaned = raw.trim();
  if (!/^\d+$/.test(cleaned)) return null;
  const parsed = Number(cleaned);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 60) {
    return null;
  }
  return parsed;
}

/**
 * Validates optional Asaas payment URL (empty is allowed; non-empty must be valid http/https URL).
 */
export function validateAsaasUrl(raw: string | null | undefined): {
  valid: boolean;
  normalized: string | null;
  error?: string;
} {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return { valid: true, normalized: null };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        valid: false,
        normalized: null,
        error: 'O link do Asaas deve começar com https:// ou http://.',
      };
    }
    return { valid: true, normalized: parsed.toString() };
  } catch {
    return {
      valid: false,
      normalized: null,
      error:
        'Link do Asaas inválido. Exemplo: https://www.asaas.com/c/seu-codigo',
    };
  }
}

/**
 * Safely maps a Supabase "settings" row to PassSettings with clean fallbacks.
 */
export function normalizePassSettingsRow(
  row: SupabaseSettingsRow | null | undefined
): PassSettings {
  if (!row) {
    return { ...DEFAULT_PASS_SETTINGS };
  }

  const rawPrice =
    typeof row.price === 'number'
      ? row.price
      : typeof row.price === 'string'
      ? Number(row.price)
      : NaN;
  const price =
    Number.isFinite(rawPrice) && rawPrice > 0
      ? Math.round(rawPrice * 100) / 100
      : DEFAULT_PASS_SETTINGS.price;

  const rawDuration =
    typeof row.duration_months === 'number'
      ? row.duration_months
      : typeof row.duration_months === 'string'
      ? Number(row.duration_months)
      : NaN;
  const durationMonths =
    Number.isFinite(rawDuration) && rawDuration >= 1
      ? Math.round(rawDuration)
      : DEFAULT_PASS_SETTINGS.durationMonths;

  const urlCheck = validateAsaasUrl(row.asaas_url);
  const asaasUrl = urlCheck.valid ? urlCheck.normalized : null;

  const promoBadge =
    typeof row.promo_badge === 'string' && row.promo_badge.trim().length > 0
      ? row.promo_badge.trim()
      : `PASSE SHINO STORIES • PIX ${formatDurationLabel(durationMonths).toUpperCase()}`;

  return {
    id: 1,
    price,
    durationMonths,
    asaasUrl,
    promoBadge,
  };
}
