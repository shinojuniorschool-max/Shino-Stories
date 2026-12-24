import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addMonths,
  canDeleteCategory,
  canReadStory,
  clampPageNumber,
  countStoriesByAgeRange,
  countStoriesByCategory,
  createActivatedPass,
  createFreeModePass,
  escapeLikePattern,
  extractStoragePathFromPublicUrl,
  filterStories,
  filterStoriesByCategory,
  formatDateBR,
  generateDemoPixCopyPaste,
  getDefaultAccessUntilDate,
  hasFullLibraryAccess,
  hashAdminPin,
  isAdminUrlActive,
  isPassCurrentlyActive,
  isSafeMediaUrl,
  isValidEmail,
  normalizeCategoryName,
  normalizeSearchText,
  renameCategoryOnStories,
  resolveConfiguredAdminPin,
  selectFeaturedStory,
  slugifyFilename,
  validateAdminPin,
  validateCategoryName,
  validateNewAdminPin,
} from './accessRules';
import type { CategoryItem, Story, StudentSession } from '../types/story';

test('addMonths adds 6 months accurately without day overflow', () => {
  const aug31 = new Date(2026, 7, 31); // Aug 31, 2026
  const plusSix = addMonths(aug31, 6);
  assert.equal(plusSix.getFullYear(), 2027);
  assert.equal(plusSix.getMonth(), 1); // Feb 2027
  assert.equal(plusSix.getDate(), 28);
});

test('StudentSession with valid expiresAt unlocks exclusive stories and blocks expired or simulated passes', () => {
  const now = new Date('2026-06-15T12:00:00.000Z');
  const activePass = createActivatedPass(now);
  const freePass = createFreeModePass();
  const studentWithValidPass: StudentSession = {
    id: 'st-1',
    email: 'mae@shinoschool.com.br',
    name: 'Família Silva',
    hasPass: true,
    expiresAt: '2026-12-15T23:59:59.000Z',
    loggedInAt: now.toISOString(),
  };
  const studentWithNoExpiry: StudentSession = {
    ...studentWithValidPass,
    id: 'st-2',
    expiresAt: null,
  };
  const studentWithExpiredPass: StudentSession = {
    ...studentWithValidPass,
    id: 'st-3',
    expiresAt: '2026-06-01T23:59:59.000Z',
  };

  // Simulated local PassState alone NEVER unlocks exclusive stories
  assert.equal(isPassCurrentlyActive(activePass, now), true);
  assert.equal(hasFullLibraryAccess(activePass, null, now), false);
  assert.equal(canReadStory({ accessType: 'gratis' }, activePass, now, null), true);
  assert.equal(canReadStory({ accessType: 'exclusivo' }, activePass, now, null), false);

  // Logged-in student with hasPass = true and future expiresAt unlocks exclusive stories
  assert.equal(hasFullLibraryAccess(freePass, studentWithValidPass, now), true);
  assert.equal(
    canReadStory({ accessType: 'exclusivo' }, freePass, now, studentWithValidPass),
    true
  );

  // Logged-in student with hasPass = true and null expiresAt unlocks exclusive stories
  assert.equal(hasFullLibraryAccess(freePass, studentWithNoExpiry, now), true);
  assert.equal(
    canReadStory({ accessType: 'exclusivo' }, freePass, now, studentWithNoExpiry),
    true
  );

  // Expired student pass blocks exclusive stories while keeping free stories accessible
  assert.equal(hasFullLibraryAccess(freePass, studentWithExpiredPass, now), false);
  assert.equal(
    canReadStory({ accessType: 'exclusivo' }, freePass, now, studentWithExpiredPass),
    false
  );
  assert.equal(
    canReadStory({ accessType: 'gratis' }, freePass, now, studentWithExpiredPass),
    true
  );

  // Logged out + free mode locks exclusive stories
  assert.equal(hasFullLibraryAccess(freePass, null, now), false);
  assert.equal(
    canReadStory({ accessType: 'exclusivo' }, freePass, now, null),
    false
  );
  assert.equal(
    canReadStory({ accessType: 'gratis' }, freePass, now, null),
    true
  );

  // After student's expiresAt passes, exclusive stories lock automatically
  const afterExpiry = new Date('2026-12-16T12:00:00.000Z');
  assert.equal(
    hasFullLibraryAccess(freePass, studentWithValidPass, afterExpiry),
    false
  );
  assert.equal(
    canReadStory({ accessType: 'exclusivo' }, freePass, afterExpiry, studentWithValidPass),
    false
  );
});

