import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Story } from '../types/story';
import { selectFeaturedStory } from './accessRules';
import {
  LAUNCH_WINDOW_DAYS,
  filterLaunchStories,
  isRecentLaunchStory,
  isStoryLaunch,
  selectFeaturedStoryWithLaunches,
  sortStoriesMostRecentFirst,
} from './launchHelpers';

const NOW = new Date('2026-12-31T12:00:00.000Z');

function daysAgoIso(days: number, now: Date = NOW): string {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
}

function makeStory(overrides: Partial<Story> = {}): Story {
  const isFree = overrides.isFree ?? false;
  return {
    id: overrides.id ?? 'story-1',
    title: overrides.title ?? 'Aventura de Teste',
    category: overrides.category ?? 'Inglês',
    ageRange: overrides.ageRange ?? '5-7 anos',
    isFree,
    isLaunch: overrides.isLaunch ?? false,
    accessType: overrides.accessType ?? (isFree ? 'gratis' : 'exclusivo'),
    mediaType: overrides.mediaType ?? 'pdf',
    pdfUrl: overrides.pdfUrl ?? 'https://cdn.example.com/a.pdf',
    videoUrl: overrides.videoUrl ?? null,
    coverUrl: overrides.coverUrl ?? 'https://cdn.example.com/a.jpg',
    audioUrl: overrides.audioUrl ?? null,
    pageCount: overrides.pageCount ?? 10,
    createdAt: overrides.createdAt ?? daysAgoIso(60),
  };
}

describe('launchHelpers — launch detection rule', () => {
  it('marks manually flagged stories (isLaunch = true) as launch even when older than 14 days', () => {
    const oldManual = makeStory({
      id: 'old-manual',
      isLaunch: true,
      createdAt: daysAgoIso(400),
    });
    assert.equal(isStoryLaunch(oldManual, NOW), true);
  });

  it('marks stories created within the last 14 days as launch automatically', () => {
    const todayStory = makeStory({ createdAt: daysAgoIso(0), isLaunch: false });
    const fiveDaysStory = makeStory({
      createdAt: daysAgoIso(5),
      isLaunch: false,
    });
    const exactBoundaryStory = makeStory({
      createdAt: daysAgoIso(LAUNCH_WINDOW_DAYS),
      isLaunch: false,
    });

    assert.equal(isStoryLaunch(todayStory, NOW), true);
    assert.equal(isStoryLaunch(fiveDaysStory, NOW), true);
    assert.equal(isStoryLaunch(exactBoundaryStory, NOW), true);
  });

  it('does NOT mark stories older than 14 days when isLaunch is false', () => {
    const justPastBoundary = makeStory({
      createdAt: new Date(
        NOW.getTime() - LAUNCH_WINDOW_DAYS * 24 * 60 * 60 * 1000 - 1000
      ).toISOString(),
      isLaunch: false,
    });
    const oldStory = makeStory({ createdAt: daysAgoIso(90), isLaunch: false });

    assert.equal(isStoryLaunch(justPastBoundary, NOW), false);
    assert.equal(isStoryLaunch(oldStory, NOW), false);
  });

  it('handles invalid or empty createdAt safely without throwing', () => {
    assert.equal(isRecentLaunchStory('', NOW), false);
    assert.equal(isRecentLaunchStory('not-a-date', NOW), false);
    assert.equal(
      isStoryLaunch({ isLaunch: false, createdAt: 'invalid' }, NOW),
      false
    );
    assert.equal(
      isStoryLaunch({ isLaunch: true, createdAt: 'invalid' }, NOW),
      true
    );
  });
});

