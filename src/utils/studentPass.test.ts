import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRenewedExpiresAtIso,
  countStudentsByStatus,
  dateInputToExpiresAtIso,
  filterStudentsByStatus,
  formatExpiresAtBR,
  getDefaultExpiresDateInput,
  getRemainingDays,
  getStudentPassStatus,
  isStudentPassExpired,
  isStudentPassValid,
  toDateInputValue,
} from './studentPass';

test('isStudentPassValid enforces has_pass = true and future or null expires_at', () => {
  const now = new Date('2026-06-15T12:00:00.000Z');

  assert.equal(isStudentPassValid({ hasPass: true, expiresAt: null }, now), true);
  assert.equal(
    isStudentPassValid({ hasPass: true, expiresAt: '2026-12-15T23:59:59.000Z' }, now),
    true
  );
  assert.equal(
    isStudentPassValid({ hasPass: true, expiresAt: '2026-06-14T23:59:59.000Z' }, now),
    false
  );
  assert.equal(
    isStudentPassValid({ hasPass: false, expiresAt: '2026-12-15T23:59:59.000Z' }, now),
    false
  );
  assert.equal(
    isStudentPassExpired({ hasPass: true, expiresAt: '2026-06-14T23:59:59.000Z' }, now),
    true
  );
  assert.equal(isStudentPassExpired({ hasPass: true, expiresAt: null }, now), false);
});

test('getStudentPassStatus classifies active (>15d), expiring soon (<=15d), and expired accurately', () => {
  const now = new Date('2026-06-15T12:00:00.000Z');

  // 30 days left -> ativo (green)
  assert.equal(
    getStudentPassStatus({ hasPass: true, expiresAt: '2026-07-15T23:59:59.000Z' }, now),
    'ativo'
  );
  // No expiry date -> ativo (green)
  assert.equal(
    getStudentPassStatus({ hasPass: true, expiresAt: null }, now),
    'ativo'
  );
  // 10 days left -> vence_em_breve (yellow)
  assert.equal(
    getStudentPassStatus({ hasPass: true, expiresAt: '2026-06-25T23:59:59.000Z' }, now),
    'vence_em_breve'
  );
  assert.equal(getRemainingDays('2026-06-25T23:59:59.000Z', now), 11);
  // Past date -> vencido (red)
  assert.equal(
    getStudentPassStatus({ hasPass: true, expiresAt: '2026-06-01T23:59:59.000Z' }, now),
    'vencido'
  );
  // has_pass = false -> vencido (red)
  assert.equal(
    getStudentPassStatus({ hasPass: false, expiresAt: '2026-12-01T23:59:59.000Z' }, now),
    'vencido'
  );
});

test('computeRenewedExpiresAtIso extends from existing future expiry or from today when expired', () => {
  const now = new Date('2026-06-15T12:00:00.000Z');

  // Expired -> extends from today (+6 months -> 2026-12-15)
  const fromExpired = computeRenewedExpiresAtIso('2026-05-01T23:59:59.000Z', 6, now);
  assert.equal(formatExpiresAtBR(fromExpired), '15/12/2026');

  // Still active (expires in 10 days: 2026-06-25) -> extends from 2026-06-25 (+6 months -> 2026-12-25)
  const fromFuture = computeRenewedExpiresAtIso('2026-06-25T23:59:59.000Z', 6, now);
  assert.equal(formatExpiresAtBR(fromFuture), '25/12/2026');

  // Null expiry -> extends from today (+12 months -> 2027-06-15)
  const fromNull = computeRenewedExpiresAtIso(null, 12, now);
  assert.equal(formatExpiresAtBR(fromNull), '15/06/2027');
});

test('countStudentsByStatus and filterStudentsByStatus group and count all 4 tabs accurately', () => {
  const now = new Date('2026-06-15T12:00:00.000Z');
  const list = [
    { id: '1', hasPass: true, expiresAt: '2026-12-01T23:59:59.000Z' }, // ativo
    { id: '2', hasPass: true, expiresAt: null }, // ativo
    { id: '3', hasPass: true, expiresAt: '2026-06-20T23:59:59.000Z' }, // vence_em_breve
    { id: '4', hasPass: true, expiresAt: '2026-05-01T23:59:59.000Z' }, // vencido
    { id: '5', hasPass: false, expiresAt: '2026-12-01T23:59:59.000Z' }, // vencido
  ];

  const counts = countStudentsByStatus(list, now);
  assert.deepEqual(counts, {
    todos: 5,
    ativos: 2,
    vence_em_breve: 1,
    vencidos: 2,
  });

  assert.equal(filterStudentsByStatus(list, 'todos', now).length, 5);
  assert.deepEqual(
    filterStudentsByStatus(list, 'ativos', now).map((s) => s.id),
    ['1', '2']
  );
  assert.deepEqual(
    filterStudentsByStatus(list, 'vence_em_breve', now).map((s) => s.id),
    ['3']
  );
  assert.deepEqual(
    filterStudentsByStatus(list, 'vencidos', now).map((s) => s.id),
    ['4', '5']
  );
});

test('date input helpers format and parse YYYY-MM-DD cleanly', () => {
  const now = new Date(2026, 5, 15); // local June 15, 2026
  assert.equal(getDefaultExpiresDateInput(6, now), '2026-12-15');
  assert.equal(toDateInputValue('2026-12-15T23:59:59.000Z'), '2026-12-15');
  assert.equal(dateInputToExpiresAtIso('2026-12-15'), '2026-12-15T23:59:59.000Z');
  assert.equal(formatExpiresAtBR('2026-12-15T23:59:59.000Z'), '15/12/2026');
  assert.equal(formatExpiresAtBR(null), 'Sem vencimento');
});
