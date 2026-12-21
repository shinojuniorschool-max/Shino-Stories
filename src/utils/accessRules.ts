import type {
  CategoryFilter,
  PassState,
  Story,
  StudentAccess,
} from '../types/story';

export const DEFAULT_ADMIN_PIN = '1234';
export const PASS_PRICE_BRL = 29.9;
export const PASS_DURATION_MONTHS = 6;

export const STORY_CATEGORIES: readonly [
  'Gibis da Luísa',
  'Inglês',
  'Bíblicas',
  'Matemática',
] = ['Gibis da Luísa', 'Inglês', 'Bíblicas', 'Matemática'] as const;

export const CATEGORY_FILTERS: readonly CategoryFilter[] = [
  'Todas',
  ...STORY_CATEGORIES,
];

/**
 * Adds N calendar months cleanly to a Date without overflowing day-of-month.
 */
export function addMonths(baseDate: Date, months: number): Date {
  const result = new Date(baseDate.getTime());
  const originalDay = result.getDate();
  result.setMonth(result.getMonth() + months);
  if (result.getDate() < originalDay) {
    result.setDate(0);
  }
  return result;
}

/**
 * Formats an ISO date string or YYYY-MM-DD date string to pt-BR dd/MM/yyyy.
 */
export function formatDateBR(dateInput: string | null | undefined): string {
  if (!dateInput) return '—';
  // Handle YYYY-MM-DD safely in local timezone
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    const [year, month, day] = dateInput.split('-');
    return `${day}/${month}/${year}`;
  }
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '—';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Returns YYYY-MM-DD formatted date N months from today (for default student acesso_ate).
 */
export function getDefaultAccessUntilDate(
  now: Date = new Date(),
  months: number = PASS_DURATION_MONTHS
): string {
  const target = addMonths(now, months);
  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Checks whether the current user Pass is active and not expired.
 */
export function isPassCurrentlyActive(
  pass: PassState,
  now: Date = new Date()
): boolean {
  if (!pass.active || !pass.expiresAt) return false;
  const expires = new Date(pass.expiresAt);
  if (Number.isNaN(expires.getTime())) return false;
  return expires.getTime() > now.getTime();
}

/**
 * Creates a newly activated 6-month Pix Pass state.
 */
export function createActivatedPass(now: Date = new Date()): PassState {
  const expires = addMonths(now, PASS_DURATION_MONTHS);
  const txSuffix = Math.floor(100000 + Math.random() * 900000);
  return {
    active: true,
    activatedAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    paymentProvider: 'asaas-pix',
    lastTransactionId: `ASAAS-PIX-${txSuffix}`,
  };
}

/**
 * Creates a Free Mode (inactive) pass state.
 */
export function createFreeModePass(): PassState {
  return {
    active: false,
    activatedAt: null,
    expiresAt: null,
    paymentProvider: 'asaas-pix',
    lastTransactionId: null,
  };
}

/**
 * Determines whether a child can open and read a given story.
 */
export function canReadStory(
  story: Pick<Story, 'accessType'>,
  pass: PassState,
  now: Date = new Date()
): boolean {
  if (story.accessType === 'gratis') return true;
  return isPassCurrentlyActive(pass, now);
}

/**
 * Filters stories by selected category pill.
 */
export function filterStoriesByCategory(
  stories: Story[],
  category: CategoryFilter
): Story[] {
  if (category === 'Todas') return stories;
  return stories.filter((s) => s.category === category);
}

/**
 * Counts stories per category for the Categories tab.
 */
export function countStoriesByCategory(
  stories: Story[]
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const cat of STORY_CATEGORIES) {
    counts[cat] = 0;
  }
  for (const story of stories) {
    counts[story.category] = (counts[story.category] ?? 0) + 1;
  }
  return counts;
}

/**
 * Validates the Admin panel PIN.
 */
export function validateAdminPin(
  inputPin: string,
  expectedPin: string = DEFAULT_ADMIN_PIN
): boolean {
  return inputPin.trim() === expectedPin;
}

/**
 * Validates a student email string.
 */
export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

/**
 * Checks whether a student access record is currently valid (active flag + acesso_ate not expired).
 */
export function getStudentAccessStatus(
  student: Pick<StudentAccess, 'ativo' | 'acesso_ate'>,
  now: Date = new Date()
): 'ativo' | 'pausado' | 'vencido' {
  if (!student.ativo) return 'pausado';
  const [y, m, d] = student.acesso_ate.split('-').map(Number);
  if (!y || !m || !d) return 'vencido';
  const endOfDay = new Date(y, m - 1, d, 23, 59, 59, 999);
  return endOfDay.getTime() >= now.getTime() ? 'ativo' : 'vencido';
}

/**
 * Builds an Asaas-ready EMV Pix Copia e Cola demonstration string.
 */
export function generateDemoPixCopyPaste(referenceId: string): string {
  const cleanRef = referenceId.replace(/[^A-Z0-9]/gi, '').slice(0, 14).toUpperCase();
  return `00020126580014BR.GOV.BCB.PIX0136asaas-shino-stories-${cleanRef}520400005303986540529.905802BR5912SHINO SCHOOL6009SAO PAULO62180514SHINO${cleanRef}6304A1B2`;
}

/**
 * Clamps page navigation index cleanly within bounds [1, totalPages].
 */
export function clampPageNumber(page: number, totalPages: number): number {
  const safeTotal = Math.max(1, totalPages);
  return Math.min(safeTotal, Math.max(1, Math.round(page)));
}
