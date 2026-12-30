import type {
  AgeRange,
  CategoryItem,
  MediaType,
  PassSettings,
  PassState,
  Story,
  StudentAccess,
  StudentSession,
} from '../types/story';
import {
  createFreeModePass,
  escapeLikePattern,
  extractStoragePathFromPublicUrl,
  isValidEmail,
  normalizeCategoryName,
  slugifyFilename,
} from '../utils/accessRules';
import {
  buildAudioStoragePath,
  isValidAudioUrl,
} from '../utils/audioHelpers';
import {
  buildYouTubeThumbnailUrl,
  extractYouTubeVideoId,
  isYouTubeThumbnailUrl,
  normalizeMediaType,
  resolveStoryMediaType,
  validateCoverImageFile,
} from '../utils/youtubeHelpers';
import {
  DEFAULT_PASS_SETTINGS,
  normalizePassSettingsRow,
  validateAsaasUrl,
  type SupabaseSettingsRow,
} from '../utils/passSettings';
import {
  formatExpiresAtBR,
  isStudentPassValid,
} from '../utils/studentPass';
import {
  COMICS_BUCKET,
  getSupabaseClient,
  isSupabaseConfigured,
  requireSupabaseClient,
} from './supabaseClient';

/**
 * Storage Service Layer — Shino Stories (Supabase)
 * =====================================================================
 * Conectado diretamente ao Supabase:
 *  - Bucket Storage público: "comics" (PDFs + capas da Página 1 + áudios MP3 em audios/)
 *  - Tabela "categories": id, name, created_at
 *  - Tabela "stories": id, title, category, age_range, is_free, pdf_url, cover_url, audio_url, page_count, created_at
 *  - Tabela "students": id, email, name, has_pass, created_at
 */

export interface UploadStoryInput {
  title: string;
  category: string;
  ageRange: AgeRange;
  isFree: boolean;
  pageCount?: number;
  pdfFile?: File | null;
  coverBlob?: Blob | null;
  audioFile?: File | null;
  videoUrl?: string | null;
  coverFile?: File | null;
}

export interface UploadVideoStoryInput {
  title: string;
  category: string;
  ageRange: AgeRange;
  isFree: boolean;
  videoUrl: string;
  coverFile?: File | null;
}

export interface UpdateStoryInput {
  title: string;
  category: string;
  ageRange: AgeRange;
  isFree: boolean;
  mediaType?: MediaType;
  pdfFile?: File | null;
  coverBlob?: Blob | null;
  pageCount?: number;
  videoUrl?: string | null;
  removeVideo?: boolean;
  coverFile?: File | null;
  useYoutubeThumbnail?: boolean;
  audioFile?: File | null;
  removeAudio?: boolean;
}

export interface UpdatePassSettingsInput {
  price: number;
  durationMonths: number;
  asaasUrl: string | null;
  promoBadge: string;
}

export type StudentLoginResult =
  | { status: 'ok'; session: StudentSession }
  | { status: 'no_pass'; student: StudentAccess }
  | { status: 'expired'; student: StudentAccess; expiredDateBR: string }
  | { status: 'not_found' }
  | { status: 'error'; message: string };

interface StoryRow {
  id: string;
  title: string;
  category: string;
  age_range: string | null;
  is_free: boolean | null;
  media_type?: string | null;
  pdf_url: string | null;
  video_url?: string | null;
  cover_url: string | null;
  audio_url?: string | null;
  page_count: number | null;
  created_at: string | null;
}

const STORY_SELECT_FULL =
  'id, title, category, age_range, is_free, media_type, pdf_url, video_url, cover_url, audio_url, page_count, created_at';
const STORY_SELECT_WITH_AUDIO =
  'id, title, category, age_range, is_free, pdf_url, cover_url, audio_url, page_count, created_at';
const STORY_SELECT_LEGACY =
  'id, title, category, age_range, is_free, pdf_url, cover_url, page_count, created_at';

const STUDENT_SELECT_WITH_EXPIRES =
  'id, email, name, has_pass, expires_at, created_at';
const STUDENT_SELECT_LEGACY = 'id, email, name, has_pass, created_at';

function isMissingAudioColumnError(error: { message?: string } | null): boolean {
  const msg = (error?.message ?? '').toLowerCase();
  return msg.includes('audio_url') && (msg.includes('column') || msg.includes('schema'));
}

function isMissingVideoColumnsError(error: { message?: string } | null): boolean {
  const msg = (error?.message ?? '').toLowerCase();
  return (
    (msg.includes('media_type') || msg.includes('video_url')) &&
    (msg.includes('column') || msg.includes('schema'))
  );
}

function isMissingExpiresColumnError(error: { message?: string } | null): boolean {
  const msg = (error?.message ?? '').toLowerCase();
  return msg.includes('expires_at') && (msg.includes('column') || msg.includes('schema'));
}

function getCoverFileExtension(file: File): { ext: string; contentType: string } {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.png') || file.type === 'image/png') {
    return { ext: 'png', contentType: 'image/png' };
  }
  if (lower.endsWith('.webp') || file.type === 'image/webp') {
    return { ext: 'webp', contentType: 'image/webp' };
  }
  if (lower.endsWith('.gif') || file.type === 'image/gif') {
    return { ext: 'gif', contentType: 'image/gif' };
  }
  return { ext: 'jpg', contentType: 'image/jpeg' };
}

interface CategoryRow {
  id: string;
  name: string;
  created_at: string | null;
}

interface StudentRow {
  id: string;
  email: string;
  name: string | null;
  has_pass: boolean | null;
  expires_at?: string | null;
  created_at: string | null;
}

const PASS_STORAGE_KEY = 'shino_story_pass_state_v1';
const STUDENT_SESSION_KEY = 'shino_stories_student_session_v1';

