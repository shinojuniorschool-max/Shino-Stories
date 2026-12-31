export type R2UploadFolder = 'pdfs' | 'covers' | 'audios';

export interface R2UploadUrlResponse {
  ok?: boolean;
  uploadUrl?: string;
  publicUrl?: string;
  error?: string;
  message?: string;
}

export interface R2UploadDeps {
  supabaseUrl: string;
  supabaseAnonKey?: string;
  fetchFn?: typeof fetch;
}

/**
 * Resolves a single canonical Content-Type string so that BOTH the Edge Function
 * presign request and the subsequent R2 PUT request send the exact same value
 * (preventing S3/R2 SignatureDoesNotMatch errors).
 */
export function resolveUploadContentType(
  fileOrBlob: Blob,
  contentType?: string | null
): string {
  const explicit = (contentType ?? '').trim();
  if (explicit) return explicit;
  const blobType = (fileOrBlob.type ?? '').trim();
  if (blobType) return blobType;
  return 'application/octet-stream';
}

/**
 * Builds the Supabase Edge Function URL for requesting presigned Cloudflare R2 PUT URLs.
 */
export function buildR2UploadFunctionUrl(supabaseUrl: string): string {
  const trimmed = (supabaseUrl ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error(
      'Supabase não configurado. Defina VITE_SUPABASE_URL para enviar arquivos ao Cloudflare R2.'
    );
  }
  return `${trimmed}/functions/v1/r2-upload-url`;
}

/**
 * Pure, dependency-injected implementation of Cloudflare R2 direct upload via
 * the Supabase Edge Function `r2-upload-url`.
 *
 * 1. POST `${supabaseUrl}/functions/v1/r2-upload-url` with `{ filename, contentType, folder }`
 * 2. Validates `{ ok: true, uploadUrl, publicUrl }`
 * 3. PUT `fileOrBlob` directly to `uploadUrl` with exact `Content-Type: contentType`
 * 4. Returns `publicUrl`
 */
export async function uploadFileToR2WithDeps(
  fileOrBlob: Blob,
  filename: string,
  contentType: string,
  folder: R2UploadFolder,
  deps: R2UploadDeps
): Promise<string> {
  const cleanFilename = filename.trim().replace(/^\/+/, '');
  if (!cleanFilename) {
    throw new Error('Nome de arquivo inválido para upload no Cloudflare R2.');
  }

  const resolvedContentType = resolveUploadContentType(fileOrBlob, contentType);
  const edgeUrl = buildR2UploadFunctionUrl(deps.supabaseUrl);
  const fetchImpl = deps.fetchFn ?? fetch;

  const edgeHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const anonKey = (deps.supabaseAnonKey ?? '').trim();
  if (anonKey) {
    edgeHeaders.apikey = anonKey;
    edgeHeaders.Authorization = `Bearer ${anonKey}`;
  }

  const edgeRes = await fetchImpl(edgeUrl, {
    method: 'POST',
    headers: edgeHeaders,
    body: JSON.stringify({
      filename: cleanFilename,
      contentType: resolvedContentType,
      folder,
    }),
  });

  let payload: R2UploadUrlResponse | null = null;
  try {
    payload = (await edgeRes.json()) as R2UploadUrlResponse;
  } catch {
    payload = null;
  }

  if (!edgeRes.ok || !payload || payload.ok !== true) {
    const serverMessage =
      payload?.error?.trim() ||
      payload?.message?.trim() ||
      `Erro ao solicitar URL de upload no Cloudflare R2 (status ${edgeRes.status}).`;
    throw new Error(serverMessage);
  }

  const uploadUrl = payload.uploadUrl?.trim() ?? '';
  const publicUrl = payload.publicUrl?.trim() ?? '';

  if (!uploadUrl || !publicUrl) {
    throw new Error(
      'Resposta inválida da Edge Function r2-upload-url: uploadUrl ou publicUrl ausente.'
    );
  }

  // Send ONLY the signed Content-Type header to R2 presigned PUT (no Supabase auth headers)
  const putRes = await fetchImpl(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': resolvedContentType,
    },
    body: fileOrBlob,
  });

  if (!putRes.ok) {
    throw new Error(
      `Erro ao enviar arquivo para o Cloudflare R2: ${putRes.status}`
    );
  }

  return publicUrl;
}
