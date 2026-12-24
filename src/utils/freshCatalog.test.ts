import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createNoCacheFetch,
  isSupabaseApiUrl,
  shouldTriggerForegroundRefresh,
} from './freshCatalog';

test('isSupabaseApiUrl matches Supabase REST/Auth/Realtime/Functions endpoints and skips unrelated URLs', () => {
  assert.equal(
    isSupabaseApiUrl(
      'https://abc123.supabase.co/rest/v1/stories?select=*&order=created_at.asc'
    ),
    true
  );
  assert.equal(
    isSupabaseApiUrl('https://abc123.supabase.co/rest/v1/categories?select=*'),
    true
  );
  assert.equal(
    isSupabaseApiUrl('https://abc123.supabase.co/rest/v1/students?select=*'),
    true
  );
  assert.equal(
    isSupabaseApiUrl('https://abc123.supabase.co/rest/v1/settings?id=eq.1'),
    true
  );
  assert.equal(
    isSupabaseApiUrl('https://abc123.supabase.co/auth/v1/token'),
    true
  );
  assert.equal(
    isSupabaseApiUrl(
      'https://abc123.supabase.co/storage/v1/object/public/comics/pdfs/a.pdf'
    ),
    false
  );
  assert.equal(isSupabaseApiUrl('https://example.com/rest/v1/stories'), false);
});

test('createNoCacheFetch enforces cache: no-store while preserving headers and method', async () => {
  let capturedInput: RequestInfo | URL | undefined;
  let capturedInit: RequestInit | undefined;

  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedInput = input;
    capturedInit = init;
    return new Response('[]', { status: 200 });
  }) as typeof fetch;

  const wrapped = createNoCacheFetch(mockFetch);
  await wrapped('https://demo.supabase.co/rest/v1/stories?select=*', {
    method: 'GET',
    headers: { apikey: 'test-key' },
  });

  assert.equal(
    capturedInput,
    'https://demo.supabase.co/rest/v1/stories?select=*'
  );
  assert.equal(capturedInit?.cache, 'no-store');
  assert.equal(capturedInit?.method, 'GET');
  assert.deepEqual(capturedInit?.headers, { apikey: 'test-key' });
});

test('shouldTriggerForegroundRefresh throttles duplicate events and respects document visibility', () => {
  const t0 = 1_700_000_000_000;
  // Never refreshed before -> allow
  assert.equal(shouldTriggerForegroundRefresh(0, t0, 3000, false), true);
  // Hidden tab -> skip
  assert.equal(shouldTriggerForegroundRefresh(0, t0, 3000, true), false);
  // Within 3s cooldown (e.g. visibilitychange immediately followed by focus) -> skip
  assert.equal(shouldTriggerForegroundRefresh(t0, t0 + 500, 3000, false), false);
  assert.equal(shouldTriggerForegroundRefresh(t0, t0 + 2999, 3000, false), false);
  // After 3s cooldown -> refresh again
  assert.equal(shouldTriggerForegroundRefresh(t0, t0 + 3000, 3000, false), true);
  assert.equal(
    shouldTriggerForegroundRefresh(t0, t0 + 60_000, 3000, false),
    true
  );
});
