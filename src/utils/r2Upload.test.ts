import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildR2UploadFunctionUrl,
  resolveUploadContentType,
  uploadFileToR2WithDeps,
} from './r2Upload';

describe('r2Upload helpers', () => {
  it('buildR2UploadFunctionUrl strips trailing slashes and validates URL', () => {
    assert.equal(
      buildR2UploadFunctionUrl('https://demo.supabase.co/'),
      'https://demo.supabase.co/functions/v1/r2-upload-url'
    );
    assert.equal(
      buildR2UploadFunctionUrl('https://demo.supabase.co///'),
      'https://demo.supabase.co/functions/v1/r2-upload-url'
    );
    assert.throws(() => buildR2UploadFunctionUrl('   '), /VITE_SUPABASE_URL/);
  });

  it('resolveUploadContentType prefers explicit contentType, then blob.type, then octet-stream', () => {
    const pdfBlob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    const untypedBlob = new Blob(['raw']);

    assert.equal(
      resolveUploadContentType(pdfBlob, 'application/pdf'),
      'application/pdf'
    );
    assert.equal(resolveUploadContentType(pdfBlob, ''), 'application/pdf');
    assert.equal(
      resolveUploadContentType(untypedBlob, ''),
      'application/octet-stream'
    );
  });

  it('POSTs to r2-upload-url and PUTs to uploadUrl with identical Content-Type across pdfs, covers, and audios', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      calls.push({ url, init });

      if (url.endsWith('/functions/v1/r2-upload-url')) {
        const parsed = JSON.parse(String(init?.body ?? '{}'));
        return new Response(
          JSON.stringify({
            ok: true,
            uploadUrl: `https://r2-signed.example.com/${parsed.folder}/${parsed.filename}?sig=abc`,
            publicUrl: `https://cdn.shinostories.com/${parsed.folder}/${parsed.filename}`,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response('', { status: 200 });
    };

    const blob = new Blob(['audio-bytes'], { type: '' });
    const publicUrl = await uploadFileToR2WithDeps(
      blob,
      'minha-historia-123.mp3',
      '',
      'audios',
      {
        supabaseUrl: 'https://demo.supabase.co/',
        supabaseAnonKey: 'anon-key-xyz',
        fetchFn: mockFetch,
      }
    );

    assert.equal(
      publicUrl,
      'https://cdn.shinostories.com/audios/minha-historia-123.mp3'
    );
    assert.equal(calls.length, 2);

    // 1. Edge Function POST call
    assert.equal(
      calls[0].url,
      'https://demo.supabase.co/functions/v1/r2-upload-url'
    );
    assert.equal(calls[0].init?.method, 'POST');
    const postBody = JSON.parse(String(calls[0].init?.body));
    assert.deepEqual(postBody, {
      filename: 'minha-historia-123.mp3',
      contentType: 'application/octet-stream',
      folder: 'audios',
    });
    const postHeaders = calls[0].init?.headers as Record<string, string>;
    assert.equal(postHeaders['Content-Type'], 'application/json');
    assert.equal(postHeaders.apikey, 'anon-key-xyz');
    assert.equal(postHeaders.Authorization, 'Bearer anon-key-xyz');

    // 2. Direct R2 PUT call — exact same Content-Type and NO Supabase auth headers
    assert.equal(
      calls[1].url,
      'https://r2-signed.example.com/audios/minha-historia-123.mp3?sig=abc'
    );
    assert.equal(calls[1].init?.method, 'PUT');
    const putHeaders = calls[1].init?.headers as Record<string, string>;
    assert.deepEqual(putHeaders, {
      'Content-Type': 'application/octet-stream',
    });
    assert.equal(calls[1].init?.body, blob);
  });

  it('throws the Edge Function error message and skips PUT when ok !== true', async () => {
    let putCalled = false;
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/functions/v1/r2-upload-url')) {
        return new Response(
          JSON.stringify({ ok: false, error: 'Tipo de arquivo não permitido' }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      putCalled = true;
      return new Response('', { status: 200 });
    };

    const blob = new Blob(['%PDF'], { type: 'application/pdf' });
    await assert.rejects(
      () =>
        uploadFileToR2WithDeps(blob, 'teste.pdf', 'application/pdf', 'pdfs', {
          supabaseUrl: 'https://demo.supabase.co',
          fetchFn: mockFetch,
        }),
      /Tipo de arquivo não permitido/
    );
    assert.equal(putCalled, false);
  });

  it('throws exact R2 error format when PUT returns non-OK HTTP status', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/functions/v1/r2-upload-url')) {
        return new Response(
          JSON.stringify({
            ok: true,
            uploadUrl: 'https://r2-signed.example.com/covers/c.jpg',
            publicUrl: 'https://cdn.shinostories.com/covers/c.jpg',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('Forbidden', { status: 403 });
    };

    const blob = new Blob(['jpg'], { type: 'image/jpeg' });
    await assert.rejects(
      () =>
        uploadFileToR2WithDeps(blob, 'c.jpg', 'image/jpeg', 'covers', {
          supabaseUrl: 'https://demo.supabase.co',
          fetchFn: mockFetch,
        }),
      /Erro ao enviar arquivo para o Cloudflare R2: 403/
    );
  });
});
