import type {
  AgeRange,
  AgeRangeFilter,
  CategoryFilter,
  CategoryItem,
  PassState,
  Story,
  StudentSession,
} from '../types/story';

export const FORBIDDEN_ADMIN_PINS = new Set(['1234', '0000', '1111']);
export const PASS_PRICE_BRL = 29.9;
export const PASS_DURATION_MONTHS = 6;

export const DEFAULT_STORY_CATEGORIES: readonly string[] = [
  'Gibis da Luísa',
  'Inglês',
  'Bíblicas',
  'Matemática',
] as const;

export const STORY_CATEGORIES = DEFAULT_STORY_CATEGORIES;

export const CATEGORY_FILTERS: readonly CategoryFilter[] = [
  'Todas',
  ...DEFAULT_STORY_CATEGORIES,
];

export const AGE_RANGE_OPTIONS: readonly AgeRange[] = [
  '5-7 anos',
  '8-10 anos',
] as const;

export const AGE_RANGE_FILTERS: readonly AgeRangeFilter[] = [
  'Todas idades',
  ...AGE_RANGE_OPTIONS,
] as const;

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
export function createActivatedPass(
  now: Date = new Date(),
  durationMonths: number = PASS_DURATION_MONTHS
): PassState {
  const safeMonths =
    Number.isFinite(durationMonths) && durationMonths >= 1
      ? Math.round(durationMonths)
      : PASS_DURATION_MONTHS;
  const expires = addMonths(now, safeMonths);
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
 * Checks whether the current user has full library access via a real logged-in student
 * with has_pass = true and expires_at in the future (or null).
 * Simulated local PassState never unlocks exclusive books.
 */
export function hasFullLibraryAccess(
  _pass: PassState | null | undefined,
  studentSession: StudentSession | null | undefined,
  now: Date = new Date()
): boolean {
  if (!studentSession || !studentSession.hasPass) return false;
  if (!studentSession.expiresAt || !studentSession.expiresAt.trim()) {
    return true;
  }
  const raw = studentSession.expiresAt.trim();
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? new Date(`${raw}T23:59:59.999Z`)
    : new Date(raw);
  if (Number.isNaN(parsed.getTime())) return true;
  return parsed.getTime() > now.getTime();
}

/**
 * Determines whether a child can open and read a given story.
 */
export function canReadStory(
  story: Pick<Story, 'accessType'>,
  pass: PassState | null | undefined,
  now: Date = new Date(),
  studentSession?: StudentSession | null
): boolean {
  if (story.accessType === 'gratis') return true;
  return hasFullLibraryAccess(pass, studentSession, now);
}

/**
 * Filters stories by selected category pill, preserving pedagogical ascending order.
 */
export function filterStoriesByCategory(
  stories: Story[],
  category: CategoryFilter
): Story[] {
  if (category === 'Todas') return stories;
  return stories.filter((s) => s.category === category);
}

/**
 * Normalizes text for accent- and case-insensitive title search.
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Counts stories by age range (5-7 anos, 8-10 anos) within the provided list.
 */
export function countStoriesByAgeRange(
  stories: readonly Story[]
): Record<AgeRange, number> {
  const counts: Record<AgeRange, number> = {
    '5-7 anos': 0,
    '8-10 anos': 0,
  };
  for (const story of stories) {
    if (story.ageRange === '5-7 anos' || story.ageRange === '8-10 anos') {
      counts[story.ageRange] += 1;
    }
  }
  return counts;
}

export interface StoryFilterOptions {
  category?: CategoryFilter;
  ageRange?: AgeRangeFilter;
  searchQuery?: string;
}

/**
 * Filters stories by optional category, age range, and title search query,
 * preserving the original pedagogical ascending order.
 */
export function filterStories(
  stories: Story[],
  options: StoryFilterOptions = {}
): Story[] {
  const {
    category = 'Todas',
    ageRange = 'Todas idades',
    searchQuery = '',
  } = options;
  const normalizedQuery = normalizeSearchText(searchQuery);

  return stories.filter((story) => {
    if (category !== 'Todas' && story.category !== category) {
      return false;
    }
    if (ageRange !== 'Todas idades' && story.ageRange !== ageRange) {
      return false;
    }
    if (
      normalizedQuery.length > 0 &&
      !normalizeSearchText(story.title).includes(normalizedQuery)
    ) {
      return false;
    }
    return true;
  });
}

/**
 * Picks the featured story for the top "NOVA HISTÓRIA" hero card from an ascending
 * created_at list: prefers the most recent free story, falling back to the most recent story.
 */
export function selectFeaturedStory(stories: readonly Story[]): Story | null {
  if (stories.length === 0) return null;
  for (let i = stories.length - 1; i >= 0; i--) {
    if (stories[i].accessType === 'gratis') {
      return stories[i];
    }
  }
  return stories[stories.length - 1] ?? null;
}

/**
 * Counts stories per category for the Categories tab and Admin management.
 */
export function countStoriesByCategory(
  stories: Story[],
  categoryNames: readonly string[] = DEFAULT_STORY_CATEGORIES
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const cat of categoryNames) {
    counts[cat] = 0;
  }
  for (const story of stories) {
    counts[story.category] = (counts[story.category] ?? 0) + 1;
  }
  return counts;
}

/**
 * Normalizes a category name by trimming and collapsing repeated whitespace.
 */
export function normalizeCategoryName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/**
 * Validates a new or edited category name against existing categories.
 * Returns null when valid, or a Portuguese validation message otherwise.
 */