test('filterStoriesByCategory, countStoriesByCategory, and dynamic category helpers work reliably', () => {
  const mockStories: Story[] = [
    {
      id: '1',
      title: 'Aventura no Parque',
      category: 'Gibis da Luísa',
      ageRange: '5-7 anos',
      isFree: true,
      accessType: 'gratis',
      pdfUrl: 'https://demo.supabase.co/storage/v1/object/public/comics/pdfs/a.pdf',
      coverUrl: 'https://demo.supabase.co/storage/v1/object/public/comics/covers/a.jpg',
      pageCount: 5,
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: '2',
      title: 'English Time!',
      category: 'Inglês',
      ageRange: '5-7 anos',
      isFree: false,
      accessType: 'exclusivo',
      pdfUrl: 'https://demo.supabase.co/storage/v1/object/public/comics/pdfs/b.pdf',
      coverUrl: 'https://demo.supabase.co/storage/v1/object/public/comics/covers/b.jpg',
      pageCount: 6,
      createdAt: '2026-01-02T00:00:00Z',
    },
  ];

  const allFiltered = filterStoriesByCategory(mockStories, 'Todas');
  assert.deepEqual(
    allFiltered.map((s) => s.title),
    ['Aventura no Parque', 'English Time!']
  );
  assert.equal(filterStoriesByCategory(mockStories, 'Inglês').length, 1);
  assert.equal(filterStoriesByCategory(mockStories, 'Matemática').length, 0);

  // Ascending shelf keeps oldest first, while featured hero picks newest free (or newest overall)
  const ascendingShelf: Story[] = [
    ...mockStories,
    {
      id: '3',
      title: 'As Cores (Grátis Mais Recente)',
      category: 'Inglês',
      ageRange: '5-7 anos',
      isFree: true,
      accessType: 'gratis',
      pdfUrl: 'https://demo.supabase.co/storage/v1/object/public/comics/pdfs/c.pdf',
      coverUrl: 'https://demo.supabase.co/storage/v1/object/public/comics/covers/c.jpg',
      pageCount: 8,
      createdAt: '2026-01-03T00:00:00Z',
    },
    {
      id: '4',
      title: 'NUMEROS ATÉ 10',
      category: 'Inglês',
      ageRange: '5-7 anos',
      isFree: false,
      accessType: 'exclusivo',
      pdfUrl: 'https://demo.supabase.co/storage/v1/object/public/comics/pdfs/d.pdf',
      coverUrl: 'https://demo.supabase.co/storage/v1/object/public/comics/covers/d.jpg',
      pageCount: 10,
      createdAt: '2026-01-04T00:00:00Z',
    },
  ];
  assert.deepEqual(
    filterStoriesByCategory(ascendingShelf, 'Inglês').map((s) => s.id),
    ['2', '3', '4']
  );
  assert.equal(selectFeaturedStory(ascendingShelf)?.id, '3');
  assert.equal(
    selectFeaturedStory(ascendingShelf.filter((s) => !s.isFree))?.id,
    '4'
  );
  assert.equal(selectFeaturedStory([]), null);

  const counts = countStoriesByCategory(mockStories, [
    'Gibis da Luísa',
    'Inglês',
    'Bíblicas',
    'Matemática',
    'Ciências',
  ]);
  assert.equal(counts['Gibis da Luísa'], 1);
  assert.equal(counts['Inglês'], 1);
  assert.equal(counts['Bíblicas'], 0);
  assert.equal(counts['Ciências'], 0);

  const cats: CategoryItem[] = [
    { id: 'c1', name: 'Gibis da Luísa', createdAt: '2026-01-01T00:00:00Z' },
    { id: 'c2', name: 'Inglês', createdAt: '2026-01-01T00:00:00Z' },
    { id: 'c3', name: 'Ciências', createdAt: '2026-01-01T00:00:00Z' },
  ];
  assert.equal(
    normalizeCategoryName('  Ciências   Divertidas  '),
    'Ciências Divertidas'
  );
  assert.notEqual(validateCategoryName('a', cats), null);
  assert.notEqual(validateCategoryName('Todas', cats), null);
  assert.notEqual(validateCategoryName('inglês', cats), null);
  assert.equal(validateCategoryName('Inglês', cats, 'c2'), null);
  assert.equal(validateCategoryName('Ciências Naturais', cats), null);

  assert.deepEqual(canDeleteCategory('Gibis da Luísa', mockStories), {
    allowed: false,
    linkedCount: 1,
  });
  assert.deepEqual(canDeleteCategory('Ciências', mockStories), {
    allowed: true,
    linkedCount: 0,
  });

  const renamed = renameCategoryOnStories(mockStories, 'Inglês', 'Inglês Kids');
  assert.equal(renamed[1].category, 'Inglês Kids');
  assert.equal(renamed[0].category, 'Gibis da Luísa');
});

