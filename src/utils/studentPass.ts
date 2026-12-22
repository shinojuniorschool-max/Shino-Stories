import type { StudentAccess } from '../types/story';
import { addMonths, formatDateBR } from './accessRules';

export const EXPIRING_SOON_DAYS = 15;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type StudentPassStatus = 'ativo' | 'vence_em_breve' | 'vencido';
export type StudentStatusFilter =
  | 'todos'
  | 'ativos'
  | 'vence_em_breve'
  | 'vencidos';

/**
 * Parses an expires_at string (ISO timestamp or YYYY-MM-DD) into a valid Date.
 * Date-only YYYY-MM-DD values resolve to 23:59:59.999 UTC so they remain valid
 * throughout the entire expiration calendar day in Brazil/Americas/UTC.
 */
export function parseExpiresAt(
  expiresAt: string | null | undefined
): Date | null {
  if (!expiresAt || !expiresAt.trim()) return null;
  const trimmed = expiresAt.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const d = new Date(`${trimmed}T23:59:59.999Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(trimmed);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Formats an expires_at string into DD/MM/AAAA safely without off-by-one timezone shifts
 * when the timestamp represents an end-of-day UTC date.
 */
export function formatExpiresAtBR(
  expiresAt: string | null | undefined
): string {
  if (!expiresAt || !expiresAt.trim()) return 'Sem vencimento';
  const trimmed = expiresAt.trim();
  const isoDatePrefix = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoDatePrefix) {
    return `${isoDatePrefix[3]}/${isoDatePrefix[2]}/${isoDatePrefix[1]}`;
  }
  return formatDateBR(trimmed);
}

/**
 * Converts an expires_at string into a YYYY-MM-DD value for <input type="date">.
 */
export function toDateInputValue(
  expiresAt: string | null | undefined
): string {
  if (!expiresAt || !expiresAt.trim()) return '';
  const trimmed = expiresAt.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return '';
  const yyyy = parsed.getUTCFullYear();
  const mm = String(parsed.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(parsed.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Converts a YYYY-MM-DD value from <input type="date"> into an ISO end-of-day UTC string
 * suitable for Supabase `expires_at` (timestamptz or date column).
 */
export function dateInputToExpiresAtIso(dateInput: string): string | null {
  const trimmed = dateInput.trim();
  if (!trimmed) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  return `${trimmed}T23:59:59.000Z`;
}

/**
 * Computes default YYYY-MM-DD expiration date = today + durationMonths.
 */
export function getDefaultExpiresDateInput(
  durationMonths: number,
  now: Date = new Date()
): string {
  const safeMonths =
    Number.isFinite(durationMonths) && durationMonths >= 1
      ? Math.round(durationMonths)
      : 6;
  const target = addMonths(now, safeMonths);
  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Checks if a student has a valid active pass:
 * has_pass === true AND (expires_at is null/empty OR expires_at > now).
 */
export function isStudentPassValid(
  student: { hasPass: boolean; expiresAt?: string | null } | null | undefined,
  now: Date = new Date()
): boolean {
  if (!student || !student.hasPass) return false;
  const expiresDate = parseExpiresAt(student.expiresAt);
  if (!expiresDate) return true; // empty/null expires_at = valid pass with no expiry date
  return expiresDate.getTime() > now.getTime();
}

/**
 * Checks whether a student has an explicit expires_at date that is already in the past.
 */
export function isStudentPassExpired(
  student: { hasPass: boolean; expiresAt?: string | null } | null | undefined,
  now: Date = new Date()
): boolean {
  if (!student) return false;
  const expiresDate = parseExpiresAt(student.expiresAt);
  if (!expiresDate) return false;
  return expiresDate.getTime() <= now.getTime();
}

/**
 * Returns remaining whole days until expires_at (null if no expiration date; <= 0 if expired).
 */
export function getRemainingDays(
  expiresAt: string | null | undefined,
  now: Date = new Date()
): number | null {
  const expiresDate = parseExpiresAt(expiresAt);
  if (!expiresDate) return null;
  const diffMs = expiresDate.getTime() - now.getTime();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / MS_PER_DAY);
}

/**
 * Classifies a student's pass into the 3 Admin status buckets:
 * - 'ativo' (green): has_pass = true and > 15 days remaining (or no expiration date)
 * - 'vence_em_breve' (yellow): has_pass = true and 1..15 days remaining
 * - 'vencido' (red): expired OR has_pass = false
 */
export function getStudentPassStatus(
  student: { hasPass: boolean; expiresAt?: string | null },
  now: Date = new Date()
): StudentPassStatus {
  if (!student.hasPass) return 'vencido';
  const expiresDate = parseExpiresAt(student.expiresAt);
  if (!expiresDate) return 'ativo';

  const diffMs = expiresDate.getTime() - now.getTime();
  if (diffMs <= 0) return 'vencido';
  if (diffMs <= EXPIRING_SOON_DAYS * MS_PER_DAY) return 'vence_em_breve';
  return 'ativo';
}

/**
 * Computes the new expires_at ISO string when renewing a student's pass by +durationMonths.
 * If the current pass is still active in the future, extends from the existing expiration date;
 * otherwise extends from today.
 */
export function computeRenewedExpiresAtIso(
  currentExpiresAt: string | null | undefined,
  durationMonths: number,
  now: Date = new Date()
): string {
  const safeMonths =
    Number.isFinite(durationMonths) && durationMonths >= 1
      ? Math.round(durationMonths)
      : 6;

  const existing = parseExpiresAt(currentExpiresAt);
  const baseDate =
    existing && existing.getTime() > now.getTime() ? existing : now;

  const renewed = addMonths(baseDate, safeMonths);
  const yyyy = renewed.getUTCFullYear();
  const mm = String(renewed.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(renewed.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T23:59:59.000Z`;
}

/**
 * Counts students in each Admin quick-filter bucket.
 */
export function countStudentsByStatus(
  students: readonly Pick<StudentAccess, 'hasPass' | 'expiresAt'>[],
  now: Date = new Date()
): Record<StudentStatusFilter, number> {
  const counts: Record<StudentStatusFilter, number> = {
    todos: students.length,
    ativos: 0,
    vence_em_breve: 0,
    vencidos: 0,
  };

  for (const student of students) {
    const status = getStudentPassStatus(student, now);
    if (status === 'ativo') counts.ativos += 1;
    else if (status === 'vence_em_breve') counts.vence_em_breve += 1;
    else counts.vencidos += 1;
  }

  return counts;
}

/**
 * Filters students by Admin quick-filter pill.
 */
export function filterStudentsByStatus<
  T extends Pick<StudentAccess, 'hasPass' | 'expiresAt'>
>(
  students: readonly T[],
  filter: StudentStatusFilter,
  now: Date = new Date()
): T[] {
  if (filter === 'todos') return [...students];
  return students.filter((student) => {
    const status = getStudentPassStatus(student, now);
    if (filter === 'ativos') return status === 'ativo';
    if (filter === 'vence_em_breve') return status === 'vence_em_breve';
    return status === 'vencido';
  });
}