describe('launchHelpers — filtering and sorting', () => {
  it('returns only launches sorted most recent first and respects ageRange filter', () => {
    const oldNonLaunch = makeStory({
      id: 'old',
      ageRange: '5-7 anos',
      isLaunch: false,
      createdAt: daysAgoIso(90),
    });
    const oldManual = makeStory({
      id: 'manual-old',
      ageRange: '5-7 anos',
      isLaunch: true,
      createdAt: daysAgoIso(45),
    });
    const recent8to10 = makeStory({
      id: 'recent-8-10',
      ageRange: '8-10 anos',
      isLaunch: false,
      createdAt: daysAgoIso(2),
    });
    const recent5to7 = makeStory({
      id: 'recent-5-7',
      ageRange: '5-7 anos',
      isLaunch: false,
      createdAt: daysAgoIso(6),
    });

    const catalog = [oldNonLaunch, oldManual, recent5to7, recent8to10];

    const allLaunches = filterLaunchStories(catalog, 'Todas idades', NOW);
    assert.deepEqual(
      allLaunches.map((s) => s.id),
      ['recent-8-10', 'recent-5-7', 'manual-old']
    );

    const launches5to7 = filterLaunchStories(catalog, '5-7 anos', NOW);
    assert.deepEqual(
      launches5to7.map((s) => s.id),
      ['recent-5-7', 'manual-old']
    );

    const launches8to10 = filterLaunchStories(catalog, '8-10 anos', NOW);
    assert.deepEqual(
      launches8to10.map((s) => s.id),
      ['recent-8-10']
    );
  });

  it('sortStoriesMostRecentFirst does not mutate the input array', () => {
    const list = [
      makeStory({ id: 'a', createdAt: daysAgoIso(20) }),
      makeStory({ id: 'b', createdAt: daysAgoIso(1) }),
    ];
    const sorted = sortStoriesMostRecentFirst(list);
    assert.deepEqual(
      list.map((s) => s.id),
      ['a', 'b']
    );
    assert.deepEqual(
      sorted.map((s) => s.id),
      ['b', 'a']
    );
  });
});

describe('launchHelpers — selectFeaturedStoryWithLaunches', () => {
  it('prioritizes manual isLaunch=true over newer auto-launch (<=14d)', () => {
    const manualOld = makeStory({
      id: 'manual-old',
      isLaunch: true,
      isFree: false,
      createdAt: daysAgoIso(40),
    });
    const autoVeryRecent = makeStory({
      id: 'auto-1d',
      isLaunch: false,
      isFree: true,
      createdAt: daysAgoIso(1),
    });

    const result = selectFeaturedStoryWithLaunches(
      [manualOld, autoVeryRecent],
      selectFeaturedStory,
      NOW
    );
    assert.equal(result.story?.id, 'manual-old');
    assert.equal(result.isLaunchFeatured, true);
  });

  it('picks the most recent createdAt when multiple manual launches exist', () => {
    const manualOlder = makeStory({
      id: 'manual-1',
      isLaunch: true,
      createdAt: daysAgoIso(30),
    });
    const manualNewer = makeStory({
      id: 'manual-2',
      isLaunch: true,
      createdAt: daysAgoIso(10),
    });

    const result = selectFeaturedStoryWithLaunches(
      [manualOlder, manualNewer],
      selectFeaturedStory,
      NOW
    );
    assert.equal(result.story?.id, 'manual-2');
    assert.equal(result.isLaunchFeatured, true);
  });

  it('picks the newest auto-launch (<=14d) when no manual launch exists', () => {
    const oldFree = makeStory({
      id: 'old-free',
      isFree: true,
      isLaunch: false,
      createdAt: daysAgoIso(80),
    });
    const recentExcl = makeStory({
      id: 'recent-excl',
      isFree: false,
      isLaunch: false,
      createdAt: daysAgoIso(3),
    });
    const recentOlder = makeStory({
      id: 'recent-older',
      isFree: true,
      isLaunch: false,
      createdAt: daysAgoIso(10),
    });

    const result = selectFeaturedStoryWithLaunches(
      [oldFree, recentOlder, recentExcl],
      selectFeaturedStory,
      NOW
    );
    assert.equal(result.story?.id, 'recent-excl');
    assert.equal(result.isLaunchFeatured, true);
  });

  it('falls back to selectFeaturedStory with isLaunchFeatured=false when zero launches exist', () => {
    const oldFree = makeStory({
      id: 'old-free',
      isFree: true,
      isLaunch: false,
      createdAt: daysAgoIso(90),
    });
    const oldExcl = makeStory({
      id: 'old-excl',
      isFree: false,
      isLaunch: false,
      createdAt: daysAgoIso(30),
    });

    const result = selectFeaturedStoryWithLaunches(
      [oldFree, oldExcl],
      selectFeaturedStory,
      NOW
    );
    assert.equal(result.story?.id, 'old-free');
    assert.equal(result.isLaunchFeatured, false);
  });

  it('returns null safely when catalog is empty', () => {
    const result = selectFeaturedStoryWithLaunches(
      [],
      selectFeaturedStory,
      NOW
    );
    assert.equal(result.story, null);
    assert.equal(result.isLaunchFeatured, false);
  });
});
