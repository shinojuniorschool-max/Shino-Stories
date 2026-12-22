import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PASS_SETTINGS,
  formatCurrencyBRL,
  formatDurationLabel,
  formatMonthlyBreakdownText,
  formatPlanFrequencyLabel,
  normalizePassSettingsRow,
  parseDurationMonthsInput,
  parsePriceInput,
  validateAsaasUrl,
} from './passSettings';

test('formatCurrencyBRL, formatDurationLabel, and formatMonthlyBreakdownText format values cleanly', () => {
  assert.equal(formatCurrencyBRL(29.9), 'R$ 29,90');
  assert.equal(formatCurrencyBRL(19.5), 'R$ 19,50');
  assert.equal(formatCurrencyBRL(1200), 'R$ 1.200,00');

  assert.equal(formatDurationLabel(1), '1 mês');
  assert.equal(formatDurationLabel(6), '6 meses');
  assert.equal(formatDurationLabel(12), '12 meses');

  assert.equal(formatPlanFrequencyLabel(6), 'Pagamento único semestral');
  assert.equal(formatPlanFrequencyLabel(12), 'Pagamento único anual');
  assert.equal(formatPlanFrequencyLabel(1), 'Pagamento único mensal');

  assert.equal(formatMonthlyBreakdownText(29.9, 6), 'Menos de R$ 4,99 por mês');
  assert.equal(formatMonthlyBreakdownText(30, 6), 'Apenas R$ 5,00 por mês');
  assert.equal(formatMonthlyBreakdownText(49.9, 12), 'Menos de R$ 4,16 por mês');
});

test('parsePriceInput and parseDurationMonthsInput validate Brazilian and standard numeric formats', () => {
  assert.equal(parsePriceInput('29,90'), 29.9);
  assert.equal(parsePriceInput('29.90'), 29.9);
  assert.equal(parsePriceInput('R$ 49,90'), 49.9);
  assert.equal(parsePriceInput('1.299,50'), 1299.5);
  assert.equal(parsePriceInput('0'), null);
  assert.equal(parsePriceInput('-10'), null);
  assert.equal(parsePriceInput('abc'), null);

  assert.equal(parseDurationMonthsInput('6'), 6);
  assert.equal(parseDurationMonthsInput('12'), 12);
  assert.equal(parseDurationMonthsInput('0'), null);
  assert.equal(parseDurationMonthsInput('6.5'), null);
  assert.equal(parseDurationMonthsInput('99'), null);
});

test('validateAsaasUrl accepts empty or valid http(s) URLs and rejects unsafe schemes', () => {
  assert.deepEqual(validateAsaasUrl(''), { valid: true, normalized: null });
  assert.deepEqual(validateAsaasUrl('   '), { valid: true, normalized: null });

  const valid = validateAsaasUrl('https://www.asaas.com/c/abc123');
  assert.equal(valid.valid, true);
  assert.equal(valid.normalized, 'https://www.asaas.com/c/abc123');

  const unsafe = validateAsaasUrl('javascript:alert(1)');
  assert.equal(unsafe.valid, false);
  assert.ok(unsafe.error);

  const invalid = validateAsaasUrl('asaas.com/sem-https');
  assert.equal(invalid.valid, false);
});

test('normalizePassSettingsRow maps Supabase rows and safely falls back to defaults', () => {
  assert.deepEqual(normalizePassSettingsRow(null), DEFAULT_PASS_SETTINGS);

  const mapped = normalizePassSettingsRow({
    id: 1,
    price: '39.90',
    duration_months: 12,
    asaas_url: 'https://www.asaas.com/c/anual',
    promo_badge: 'PROMOÇÃO DE LANÇAMENTO',
  });
  assert.equal(mapped.id, 1);
  assert.equal(mapped.price, 39.9);
  assert.equal(mapped.durationMonths, 12);
  assert.equal(mapped.asaasUrl, 'https://www.asaas.com/c/anual');
  assert.equal(mapped.promoBadge, 'PROMOÇÃO DE LANÇAMENTO');

  // Invalid URL in DB should never leak unsafe scheme
  const sanitized = normalizePassSettingsRow({
    id: 1,
    price: 19.9,
    duration_months: 3,
    asaas_url: 'javascript:evil()',
    promo_badge: '',
  });
  assert.equal(sanitized.asaasUrl, null);
  assert.equal(sanitized.promoBadge, 'PASSE SHINO STORIES • PIX 3 MESES');
});