export function validateCategoryName(
  rawName: string,
  existingCategories: Pick<CategoryItem, 'id' | 'name'>[],
  excludeId?: string
): string | null {
  const clean = normalizeCategoryName(rawName);
  if (clean.length < 2) {
    return 'Digite um nome de categoria com pelo menos 2 caracteres.';
  }
  if (clean.length > 40) {
    return 'O nome da categoria pode ter no máximo 40 caracteres.';
  }
  if (clean.toLowerCase() === 'todas') {
    return '"Todas" é reservado para o filtro geral da estante.';
  }
  const duplicate = existingCategories.some(
    (cat) =>
      cat.id !== excludeId &&
      normalizeCategoryName(cat.name).toLowerCase() === clean.toLowerCase()
  );
  if (duplicate) {
    return `Já existe uma categoria chamada "${clean}".`;
  }
  return null;
}

/**
 * Checks whether a category can be safely deleted (blocked if any story is linked).
 */
export function canDeleteCategory(
  categoryName: string,
  stories: Pick<Story, 'category'>[]
): { allowed: boolean; linkedCount: number } {
  const linkedCount = stories.filter((s) => s.category === categoryName).length;
  return {
    allowed: linkedCount === 0,
    linkedCount,
  };
}

/**
 * Propagates a category rename across all linked stories so none become orphaned.
 */
export function renameCategoryOnStories(
  stories: Story[],
  oldName: string,
  newName: string
): Story[] {
  const cleanNew = normalizeCategoryName(newName);
  return stories.map((story) =>
    story.category === oldName ? { ...story, category: cleanNew } : story
  );
}

/**
 * Checks whether the current URL activates the hidden Admin panel (#admin or ?admin=1).
 */
export function isAdminUrlActive(search: string, hash: string): boolean {
  const normalizedHash = hash.trim().toLowerCase();
  if (normalizedHash === '#admin') return true;
  const params = new URLSearchParams(search);
  return params.get('admin') === '1';
}

/**
 * Resolves the configured VITE_ADMIN_PIN, rejecting empty or forbidden default PINs.
 */
export function resolveConfiguredAdminPin(
  envPin: string | null | undefined
): string | null {
  const trimmed = (envPin ?? '').trim();
  if (trimmed.length < 4) return null;
  if (FORBIDDEN_ADMIN_PINS.has(trimmed)) return null;
  return trimmed;
}

/**
 * Validates a newly chosen personal Admin PIN during first-run setup.
 * Returns null if valid, or a Portuguese error message if invalid.
 */
export function validateNewAdminPin(pin: string): string | null {
  const trimmed = pin.trim();
  if (trimmed.length < 4) {
    return 'O PIN deve ter pelo menos 4 caracteres.';
  }
  if (trimmed.length > 16) {
    return 'O PIN deve ter no máximo 16 caracteres.';
  }
  if (FORBIDDEN_ADMIN_PINS.has(trimmed)) {
    return 'Escolha um PIN mais seguro (não utilize sequências simples).';
  }
  return null;
}

/**
 * Validates the Admin panel PIN against an explicit configured PIN (never defaults to 1234).
 */
export function validateAdminPin(
  inputPin: string,
  expectedPin: string | null | undefined
): boolean {
  const cleanExpected = resolveConfiguredAdminPin(expectedPin);
  if (!cleanExpected) return false;
  const cleanInput = inputPin.trim();
  if (cleanInput.length !== cleanExpected.length) return false;
  let diff = 0;
  for (let i = 0; i < cleanExpected.length; i++) {
    diff |= cleanInput.charCodeAt(i) ^ cleanExpected.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Computes a salted SHA-256 hex digest for storing a personal fallback PIN without plaintext.
 * Falls back to a deterministic salted hash if crypto.subtle is unavailable (e.g. older WebViews or HTTP LAN).
 */
export async function hashAdminPin(pin: string): Promise<string> {
  const normalized = `shino-stories-admin-v1:${pin.trim()}`;
  try {
    if (
      typeof crypto !== 'undefined' &&
      crypto.subtle &&
      typeof crypto.subtle.digest === 'function' &&
      typeof TextEncoder !== 'undefined'
    ) {
      const bytes = new TextEncoder().encode(normalized);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fall through to pure JS fallback hash
  }

  // Deterministic 64-bit FNV-1a-style fallback (two 32-bit lanes) for legacy/non-secure contexts
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `legacy-${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

/**
 * Validates a student email string.
 */
export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

/**
 * Validates that a remote media URL uses http(s) or a safe image data URL.
 */
export function isSafeMediaUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:image/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Escapes PostgreSQL LIKE/ILIKE wildcard characters (%, _, \) for exact case-insensitive email lookup.
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

/**
 * Converts an arbitrary story title into a safe storage filename slug.
 */
export function slugifyFilename(value: string): string {
  const ascii = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return ascii || 'historia';
}

/**
 * Extracts the bucket-relative object path from a Supabase Storage public URL.
 * Example: https://xyz.supabase.co/storage/v1/object/public/comics/pdfs/abc.pdf -> "pdfs/abc.pdf"
 */
export function extractStoragePathFromPublicUrl(
  publicUrl: string | null | undefined,
  bucketName: string = 'comics'
): string | null {
  if (!publicUrl) return null;
  try {
    const parsed = new URL(publicUrl);
    const marker = `/storage/v1/object/public/${bucketName}/`;
    const idx = parsed.pathname.indexOf(marker);
    if (idx === -1) return null;
    const rawPath = parsed.pathname.slice(idx + marker.length);
    const decoded = decodeURIComponent(rawPath).replace(/^\/+/, '');
    if (!decoded || decoded.includes('..')) return null;
    return decoded;
  } catch {
    return null;
  }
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
