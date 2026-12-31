import { supabaseAnonKey, supabaseUrl } from './supabaseClient';
import {
  uploadFileToR2WithDeps,
  type R2UploadFolder,
} from '../utils/r2Upload';

export type { R2UploadFolder };

/**
 * Uploads a File or Blob (PDF, Page 1 cover image, custom cover, or MP3 narration)
 * directly to Cloudflare R2 using the secure Supabase Edge Function `r2-upload-url`.
 * No R2 secret keys are stored or exposed in the frontend.
 */
export async function uploadFileToR2(
  fileOrBlob: Blob,
  filename: string,
  contentType: string,
  folder: R2UploadFolder
): Promise<string> {
  return uploadFileToR2WithDeps(fileOrBlob, filename, contentType, folder, {
    supabaseUrl,
    supabaseAnonKey,
  });
}