function mapStoryRow(row: StoryRow): Story {
  const isFree = Boolean(row.is_free);
  const ageRange: AgeRange =
    row.age_range === '8-10 anos' ? '8-10 anos' : '5-7 anos';
  const cleanPdfUrl = row.pdf_url?.trim() ?? '';
  const cleanVideoUrl = row.video_url?.trim() || null;
  const hasPdf = Boolean(cleanPdfUrl);
  const hasVideo = Boolean(extractYouTubeVideoId(cleanVideoUrl));
  const mediaType: MediaType =
    hasPdf || hasVideo
      ? resolveStoryMediaType(hasPdf, hasVideo)
      : normalizeMediaType(row.media_type);
  const fallbackThumb = buildYouTubeThumbnailUrl(cleanVideoUrl) ?? '';
  return {
    id: String(row.id),
    title: row.title,
    category: row.category,
    ageRange,
    isFree,
    accessType: isFree ? 'gratis' : 'exclusivo',
    mediaType,
    pdfUrl: cleanPdfUrl,
    videoUrl: cleanVideoUrl,
    coverUrl: row.cover_url?.trim() || fallbackThumb,
    audioUrl: isValidAudioUrl(row.audio_url) ? row.audio_url!.trim() : null,
    pageCount: Math.max(1, Number(row.page_count) || 1),
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}

function mapCategoryRow(row: CategoryRow): CategoryItem {
  return {
    id: String(row.id),
    name: row.name,
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}

function mapStudentRow(row: StudentRow): StudentAccess {
  return {
    id: String(row.id),
    email: row.email,
    name: row.name?.trim() || '',
    hasPass: Boolean(row.has_pass),
    expiresAt: row.expires_at ?? null,
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}

export interface IStorageService {
  isConfigured(): boolean;

  // Stories & Supabase Storage ("comics" bucket)
  loadStories(): Promise<Story[]>;
  uploadPdfStory(input: UploadStoryInput): Promise<Story>;
  uploadVideoStory(input: UploadVideoStoryInput): Promise<Story>;
  updateStory(story: Story, input: UpdateStoryInput): Promise<Story>;
  updateStoryAccess(storyId: string, isFree: boolean): Promise<Story>;
  deleteStory(story: Story): Promise<void>;

  // Dynamic Categories ("categories" table)
  loadCategories(): Promise<CategoryItem[]>;
  addCategory(name: string): Promise<CategoryItem>;
  renameCategory(
    categoryId: string,
    newName: string
  ): Promise<{ updatedCategory: CategoryItem; oldName: string } | null>;
  deleteCategory(categoryId: string): Promise<void>;

  // Students ("students" table) & Student Email Login Session
  loadStudents(): Promise<StudentAccess[]>;
  addStudent(
    email: string,
    name: string,
    hasPass: boolean,
    expiresAt?: string | null
  ): Promise<StudentAccess>;
  updateStudentPass(studentId: string, hasPass: boolean): Promise<StudentAccess>;
  updateStudentExpiresAt(
    studentId: string,
    expiresAt: string | null
  ): Promise<StudentAccess>;
  renewStudentPass(
    studentId: string,
    newExpiresAt: string
  ): Promise<StudentAccess>;
  deleteStudent(studentId: string): Promise<void>;
  loginStudentByEmail(email: string): Promise<StudentLoginResult>;
  verifyStudentSession(session: StudentSession): Promise<StudentSession | null>;

  // Pass Settings ("settings" table, row id = 1)
  loadSettings(): Promise<PassSettings>;
  saveSettings(input: UpdatePassSettingsInput): Promise<PassSettings>;

  // Browser session helpers (localStorage)
  loadStudentSession(): StudentSession | null;
  saveStudentSession(session: StudentSession): void;
  clearStudentSession(): void;

  // Local Pix Pass preview state
  loadPassState(): PassState;
  savePassState(pass: PassState): void;
}

export const storageService: IStorageService = {
  isConfigured(): boolean {
    return isSupabaseConfigured;
  },

  async loadStories(): Promise<Story[]> {
    const supabase = getSupabaseClient();
    if (!supabase) return [];

    const full = await supabase
      .from('stories')
      .select(STORY_SELECT_FULL)
      .order('created_at', { ascending: true });

    if (!full.error) {
      return ((full.data ?? []) as StoryRow[]).map(mapStoryRow);
    }

    if (
      isMissingVideoColumnsError(full.error) ||
      isMissingAudioColumnError(full.error)
    ) {
      const withAudio = await supabase
        .from('stories')
        .select(STORY_SELECT_WITH_AUDIO)
        .order('created_at', { ascending: true });

      if (!withAudio.error) {
        return ((withAudio.data ?? []) as StoryRow[]).map(mapStoryRow);
      }

      if (isMissingAudioColumnError(withAudio.error)) {
        const legacy = await supabase
          .from('stories')
          .select(STORY_SELECT_LEGACY)
          .order('created_at', { ascending: true });
        if (legacy.error) {
          throw new Error(`Erro ao carregar histórias: ${legacy.error.message}`);
        }
        return ((legacy.data ?? []) as StoryRow[]).map(mapStoryRow);
      }

      throw new Error(`Erro ao carregar histórias: ${withAudio.error.message}`);
    }

    throw new Error(`Erro ao carregar histórias: ${full.error.message}`);
  },

  async uploadPdfStory(input: UploadStoryInput): Promise<Story> {
    const supabase = requireSupabaseClient();
    const hasPdf = Boolean(input.pdfFile);
    const trimmedVideoUrl = input.videoUrl?.trim() ?? '';
    const videoId = trimmedVideoUrl
      ? extractYouTubeVideoId(trimmedVideoUrl)
      : null;

    if (trimmedVideoUrl && !videoId) {
      throw new Error(
        'Link do YouTube inválido. Cole um link válido do YouTube (ex.: youtube.com/watch?v=... ou youtu.be/...).'
      );
    }

    const hasVideo = Boolean(videoId);
    if (!hasPdf && !hasVideo) {
      throw new Error(
        'Envie um arquivo PDF do gibi ou informe um link de vídeo do YouTube (ou ambos).'
      );
    }

    const slug = slugifyFilename(input.title);
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const uploadedPaths: string[] = [];

    let pdfPublicUrl: string | null = null;
    let coverPublicUrl = '';
    let audioPublicUrl: string | null = null;

    try {
      // 1. Optional PDF upload
      if (input.pdfFile) {
        const pdfPath = `pdfs/${slug}-${stamp}.pdf`;
        const { error: pdfUploadError } = await supabase.storage
          .from(COMICS_BUCKET)
          .upload(pdfPath, input.pdfFile, {
            contentType: 'application/pdf',
            cacheControl: '3600',
            upsert: false,
          });

        if (pdfUploadError) {
          throw new Error(
            `Erro ao enviar o PDF para o Storage (${COMICS_BUCKET}): ${pdfUploadError.message}`
          );
        }
        uploadedPaths.push(pdfPath);
        const { data: pdfUrlData } = supabase.storage
          .from(COMICS_BUCKET)
          .getPublicUrl(pdfPath);
        pdfPublicUrl = pdfUrlData.publicUrl;
      }

      // 2. Cover priority: custom coverFile > PDF Page 1 coverBlob > automatic YouTube thumbnail
      if (input.coverFile) {
        const validationErr = validateCoverImageFile(input.coverFile);
        if (validationErr) {
          throw new Error(validationErr);
        }
        const { ext, contentType } = getCoverFileExtension(input.coverFile);
        const customCoverPath = `covers/${slug}-${stamp}.${ext}`;
        const { error: coverUploadError } = await supabase.storage
          .from(COMICS_BUCKET)
          .upload(customCoverPath, input.coverFile, {
            contentType,
            cacheControl: '3600',
            upsert: false,
          });

        if (coverUploadError) {
          throw new Error(
            `Erro ao enviar a capa para o Storage (${COMICS_BUCKET}): ${coverUploadError.message}`
          );
        }
        uploadedPaths.push(customCoverPath);
        const { data: coverUrlData } = supabase.storage
          .from(COMICS_BUCKET)
          .getPublicUrl(customCoverPath);
        coverPublicUrl = coverUrlData.publicUrl;
      } else if (input.coverBlob) {
        const coverPath = `covers/${slug}-${stamp}.jpg`;
        const { error: coverUploadError } = await supabase.storage
          .from(COMICS_BUCKET)
          .upload(coverPath, input.coverBlob, {
            contentType: 'image/jpeg',
            cacheControl: '3600',
            upsert: false,
          });

        if (coverUploadError) {
          throw new Error(
            `Erro ao enviar a capa para o Storage (${COMICS_BUCKET}): ${coverUploadError.message}`
          );
        }
        uploadedPaths.push(coverPath);
        const { data: coverUrlData } = supabase.storage
          .from(COMICS_BUCKET)
          .getPublicUrl(coverPath);
        coverPublicUrl = coverUrlData.publicUrl;
      } else if (videoId) {
        coverPublicUrl =
          buildYouTubeThumbnailUrl(videoId) ??
          `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
      }

      // 3. Optional MP3 narration audio upload to "comics" bucket (folder audios/)
      if (input.audioFile) {
        const audioPath = buildAudioStoragePath(input.title, stamp);
        const { error: audioUploadError } = await supabase.storage
          .from(COMICS_BUCKET)
          .upload(audioPath, input.audioFile, {
            contentType: 'audio/mpeg',
            cacheControl: '3600',
            upsert: false,
          });

        if (audioUploadError) {
          throw new Error(
            `Erro ao enviar o áudio MP3 para o Storage (${COMICS_BUCKET}/audios): ${audioUploadError.message}`
          );
        }
        uploadedPaths.push(audioPath);

        const { data: audioUrlData } = supabase.storage
          .from(COMICS_BUCKET)
          .getPublicUrl(audioPath);
        audioPublicUrl = audioUrlData.publicUrl;
      }
    } catch (uploadErr) {
      if (uploadedPaths.length > 0) {
        await supabase.storage
          .from(COMICS_BUCKET)
          .remove(uploadedPaths)
          .catch(() => undefined);
      }
      throw uploadErr;
    }

    const resolvedMediaType = resolveStoryMediaType(hasPdf, hasVideo);
    const resolvedPageCount = hasPdf
      ? Math.max(1, Number(input.pageCount) || 1)
      : 1;

    const basePayload = {
      title: input.title.trim(),
      category: input.category,
      age_range: input.ageRange,
      is_free: input.isFree,
      pdf_url: pdfPublicUrl,
      cover_url: coverPublicUrl,
      page_count: resolvedPageCount,
    };

    // 4. Insert metadata row into "stories" table (supports PDF-only, Video-only, or PDF + MP3 + Video)
    let insertResult = await supabase
      .from('stories')
      .insert({
        ...basePayload,
        media_type: resolvedMediaType,
        video_url: hasVideo ? trimmedVideoUrl : null,
        audio_url: audioPublicUrl,
      })
      .select(STORY_SELECT_FULL)
      .single();

    if (
      insertResult.error &&
      isMissingVideoColumnsError(insertResult.error) &&
      !hasVideo
    ) {
      insertResult = await supabase
        .from('stories')
        .insert({
          ...basePayload,
          audio_url: audioPublicUrl,
        })
        .select(STORY_SELECT_WITH_AUDIO)
        .single();
    }

    if (
      insertResult.error &&
      isMissingAudioColumnError(insertResult.error) &&
      !audioPublicUrl &&
      !hasVideo
    ) {
      insertResult = await supabase
        .from('stories')
        .insert(basePayload)
        .select(STORY_SELECT_LEGACY)
        .single();
    }

    if (insertResult.error || !insertResult.data) {
      if (uploadedPaths.length > 0) {
        await supabase.storage
          .from(COMICS_BUCKET)
          .remove(uploadedPaths)
          .catch(() => undefined);
      }
      if (isMissingVideoColumnsError(insertResult.error)) {
        throw new Error(
          'As colunas "media_type" e "video_url" ainda não existem na tabela "stories" do Supabase.'
        );
      }
      if (isMissingAudioColumnError(insertResult.error)) {
        throw new Error(
          'A coluna opcional "audio_url" (text) ainda não existe na tabela "stories" do Supabase. Adicione a coluna no Supabase para salvar narrações em MP3.'
        );
      }
      throw new Error(
        `Erro ao salvar história na tabela stories: ${
          insertResult.error?.message ?? 'resposta vazia'
        }`
      );
    }

    return mapStoryRow(insertResult.data as StoryRow);
  },

  async uploadVideoStory(input: UploadVideoStoryInput): Promise<Story> {
    const supabase = requireSupabaseClient();
    const cleanVideoUrl = input.videoUrl.trim();
    const videoId = extractYouTubeVideoId(cleanVideoUrl);
    if (!videoId) {
      throw new Error(
        'Link do YouTube inválido. Cole um link válido do YouTube (ex.: youtube.com/watch?v=... ou youtu.be/...).'
      );
    }

    let uploadedCoverPath: string | null = null;
    let coverPublicUrl =
      buildYouTubeThumbnailUrl(videoId) ??
      `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;

    // Upload optional custom cover image to public "comics" bucket
    if (input.coverFile) {
      const validationErr = validateCoverImageFile(input.coverFile);
      if (validationErr) {
        throw new Error(validationErr);
      }
      const slug = slugifyFilename(input.title);
      const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const { ext, contentType } = getCoverFileExtension(input.coverFile);
      uploadedCoverPath = `covers/${slug}-${stamp}.${ext}`;

      const { error: coverUploadError } = await supabase.storage
        .from(COMICS_BUCKET)
        .upload(uploadedCoverPath, input.coverFile, {
          contentType,
          cacheControl: '3600',
          upsert: false,
        });

      if (coverUploadError) {
        throw new Error(
          `Erro ao enviar a capa do vídeo para o Storage (${COMICS_BUCKET}): ${coverUploadError.message}`
        );
      }

      const { data: coverUrlData } = supabase.storage
        .from(COMICS_BUCKET)
        .getPublicUrl(uploadedCoverPath);
      coverPublicUrl = coverUrlData.publicUrl;
    }

    const insertResult = await supabase
      .from('stories')
      .insert({
        title: input.title.trim(),
        category: input.category,
        age_range: input.ageRange,
        is_free: input.isFree,
        media_type: 'video',
        video_url: cleanVideoUrl,
        pdf_url: null,
        audio_url: null,
        cover_url: coverPublicUrl,
        page_count: 1,
      })
      .select(STORY_SELECT_FULL)
      .single();

    if (insertResult.error || !insertResult.data) {
      if (uploadedCoverPath) {
        await supabase.storage
          .from(COMICS_BUCKET)
          .remove([uploadedCoverPath])
          .catch(() => undefined);
      }
      if (isMissingVideoColumnsError(insertResult.error)) {
        throw new Error(
          'As colunas "media_type" e "video_url" ainda não existem na tabela "stories" do Supabase.'
        );
      }
      throw new Error(
        `Erro ao salvar vídeo na tabela stories: ${
          insertResult.error?.message ?? 'resposta vazia'
        }`
      );
    }

    return mapStoryRow(insertResult.data as StoryRow);
  },

  async updateStory(story: Story, input: UpdateStoryInput): Promise<Story> {
    const supabase = requireSupabaseClient();

    const existingPdfUrl = story.pdfUrl?.trim() || null;
    const existingVideoUrl = story.videoUrl?.trim() || null;
    const existingAudioUrl = story.audioUrl?.trim() || null;

    // Resolve final video_url without ever erasing existing PDF or audio
    let nextVideoUrl: string | null = existingVideoUrl;
    if (input.removeVideo) {
      nextVideoUrl = null;
    } else if (input.videoUrl !== undefined) {
      const trimmed = (input.videoUrl ?? '').trim();
      if (trimmed) {
        const videoId = extractYouTubeVideoId(trimmed);
        if (!videoId) {
          throw new Error(
            'Link do YouTube inválido. Cole um link válido do YouTube (ex.: youtube.com/watch?v=... ou youtu.be/...).'
          );
        }
        nextVideoUrl = trimmed;
      } else {
        // Empty text box preserves existing video unless Admin explicitly clicked "Remover vídeo"
        nextVideoUrl = existingVideoUrl;
      }
    }

    const finalHasPdf = Boolean(input.pdfFile || existingPdfUrl);
    const finalVideoId = extractYouTubeVideoId(nextVideoUrl);
    const finalHasVideo = Boolean(finalVideoId);

    if (!finalHasPdf && !finalHasVideo) {
      throw new Error(
        'A história precisa ter pelo menos um arquivo PDF ou um link de vídeo do YouTube.'
      );
    }

    const resolvedMediaType = resolveStoryMediaType(finalHasPdf, finalHasVideo);

    const slug = slugifyFilename(input.title || story.title);
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    let newPdfPath: string | null = null;
    let newAudioPath: string | null = null;
    let newCoverPath: string | null = null;

    let nextPdfUrl: string | undefined = undefined;
    let nextPageCount: number | undefined = undefined;
    let nextAudioUrl: string | null | undefined = undefined;
    let nextCoverUrl: string | undefined = undefined;

    const oldPdfPath = extractStoragePathFromPublicUrl(
      existingPdfUrl,
      COMICS_BUCKET
    );
    const oldAudioPath = extractStoragePathFromPublicUrl(
      existingAudioUrl,
      COMICS_BUCKET
    );
    const oldCoverPath = extractStoragePathFromPublicUrl(
      story.coverUrl,
      COMICS_BUCKET
    );

    const uploadedRollbackPaths: string[] = [];

    try {
      // 1. Optional new/replacement PDF upload
      if (input.pdfFile) {
        newPdfPath = `pdfs/${slug}-${stamp}.pdf`;
        const { error: pdfUploadError } = await supabase.storage
          .from(COMICS_BUCKET)
          .upload(newPdfPath, input.pdfFile, {
            contentType: 'application/pdf',
            cacheControl: '3600',
            upsert: false,
          });
        if (pdfUploadError) {
          throw new Error(
            `Erro ao enviar o novo PDF para o Storage (${COMICS_BUCKET}): ${pdfUploadError.message}`
          );
        }
        uploadedRollbackPaths.push(newPdfPath);
        const { data: pdfUrlData } = supabase.storage
          .from(COMICS_BUCKET)
          .getPublicUrl(newPdfPath);
        nextPdfUrl = pdfUrlData.publicUrl;
        if (input.pageCount && input.pageCount > 0) {
          nextPageCount = input.pageCount;
        }
      }

      // 2. Optional cover update (custom image > new PDF Page 1 cover > YouTube thumbnail fallback)
      if (input.coverFile) {
        const validationErr = validateCoverImageFile(input.coverFile);
        if (validationErr) {
          throw new Error(validationErr);
        }
        const { ext, contentType } = getCoverFileExtension(input.coverFile);
        newCoverPath = `covers/${slug}-${stamp}.${ext}`;
        const { error: coverUploadError } = await supabase.storage
          .from(COMICS_BUCKET)
          .upload(newCoverPath, input.coverFile, {
            contentType,
            cacheControl: '3600',
            upsert: false,
          });
        if (coverUploadError) {
          throw new Error(
            `Erro ao enviar a capa para o Storage (${COMICS_BUCKET}): ${coverUploadError.message}`
          );
        }
        uploadedRollbackPaths.push(newCoverPath);
        const { data: coverUrlData } = supabase.storage
          .from(COMICS_BUCKET)
          .getPublicUrl(newCoverPath);
        nextCoverUrl = coverUrlData.publicUrl;
      } else if (input.coverBlob) {
        newCoverPath = `covers/${slug}-${stamp}.jpg`;
        const { error: coverUploadError } = await supabase.storage
          .from(COMICS_BUCKET)
          .upload(newCoverPath, input.coverBlob, {
            contentType: 'image/jpeg',
            cacheControl: '3600',
            upsert: false,
          });
        if (coverUploadError) {
          throw new Error(
            `Erro ao enviar a capa do PDF para o Storage (${COMICS_BUCKET}): ${coverUploadError.message}`
          );
        }
        uploadedRollbackPaths.push(newCoverPath);
        const { data: coverUrlData } = supabase.storage
          .from(COMICS_BUCKET)
          .getPublicUrl(newCoverPath);
        nextCoverUrl = coverUrlData.publicUrl;
      } else if (
        finalVideoId &&
        (input.useYoutubeThumbnail ||
          !story.coverUrl ||
          (!finalHasPdf && isYouTubeThumbnailUrl(story.coverUrl)))
      ) {
        nextCoverUrl =
          buildYouTubeThumbnailUrl(finalVideoId) ??
          `https://img.youtube.com/vi/${finalVideoId}/hqdefault.jpg`;
      }

      // 3. Optional MP3 audio update or explicit removal (never cleared when editing video!)
      if (input.audioFile) {
        newAudioPath = buildAudioStoragePath(input.title || story.title, stamp);
        const { error: audioUploadError } = await supabase.storage
          .from(COMICS_BUCKET)
          .upload(newAudioPath, input.audioFile, {
            contentType: 'audio/mpeg',
            cacheControl: '3600',
            upsert: false,
          });
        if (audioUploadError) {
          throw new Error(
            `Erro ao enviar o áudio MP3 para o Storage (${COMICS_BUCKET}/audios): ${audioUploadError.message}`
          );
        }
        uploadedRollbackPaths.push(newAudioPath);
        const { data: audioUrlData } = supabase.storage
          .from(COMICS_BUCKET)
          .getPublicUrl(newAudioPath);
        nextAudioUrl = audioUrlData.publicUrl;
      } else if (input.removeAudio) {
        nextAudioUrl = null;
      }
    } catch (uploadErr) {
      if (uploadedRollbackPaths.length > 0) {
        await supabase.storage
          .from(COMICS_BUCKET)
          .remove(uploadedRollbackPaths)
          .catch(() => undefined);
      }
      throw uploadErr;
    }

    const updatePayload: Record<string, unknown> = {
      title: input.title.trim(),
      category: input.category,
      age_range: input.ageRange,
      is_free: input.isFree,
      media_type: resolvedMediaType,
      video_url: nextVideoUrl,
    };

    if (nextPdfUrl !== undefined) {
      updatePayload.pdf_url = nextPdfUrl;
    }
    if (nextPageCount !== undefined) {
      updatePayload.page_count = nextPageCount;
    }
    if (nextCoverUrl !== undefined) {
      updatePayload.cover_url = nextCoverUrl;
    }
    if (nextAudioUrl !== undefined) {
      updatePayload.audio_url = nextAudioUrl;
    }

    let updateResult = await supabase
      .from('stories')
      .update(updatePayload)
      .eq('id', story.id)
      .select(STORY_SELECT_FULL)
      .single();

    if (
      updateResult.error &&
      isMissingVideoColumnsError(updateResult.error) &&
      !finalHasVideo
    ) {
      const { media_type: _mt, video_url: _vu, ...pdfOnlyPayload } =
        updatePayload;
      updateResult = await supabase
        .from('stories')
        .update(pdfOnlyPayload)
        .eq('id', story.id)
        .select(STORY_SELECT_WITH_AUDIO)
        .single();
    }

    if (
      updateResult.error &&
      isMissingAudioColumnError(updateResult.error) &&
      nextAudioUrl === undefined &&
      !finalHasVideo
    ) {
      const {
        media_type: _mt,
        video_url: _vu,
        audio_url: _au,
        ...legacyBase
      } = updatePayload;
      updateResult = await supabase
        .from('stories')
        .update(legacyBase)
        .eq('id', story.id)
        .select(STORY_SELECT_LEGACY)
        .single();
    }

    if (updateResult.error || !updateResult.data) {
      if (uploadedRollbackPaths.length > 0) {
        await supabase.storage
          .from(COMICS_BUCKET)
          .remove(uploadedRollbackPaths)
          .catch(() => undefined);
      }
      if (isMissingVideoColumnsError(updateResult.error)) {
        throw new Error(
          'As colunas "media_type" e "video_url" ainda não existem na tabela "stories" do Supabase.'
        );
      }
      if (isMissingAudioColumnError(updateResult.error)) {
        throw new Error(
          'A coluna opcional "audio_url" (text) ainda não existe na tabela "stories" do Supabase. Adicione a coluna no Supabase para salvar narrações em MP3.'
        );
      }
      throw new Error(
        `Erro ao atualizar história: ${
          updateResult.error?.message ?? 'registro não encontrado'
        }`
      );
    }

    // Remove ONLY replaced or explicitly deleted files from Storage (best-effort)
    const cleanupPaths: string[] = [];
    if (oldPdfPath && newPdfPath) {
      cleanupPaths.push(oldPdfPath);
    }
    if (oldAudioPath && (newAudioPath || input.removeAudio)) {
      cleanupPaths.push(oldAudioPath);
    }
    if (oldCoverPath && (newCoverPath || input.useYoutubeThumbnail)) {
      cleanupPaths.push(oldCoverPath);
    }
    if (cleanupPaths.length > 0) {
      await supabase.storage
        .from(COMICS_BUCKET)
        .remove(cleanupPaths)
        .catch(() => undefined);
    }

    return mapStoryRow(updateResult.data as StoryRow);
  },

  async updateStoryAccess(storyId: string, isFree: boolean): Promise<Story> {
    const supabase = requireSupabaseClient();
    let result = await supabase
      .from('stories')
      .update({ is_free: isFree })
      .eq('id', storyId)
      .select(STORY_SELECT_FULL)
      .single();

    if (result.error && isMissingVideoColumnsError(result.error)) {
      result = await supabase
        .from('stories')
        .update({ is_free: isFree })
        .eq('id', storyId)
        .select(STORY_SELECT_WITH_AUDIO)
        .single();
    }

    if (result.error && isMissingAudioColumnError(result.error)) {
      result = await supabase
        .from('stories')
        .update({ is_free: isFree })
        .eq('id', storyId)
        .select(STORY_SELECT_LEGACY)
        .single();
    }

    if (result.error || !result.data) {
      throw new Error(
        `Erro ao atualizar tipo de acesso da história: ${
          result.error?.message ?? 'registro não encontrado'
        }`
      );
    }

    return mapStoryRow(result.data as StoryRow);
  },

  async deleteStory(story: Story): Promise<void> {
    const supabase = requireSupabaseClient();

    // 1. Delete from "stories" table
    const { error: deleteRowError } = await supabase
      .from('stories')
      .delete()
      .eq('id', story.id);

    if (deleteRowError) {
      throw new Error(
        `Erro ao excluir história do banco: ${deleteRowError.message}`
      );
    }

    // 2. Remove associated PDF, cover image, and optional MP3 audio from "comics" bucket
    const pathsToRemove = [
      extractStoragePathFromPublicUrl(story.pdfUrl, COMICS_BUCKET),
      extractStoragePathFromPublicUrl(story.coverUrl, COMICS_BUCKET),
      extractStoragePathFromPublicUrl(story.audioUrl, COMICS_BUCKET),
    ].filter((p): p is string => Boolean(p));

    if (pathsToRemove.length > 0) {
      const { error: storageError } = await supabase.storage
        .from(COMICS_BUCKET)
        .remove(pathsToRemove);

      if (storageError) {
        throw new Error(
          `História removida do banco, mas houve erro ao limpar arquivos no Storage: ${storageError.message}`
        );
      }
    }
  },

  async loadCategories(): Promise<CategoryItem[]> {
    const supabase = getSupabaseClient();
    if (!supabase) return [];

    const { data, error } = await supabase
      .from('categories')
      .select('id, name, created_at')
      .order('created_at', { ascending: true });

    if (error) {
      throw new Error(`Erro ao carregar categorias: ${error.message}`);
    }

    return ((data ?? []) as CategoryRow[]).map(mapCategoryRow);
  },

  async addCategory(name: string): Promise<CategoryItem> {
    const supabase = requireSupabaseClient();
    const cleanName = normalizeCategoryName(name);

    const { data, error } = await supabase
      .from('categories')
      .insert({ name: cleanName })
      .select('id, name, created_at')
      .single();

    if (error || !data) {
      throw new Error(
        `Erro ao adicionar categoria: ${error?.message ?? 'resposta vazia'}`
      );
    }

    return mapCategoryRow(data as CategoryRow);
  },

  async renameCategory(
    categoryId: string,
    newName: string
  ): Promise<{ updatedCategory: CategoryItem; oldName: string } | null> {
    const supabase = requireSupabaseClient();
    const cleanName = normalizeCategoryName(newName);

    const { data: existing, error: fetchError } = await supabase
      .from('categories')
      .select('id, name, created_at')
      .eq('id', categoryId)
      .maybeSingle();

    if (fetchError) {
      throw new Error(`Erro ao localizar categoria: ${fetchError.message}`);
    }
    if (!existing) return null;

    const oldName = (existing as CategoryRow).name;

    const { data: updated, error: updateError } = await supabase
      .from('categories')
      .update({ name: cleanName })
      .eq('id', categoryId)
      .select('id, name, created_at')
      .single();

    if (updateError || !updated) {
      throw new Error(
        `Erro ao renomear categoria: ${updateError?.message ?? 'resposta vazia'}`
      );
    }

    // Propagate rename to linked stories in "stories" table
    if (oldName !== cleanName) {
      const { error: storiesError } = await supabase
        .from('stories')
        .update({ category: cleanName })
        .eq('category', oldName);

      if (storiesError) {
        throw new Error(
          `Categoria renomeada, mas falhou ao atualizar histórias vinculadas: ${storiesError.message}`
        );
      }
    }

    return {
      updatedCategory: mapCategoryRow(updated as CategoryRow),
      oldName,
    };
  },

  async deleteCategory(categoryId: string): Promise<void> {
    const supabase = requireSupabaseClient();
    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('id', categoryId);

    if (error) {
      throw new Error(`Erro ao excluir categoria: ${error.message}`);
    }
  },

  async loadStudents(): Promise<StudentAccess[]> {
    const supabase = getSupabaseClient();
    if (!supabase) return [];

    const first = await supabase
      .from('students')
      .select(STUDENT_SELECT_WITH_EXPIRES)
      .order('created_at', { ascending: false });

    if (first.error && isMissingExpiresColumnError(first.error)) {
      const legacy = await supabase
        .from('students')
        .select(STUDENT_SELECT_LEGACY)
        .order('created_at', { ascending: false });
      if (legacy.error) {
        throw new Error(`Erro ao carregar alunos: ${legacy.error.message}`);
      }
      return ((legacy.data ?? []) as StudentRow[]).map(mapStudentRow);
    }

    if (first.error) {
      throw new Error(`Erro ao carregar alunos: ${first.error.message}`);
    }

    return ((first.data ?? []) as StudentRow[]).map(mapStudentRow);
  },

  async addStudent(
    email: string,
    name: string,
    hasPass: boolean,
    expiresAt: string | null = null
  ): Promise<StudentAccess> {
    const supabase = requireSupabaseClient();
    const normalizedEmail = email.trim().toLowerCase();
    const cleanName = name.trim();

    const first = await supabase
      .from('students')
      .insert({
        email: normalizedEmail,
        name: cleanName,
        has_pass: hasPass,
        expires_at: expiresAt,
      })
      .select(STUDENT_SELECT_WITH_EXPIRES)
      .single();

    if (first.error && isMissingExpiresColumnError(first.error)) {
      throw new Error(
        'A coluna "expires_at" ainda não existe na tabela "students" do Supabase. Adicione a coluna expires_at (timestamptz, nullable) para salvar a validade.'
      );
    }

    if (first.error || !first.data) {
      throw new Error(
        `Erro ao cadastrar aluno: ${first.error?.message ?? 'resposta vazia'}`
      );
    }

    return mapStudentRow(first.data as StudentRow);
  },

  async updateStudentPass(
    studentId: string,
    hasPass: boolean
  ): Promise<StudentAccess> {
    const supabase = requireSupabaseClient();
    const first = await supabase
      .from('students')
      .update({ has_pass: hasPass })
      .eq('id', studentId)
      .select(STUDENT_SELECT_WITH_EXPIRES)
      .single();

    if (first.error && isMissingExpiresColumnError(first.error)) {
      const legacy = await supabase
        .from('students')
        .update({ has_pass: hasPass })
        .eq('id', studentId)
        .select(STUDENT_SELECT_LEGACY)
        .single();
      if (legacy.error || !legacy.data) {
        throw new Error(
          `Erro ao atualizar passe do aluno: ${
            legacy.error?.message ?? 'registro não encontrado'
          }`
        );
      }
      return mapStudentRow(legacy.data as StudentRow);
    }

    if (first.error || !first.data) {
      throw new Error(
        `Erro ao atualizar passe do aluno: ${
          first.error?.message ?? 'registro não encontrado'
        }`
      );
    }

    return mapStudentRow(first.data as StudentRow);
  },

  async updateStudentExpiresAt(
    studentId: string,
    expiresAt: string | null
  ): Promise<StudentAccess> {
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase
      .from('students')
      .update({ expires_at: expiresAt })
      .eq('id', studentId)
      .select(STUDENT_SELECT_WITH_EXPIRES)
      .single();

    if (error || !data) {
      throw new Error(
        `Erro ao atualizar validade do aluno: ${
          error?.message ?? 'registro não encontrado'
        }`
      );
    }

    return mapStudentRow(data as StudentRow);
  },

  async renewStudentPass(
    studentId: string,
    newExpiresAt: string
  ): Promise<StudentAccess> {
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase
      .from('students')
      .update({ has_pass: true, expires_at: newExpiresAt })
      .eq('id', studentId)
      .select(STUDENT_SELECT_WITH_EXPIRES)
      .single();

    if (error || !data) {
      throw new Error(
        `Erro ao renovar passe do aluno: ${
          error?.message ?? 'registro não encontrado'
        }`
      );
    }

    return mapStudentRow(data as StudentRow);
  },

  async deleteStudent(studentId: string): Promise<void> {
    const supabase = requireSupabaseClient();
    const { error } = await supabase
      .from('students')
      .delete()
      .eq('id', studentId);

    if (error) {
      throw new Error(`Erro ao remover aluno: ${error.message}`);
    }
  },

  async loginStudentByEmail(rawEmail: string): Promise<StudentLoginResult> {
    const normalizedEmail = rawEmail.trim().toLowerCase();
    if (!isValidEmail(normalizedEmail)) {
      return {
        status: 'error',
        message: 'Digite um endereço de e-mail válido.',
      };
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      return {
        status: 'error',
        message:
          'Conexão com o banco de dados não configurada. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.',
      };
    }

    let queryRes = await supabase
      .from('students')
      .select(STUDENT_SELECT_WITH_EXPIRES)
      .ilike('email', escapeLikePattern(normalizedEmail))
      .limit(1)
      .maybeSingle();

    if (queryRes.error && isMissingExpiresColumnError(queryRes.error)) {
      queryRes = await supabase
        .from('students')
        .select(STUDENT_SELECT_LEGACY)
        .ilike('email', escapeLikePattern(normalizedEmail))
        .limit(1)
        .maybeSingle();
    }

    if (queryRes.error) {
      return {
        status: 'error',
        message: `Não foi possível verificar seu e-mail agora: ${queryRes.error.message}`,
      };
    }

    if (!queryRes.data) {
      return { status: 'not_found' };
    }

    const student = mapStudentRow(queryRes.data as StudentRow);
    if (!student.hasPass) {
      this.clearStudentSession();
      return { status: 'no_pass', student };
    }

    if (!isStudentPassValid(student)) {
      this.clearStudentSession();
      return {
        status: 'expired',
        student,
        expiredDateBR: formatExpiresAtBR(student.expiresAt),
      };
    }

    const session: StudentSession = {
      id: student.id,
      email: student.email,
      name: student.name,
      hasPass: true,
      expiresAt: student.expiresAt,
      loggedInAt: new Date().toISOString(),
    };
    this.saveStudentSession(session);
    return { status: 'ok', session };
  },

  async verifyStudentSession(
    session: StudentSession
  ): Promise<StudentSession | null> {
    const supabase = getSupabaseClient();
    if (!supabase) {
      if (!isStudentPassValid(session)) {
        this.clearStudentSession();
        return null;
      }
      return session;
    }

    try {
      let queryRes = await supabase
        .from('students')
        .select(STUDENT_SELECT_WITH_EXPIRES)
        .ilike('email', escapeLikePattern(session.email.trim().toLowerCase()))
        .limit(1)
        .maybeSingle();

      if (queryRes.error && isMissingExpiresColumnError(queryRes.error)) {
        queryRes = await supabase
          .from('students')
          .select(STUDENT_SELECT_LEGACY)
          .ilike('email', escapeLikePattern(session.email.trim().toLowerCase()))
          .limit(1)
          .maybeSingle();
      }

      if (queryRes.error) {
        return isStudentPassValid(session) ? session : null;
      }
      if (!queryRes.data) {
        this.clearStudentSession();
        return null;
      }

      const student = mapStudentRow(queryRes.data as StudentRow);
      if (!isStudentPassValid(student)) {
        this.clearStudentSession();
        return null;
      }

      const refreshed: StudentSession = {
        id: student.id,
        email: student.email,
        name: student.name,
        hasPass: true,
        expiresAt: student.expiresAt,
        loggedInAt: session.loggedInAt,
      };
      this.saveStudentSession(refreshed);
      return refreshed;
    } catch {
      return isStudentPassValid(session) ? session : null;
    }
  },

  loadStudentSession(): StudentSession | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(STUDENT_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<StudentSession>;
      if (!parsed?.email || !parsed?.hasPass) return null;
      const session: StudentSession = {
        id: String(parsed.id ?? ''),
        email: String(parsed.email),
        name: String(parsed.name ?? ''),
        hasPass: Boolean(parsed.hasPass),
        expiresAt: typeof parsed.expiresAt === 'string' ? parsed.expiresAt : null,
        loggedInAt: String(parsed.loggedInAt ?? new Date().toISOString()),
      };
      if (!isStudentPassValid(session)) {
        this.clearStudentSession();
        return null;
      }
      return session;
    } catch {
      return null;
    }
  },

  saveStudentSession(session: StudentSession): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STUDENT_SESSION_KEY, JSON.stringify(session));
    } catch {
      // Ignore storage quota error
    }
  },

  clearStudentSession(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(STUDENT_SESSION_KEY);
    } catch {
      // Ignore storage error
    }
  },

  loadPassState(): PassState {
    if (typeof window === 'undefined') return createFreeModePass();
    try {
      const raw = window.localStorage.getItem(PASS_STORAGE_KEY);
      if (!raw) return createFreeModePass();
      const parsed = JSON.parse(raw) as PassState;
      return {
        active: Boolean(parsed.active),
        activatedAt: parsed.activatedAt ?? null,
        expiresAt: parsed.expiresAt ?? null,
        paymentProvider: 'asaas-pix',
        lastTransactionId: parsed.lastTransactionId ?? null,
      };
    } catch {
      return createFreeModePass();
    }
  },

  savePassState(pass: PassState): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(PASS_STORAGE_KEY, JSON.stringify(pass));
    } catch {
      // Ignore storage quota error
    }
  },

  async loadSettings(): Promise<PassSettings> {
    const supabase = getSupabaseClient();
    if (!supabase) return { ...DEFAULT_PASS_SETTINGS };

    try {
      const { data, error } = await supabase
        .from('settings')
        .select('id, price, duration_months, asaas_url, promo_badge')
        .eq('id', 1)
        .maybeSingle();

      if (error || !data) {
        return { ...DEFAULT_PASS_SETTINGS };
      }

      return normalizePassSettingsRow(data as SupabaseSettingsRow);
    } catch {
      return { ...DEFAULT_PASS_SETTINGS };
    }
  },

  async saveSettings(input: UpdatePassSettingsInput): Promise<PassSettings> {
    const supabase = requireSupabaseClient();

    const safePrice = Math.round(input.price * 100) / 100;
    const safeDuration = Math.round(input.durationMonths);
    const urlValidation = validateAsaasUrl(input.asaasUrl);
    if (!urlValidation.valid) {
      throw new Error(urlValidation.error ?? 'Link do Asaas inválido.');
    }

    const cleanPromoBadge = input.promoBadge.trim();
    if (!cleanPromoBadge) {
      throw new Error('Informe o selo ou texto promocional do topo.');
    }

    const payload = {
      id: 1,
      price: safePrice,
      duration_months: safeDuration,
      asaas_url: urlValidation.normalized,
      promo_badge: cleanPromoBadge,
    };

    const { data, error } = await supabase
      .from('settings')
      .upsert(payload, { onConflict: 'id' })
      .select('id, price, duration_months, asaas_url, promo_badge')
      .single();

    if (error || !data) {
      throw new Error(
        `Erro ao salvar configurações na tabela settings: ${
          error?.message ?? 'resposta vazia'
        }`
      );
    }

    return normalizePassSettingsRow(data as SupabaseSettingsRow);
  },
};
