import type { AgeRangeFilter, Story } from '../types/story';

export const LAUNCH_WINDOW_DAYS = 14;
export const LAUNCH_WINDOW_MS = LAUNCH_WINDOW_DAYS * 24 * 60 * 60 * 1000;

/**
 * Internal sentinel value for the student shelf "✨ Lançamentos" quick filter,
 * guaranteed not to collide with user-created category names.
 */
export const LAUNCHES_CATEGORY_FILTER = '__lancamentos__' as const;

function parseCreatedAtMs(createdAt: string | null | undefined): number {
  if (!createdAt || typeof createdAt !== 'string') return Number.NaN;
  return Date.parse(createdAt);
}

/**
 * Returns true when a story's createdAt timestamp falls within the last 14 days
 * relative to `now` (including slight forward clock skew).
 */
export function isRecentLaunchStory(
  createdAt: string | null | undefined,
  now: Date = new Date()
): boolean {
  const createdMs = parseCreatedAtMs(createdAt);
  if (Number.isNaN(createdMs)) return false;
  const ageMs = now.getTime() - createdMs;
  return ageMs <= LAUNCH_WINDOW_MS;
}

/**
 * A story counts as a Launch / New ("Lançamento / Novo") when:
 * - story.isLaunch === true (manually highlighted in Admin), OR
 * - story.createdAt is within the last 14 days from `now`.
 */
export function isStoryLaunch(
  story: Pick<Story, 'isLaunch' | 'createdAt'>,
  now: Date = new Date()
): boolean {
  if (Boolean(story.isLaunch)) return true;
  return isRecentLaunchStory(story.createdAt, now);
}

/**
 * Sorts stories by createdAt descending (most recent first).
 * Falls back to manual isLaunch first if timestamps are identical or unparseable.
 */
export function sortStoriesMostRecentFirst<
  T extends Pick<Story, 'createdAt' | 'isLaunch'>,
>(stories: readonly T[]): T[] {
  return [...stories].sort((a, b) => {
    const aMs = parseCreatedAtMs(a.createdAt);
    const bMs = parseCreatedAtMs(b.createdAt);
    const aValid = !Number.isNaN(aMs);
    const bValid = !Number.isNaN(bMs);

    if (aValid && bValid && aMs !== bMs) {
      return bMs - aMs;
    }
    if (aValid !== bValid) {
      return aValid ? -1 : 1;
    }
    const aManual = a.isLaunch ? 1 : 0;
    const bManual = b.isLaunch ? 1 : 0;
    return bManual - aManual;
  });
}

/**
 * Filters all launch stories (manual is_launch === true OR created within last 14 days),
 * optionally filtering by ageRange, and returns them sorted most recent first.
 */
export function filterLaunchStories(
  stories: readonly Story[],
  ageRange: AgeRangeFilter = 'Todas idades',
  now: Date = new Date()
): Story[] {
  const launches = stories.filter((story) => {
    if (!isStoryLaunch(story, now)) return false;
    if (ageRange !== 'Todas idades' && story.ageRange !== ageRange) {
      return false;
    }
    return true;
  });
  return sortStoriesMostRecentFirst(launches);
}

export interface FeaturedStorySelection {
  story: Story | null;
  isLaunchFeatured: boolean;
}

/**
 * Selects the hero featured story for the public student shelf:
 * 1. If any story has `isLaunch === true`, picks the newest (`createdAt` desc) among them.
 * 2. Else if any story is within the last 14 days, picks the newest (`createdAt` desc) among them.
 * 3. Else falls back to `fallbackSelector(stories)` with `isLaunchFeatured: false`.
 */
export function selectFeaturedStoryWithLaunches(
  stories: readonly Story[],
  fallbackSelector: (stories: readonly Story[]) => Story | null,
  now: Date = new Date()
): FeaturedStorySelection {
  if (stories.length === 0) {
    return { story: null, isLaunchFeatured: false };
  }

  const manualLaunches = stories.filter((story) => Boolean(story.isLaunch));
  if (manualLaunches.length > 0) {
    const newestManual = sortStoriesMostRecentFirst(manualLaunches)[0] ?? null;
    return { story: newestManual, isLaunchFeatured: Boolean(newestManual) };
  }

  const recentLaunches = stories.filter((story) =>
    isRecentLaunchStory(story.createdAt, now)
  );
  if (recentLaunches.length > 0) {
    const newestRecent = sortStoriesMostRecentFirst(recentLaunches)[0] ?? null;
    return { story: newestRecent, isLaunchFeatured: Boolean(newestRecent) };
  }

  return {
    story: fallbackSelector(stories),
    isLaunchFeatured: false,
  };
}