test('countStoriesByAgeRange and combined filterStories (category + ageRange + title search) work accurately', () => {
  const catalog: Story[] = [
    {
      id: '1',
      title: 'Números até 10',
      category: 'Inglês',
      ageRange: '5-7 anos',
      isFree: true,
      accessType: 'gratis',
      pdfUrl: 'https://demo.supabase.co/storage/v1/object/public/comics/pdfs/1.pdf',
      coverUrl: 'https://demo.supabase.co/storage/v1/object/public/comics/covers/1.jpg',
      pageCount: 6,
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: '2',
      title: 'Verb To Be Adventure',
      category: 'Inglês',
      ageRange: '8-10 anos',
      isFree: false,
      accessType: 'exclusivo',
      pdfUrl: 'https://demo.supabase.co/storage/v1/object/public/comics/pdfs/2.pdf',
      coverUrl: 'https://demo.supabase.co/storage/v1/object/public/comics/covers/2.jpg',
      pageCount: 8,
      createdAt: '2026-01-02T00:00:00Z',
    },
    {
      id: '3',
      title: 'História da Luísa na Escola',
      category: 'Gibis da Luísa',
      ageRange: '8-10 anos',
      isFree: false,
      accessType: 'exclusivo',
      pdfUrl: 'https://demo.supabase.co/storage/v1/object/public/comics/pdfs/3.pdf',
      coverUrl: 'https://demo.supabase.co/storage/v1/object/public/comics/covers/3.jpg',
      pageCount: 10,
      createdAt: '2026-01-03T00:00:00Z',
    },
  ];

  // Counts across full catalog
  assert.deepEqual(countStoriesByAgeRange(catalog), {
    '5-7 anos': 1,
    '8-10 anos': 2,
  });

  // Counts scoped within selected category "Inglês"
  const inglesStories = filterStoriesByCategory(catalog, 'Inglês');
  assert.deepEqual(countStoriesByAgeRange(inglesStories), {
    '5-7 anos': 1,
    '8-10 anos': 1,
  });

  // Age range filter alone
  assert.deepEqual(
    filterStories(catalog, { ageRange: '8-10 anos' }).map((s) => s.id),
    ['2', '3']
  );

  // Combined category + age range filter
  assert.deepEqual(
    filterStories(catalog, {
      category: 'Inglês',
      ageRange: '8-10 anos',
    }).map((s) => s.id),
    ['2']
  );

  // Accent- and case-insensitive title search
  assert.equal(normalizeSearchText('  Números   Luísa '), 'numeros   luisa');
  assert.deepEqual(
    filterStories(catalog, { searchQuery: 'numeros' }).map((s) => s.id),
    ['1']
  );
  assert.deepEqual(
    filterStories(catalog, {
      ageRange: '8-10 anos',
      searchQuery: 'luisa',
    }).map((s) => s.id),
    ['3']
  );
  assert.deepEqual(
    filterStories(catalog, {
      category: 'Inglês',
      searchQuery: 'luisa',
    }),
    []
  );
});

