import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addMonths,
  canReadStory,
  clampPageNumber,
  countStoriesByCategory,
  createActivatedPass,
  createFreeModePass,
  filterStoriesByCategory,
  formatDateBR,
  generateDemoPixCopyPaste,
  getDefaultAccessUntilDate,
  getStudentAccessStatus,
  isPassCurrentlyActive,
  isValidEmail,
  validateAdminPin,
} from './accessRules';
import type { Story } from '../types/story';

test('addMonths adds 6 months accurately without day overflow', () => {
  const aug31 = new Date(2026, 7, 31); // Aug 31, 2026
  const plusSix = addMonths(aug31, 6);
  assert.equal(plusSix.getFullYear(), 2027);
  assert.equal(plusSix.getMonth(), 1); // Feb 2027
  assert.equal(plusSix.getDate(), 28);
});

test('createActivatedPass grants active 6-month pass and canReadStory unlocks exclusive stories', () => {
  const now = new Date('2026-06-15T12:00:00.000Z');
  const activePass = createActivatedPass(now);
  assert.equal(isPassCurrentlyActive(activePass, now), true);
  assert.equal(canReadStory({ accessType: 'gratis' }, activePass, now), true);
  assert.equal(canReadStory({ accessType: 'exclusivo' }, activePass, now), true);

  // After 6 months + 1 day, pass expires and exclusive stories lock again
  const afterExpiry = new Date('2026-12-16T12:00:00.000Z');
  assert.equal(isPassCurrentlyActive(activePass, afterExpiry), false);
  assert.equal(canReadStory({ accessType: 'exclusivo' }, activePass, afterExpiry), false);
  assert.equal(canReadStory({ accessType: 'gratis' }, activePass, afterExpiry), true);
});

test('createFreeModePass allows free stories and locks exclusive stories', () => {
  const freePass = createFreeModePass();
  assert.equal(isPassCurrentlyActive(freePass), false);
  assert.equal(canReadStory({ accessType: 'gratis' }, freePass), true);
  assert.equal(canReadStory({ accessType: 'exclusivo' }, freePass), false);
});

test('filterStoriesByCategory and countStoriesByCategory return accurate subsets and counts', () => {
  const mockStories: Story[] = [
    {
      id: '1',
      title: 'Um Sábado na Papelaria',
      category: 'Gibis da Luísa',
      ageRange: '5-7 anos',
      accessType: 'gratis',
      sourceType: 'demo',
      pageCount: 3,
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: '2',
      title: 'A Professora Mais Legal do Mundo!',
      category: 'Inglês',
      ageRange: '5-7 anos',
      accessType: 'exclusivo',
      sourceType: 'demo',
      pageCount: 3,
      createdAt: '2026-01-02T00:00:00Z',
    },
  ];

  assert.equal(filterStoriesByCategory(mockStories, 'Todas').length, 2);
  assert.equal(filterStoriesByCategory(mockStories, 'Inglês').length, 1);
  assert.equal(filterStoriesByCategory(mockStories, 'Matemática').length, 0);

  const counts = countStoriesByCategory(mockStories);
  assert.equal(counts['Gibis da Luísa'], 1);
  assert.equal(counts['Inglês'], 1);
  assert.equal(counts['Bíblicas'], 0);
  assert.equal(counts['Matemática'], 0);
});

test('validateAdminPin, formatDateBR, email validation, and student access status work reliably', () => {
  assert.equal(validateAdminPin('1234'), true);
  assert.equal(validateAdminPin(' 1234 '), true);
  assert.equal(validateAdminPin('9999'), false);

  assert.equal(formatDateBR('2027-06-19'), '19/06/2027');
  assert.equal(getDefaultAccessUntilDate(new Date(2026, 0, 15), 6), '2026-07-15');

  assert.equal(isValidEmail('mae@shinoschool.com.br'), true);
  assert.equal(isValidEmail('invalido'), false);

  const refDate = new Date(2026, 5, 10); // June 10, 2026
  assert.equal(getStudentAccessStatus({ ativo: true, acesso_ate: '2026-12-10' }, refDate), 'ativo');
  assert.equal(getStudentAccessStatus({ ativo: false, acesso_ate: '2026-12-10' }, refDate), 'pausado');
  assert.equal(getStudentAccessStatus({ ativo: true, acesso_ate: '2026-05-01' }, refDate), 'vencido');
});

test('clampPageNumber and Pix copy-paste generator stay well-formed', () => {
  assert.equal(clampPageNumber(0, 5), 1);
  assert.equal(clampPageNumber(9, 5), 5);
  assert.equal(clampPageNumber(3, 5), 3);

  const payload = generateDemoPixCopyPaste('SHINO01');
  assert.ok(payload.includes('SHINO SCHOOL'));
  assert.ok(payload.includes('29.90'));
});