test('Supabase storage path extraction, URL safety, LIKE escaping, and filename slugging', () => {
  assert.equal(
    extractStoragePathFromPublicUrl(
      'https://abc.supabase.co/storage/v1/object/public/comics/pdfs/meu-gibi-123.pdf',
      'comics'
    ),
    'pdfs/meu-gibi-123.pdf'
  );
  assert.equal(
    extractStoragePathFromPublicUrl(
      'https://abc.supabase.co/storage/v1/object/public/other-bucket/a.pdf',
      'comics'
    ),
    null
  );
  assert.equal(
    extractStoragePathFromPublicUrl(
      'https://abc.supabase.co/storage/v1/object/public/comics/..%2Fsecret.pdf',
      'comics'
    ),
    null
  );

  assert.equal(isSafeMediaUrl('https://abc.supabase.co/storage/v1/a.jpg'), true);
  assert.equal(isSafeMediaUrl('data:image/jpeg;base64,abc'), true);
  assert.equal(isSafeMediaUrl('javascript:alert(1)'), false);
  assert.equal(isSafeMediaUrl(''), false);

  assert.equal(
    escapeLikePattern('joao_silva%100@mail.com'),
    'joao\\_silva\\%100@mail.com'
  );
  assert.equal(
    slugifyFilename('História da Luísa #1: Japão!'),
    'historia-da-luisa-1-japao'
  );
});

test('secret Admin URL detection, VITE_ADMIN_PIN validation, and 1234 rejection work reliably', async () => {
  assert.equal(isAdminUrlActive('', ''), false);
  assert.equal(isAdminUrlActive('?admin=0', ''), false);
  assert.equal(isAdminUrlActive('', '#other'), false);
  assert.equal(isAdminUrlActive('', '#admin'), true);
  assert.equal(isAdminUrlActive('', '#ADMIN'), true);
  assert.equal(isAdminUrlActive('?admin=1', ''), true);
  assert.equal(isAdminUrlActive('?foo=bar&admin=1', ''), true);

  assert.equal(resolveConfiguredAdminPin('1234'), null);
  assert.equal(resolveConfiguredAdminPin(''), null);
  assert.equal(resolveConfiguredAdminPin('8472'), '8472');

  assert.equal(validateAdminPin('1234', '1234'), false);
  assert.equal(validateAdminPin('1234', undefined), false);
  assert.equal(validateAdminPin('8472', '8472'), true);
  assert.equal(validateAdminPin(' 8472 ', '8472'), true);
  assert.equal(validateAdminPin('9999', '8472'), false);

  assert.notEqual(validateNewAdminPin('1234'), null);
  assert.notEqual(validateNewAdminPin('12'), null);
  assert.equal(validateNewAdminPin('7592'), null);

  const h1 = await hashAdminPin('7592');
  const h2 = await hashAdminPin('7592');
  const h3 = await hashAdminPin('1234');
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
  assert.equal(h1.length, 64);

  assert.equal(formatDateBR('2027-06-19'), '19/06/2027');
  assert.equal(getDefaultAccessUntilDate(new Date(2026, 0, 15), 6), '2026-07-15');

  assert.equal(isValidEmail('mae@shinoschool.com.br'), true);
  assert.equal(isValidEmail('invalido'), false);
});

test('clampPageNumber and Pix copy-paste generator stay well-formed', () => {
  assert.equal(clampPageNumber(0, 5), 1);
  assert.equal(clampPageNumber(9, 5), 5);
  assert.equal(clampPageNumber(3, 5), 3);

  const payload = generateDemoPixCopyPaste('SHINO01');
  assert.ok(payload.includes('SHINO SCHOOL'));
  assert.ok(payload.includes('29.90'));
});

