import type {
  AgeRange,
  CategoryItem,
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
  COMICS_BUCKET,
  getSupabaseClient,
  isSupabaseConfigured,
  requireSupabaseClient,
} from './supabaseClient';

/**
 * Storage Service Layer — Shino Stories (Supabase)
 * =====================================================================
 * Conectado diretamente ao Supabase:
 *  - Bucket Storage público: "comics" (PDFs + capas da Página 1)
 *  - Tabela "categories": id, name, created_at
 *  - Tabela "stories": id, title, category, age_range, is_free, pdf_url, cover_url, page_count, created_at
 *  - Tabela "students": id, email, name, has_pass, created_at
 */

export interface UploadStoryInput {
  title: string;
  category: string;
  ageRange: AgeRange;
  isFree: boolean;
  pageCount: number;
  pdfFile: File;
  coverBlob: Blob;
}

export type StudentLoginResult =
  | { status: 'ok'; session: StudentSession }
  | { status: 'no_pass'; student: StudentAccess }
  | { status: 'not_found' }
  | { status: 'error'; message: string };

interface StoryRow {
  id: string;
  title: string;
  category: string;
  age_range: string | null;
  is_free: boolean | null;
  pdf_url: string | null;
  cover_url: string | null;
  page_count: number | null;
  created_at: string | null;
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
  created_at: string | null;
}

const PASS_STORAGE_KEY = 'shino_story_pass_state_v1';
const STUDENT_SESSION_KEY = 'shino_stories_student_session_v1';

function mapStoryRow(row: StoryRow): Story {
  const isFree = Boolean(row.is_free);
  const ageRange: AgeRange =
    row.age_range === '8-10 anos' ? '8-10 anos' : '5-7 anos';
  return {
    id: String(row.id),
    title: row.title,
    category: row.category,
    ageRange,
    isFree,
    accessType: isFree ? 'gratis' : 'exclusivo',
    pdfUrl: row.pdf_url ?? '',
    coverUrl: row.cover_url ?? '',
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
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}

export interface IStorageService {
  isConfigured(): boolean;

  // Stories & Supabase Storage ("comics" bucket)
  loadStories(): Promise<Story[]>;
  uploadPdfStory(input: UploadStoryInput): Promise<Story>;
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
    hasPass: boolean
  ): Promise<StudentAccess>;
  updateStudentPass(studentId: string, hasPass: boolean): Promise<StudentAccess>;
  deleteStudent(studentId: string): Promise<void>;
  loginStudentByEmail(email: string): Promise<StudentLoginResult>;
  verifyStudentSession(session: StudentSession): Promise<StudentSession | null>;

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

    const { data, error } = await supabase
      .from('stories')
      .select(
        'id, title, category, age_range, is_free, pdf_url, cover_url, page_count, created_at'
      )
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Erro ao carregar histórias: ${error.message}`);
    }

    return ((data ?? []) as StoryRow[]).map(mapStoryRow);
  },

  async uploadPdfStory(input: UploadStoryInput): Promise<Story> {
    const supabase = requireSupabaseClient();
    const slug = slugifyFilename(input.title);
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const pdfPath = `pdfs/${slug}-${stamp}.pdf`;
    const coverPath = `covers/${slug}-${stamp}.jpg`;

    // 1. Upload PDF file to public "comics" bucket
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

    // 2. Upload Page 1 JPEG cover to public "comics" bucket
    const { error: coverUploadError } = await supabase.storage
      .from(COMICS_BUCKET)
      .upload(coverPath, input.coverBlob, {
        contentType: 'image/jpeg',
        cacheControl: '3600',
        upsert: false,
      });

    if (coverUploadError) {
      // Roll back PDF upload so orphaned files are not left behind
      await supabase.storage.from(COMICS_BUCKET).remove([pdfPath]);
      throw new Error(
        `Erro ao enviar a capa para o Storage (${COMICS_BUCKET}): ${coverUploadError.message}`
      );
    }

    const { data: pdfUrlData } = supabase.storage
      .from(COMICS_BUCKET)
      .getPublicUrl(pdfPath);
    const { data: coverUrlData } = supabase.storage
      .from(COMICS_BUCKET)
      .getPublicUrl(coverPath);

    // 3. Insert metadata row into "stories" table
    const { data, error: insertError } = await supabase
      .from('stories')
      .insert({
        title: input.title.trim(),
        category: input.category,
        age_range: input.ageRange,
        is_free: input.isFree,
        pdf_url: pdfUrlData.publicUrl,
        cover_url: coverUrlData.publicUrl,
        page_count: input.pageCount,
      })
      .select(
        'id, title, category, age_range, is_free, pdf_url, cover_url, page_count, created_at'
      )
      .single();

    if (insertError || !data) {
      // Roll back both uploaded storage objects if DB insert fails
      await supabase.storage.from(COMICS_BUCKET).remove([pdfPath, coverPath]);
      throw new Error(
        `Erro ao salvar história na tabela stories: ${
          insertError?.message ?? 'resposta vazia'
        }`
      );
    }

    return mapStoryRow(data as StoryRow);
  },

  async updateStoryAccess(storyId: string, isFree: boolean): Promise<Story> {
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase
      .from('stories')
      .update({ is_free: isFree })
      .eq('id', storyId)
      .select(
        'id, title, category, age_range, is_free, pdf_url, cover_url, page_count, created_at'
      )
      .single();

    if (error || !data) {
      throw new Error(
        `Erro ao atualizar tipo de acesso da história: ${
          error?.message ?? 'registro não encontrado'
        }`
      );
    }

    return mapStoryRow(data as StoryRow);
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

    // 2. Remove associated PDF and cover image from "comics" bucket
    const pathsToRemove = [
      extractStoragePathFromPublicUrl(story.pdfUrl, COMICS_BUCKET),
      extractStoragePathFromPublicUrl(story.coverUrl, COMICS_BUCKET),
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

    const { data, error } = await supabase
      .from('students')
      .select('id, email, name, has_pass, created_at')
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Erro ao carregar alunos: ${error.message}`);
    }

    return ((data ?? []) as StudentRow[]).map(mapStudentRow);
  },

  async addStudent(
    email: string,
    name: string,
    hasPass: boolean
  ): Promise<StudentAccess> {
    const supabase = requireSupabaseClient();
    const normalizedEmail = email.trim().toLowerCase();
    const cleanName = name.trim();

    const { data, error } = await supabase
      .from('students')
      .insert({
        email: normalizedEmail,
        name: cleanName,
        has_pass: hasPass,
      })
      .select('id, email, name, has_pass, created_at')
      .single();

    if (error || !data) {
      throw new Error(
        `Erro ao cadastrar aluno: ${error?.message ?? 'resposta vazia'}`
      );
    }

    return mapStudentRow(data as StudentRow);
  },

  async updateStudentPass(
    studentId: string,
    hasPass: boolean
  ): Promise<StudentAccess> {
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase
      .from('students')
      .update({ has_pass: hasPass })
      .eq('id', studentId)
      .select('id, email, name, has_pass, created_at')
      .single();

    if (error || !data) {
      throw new Error(
        `Erro ao atualizar passe do aluno: ${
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

    const { data, error } = await supabase
      .from('students')
      .select('id, email, name, has_pass, created_at')
      .ilike('email', escapeLikePattern(normalizedEmail))
      .limit(1)
      .maybeSingle();

    if (error) {
      return {
        status: 'error',
        message: `Não foi possível verificar seu e-mail agora: ${error.message}`,
      };
    }

    if (!data) {
      return { status: 'not_found' };
    }

    const student = mapStudentRow(data as StudentRow);
    if (!student.hasPass) {
      return { status: 'no_pass', student };
    }

    const session: StudentSession = {
      id: student.id,
      email: student.email,
      name: student.name,
      hasPass: true,
      loggedInAt: new Date().toISOString(),
    };
    this.saveStudentSession(session);
    return { status: 'ok', session };
  },

  async verifyStudentSession(
    session: StudentSession
  ): Promise<StudentSession | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return session;

    try {
      const { data, error } = await supabase
        .from('students')
        .select('id, email, name, has_pass, created_at')
        .ilike('email', escapeLikePattern(session.email.trim().toLowerCase()))
        .limit(1)
        .maybeSingle();

      if (error) return session;
      if (!data) {
        this.clearStudentSession();
        return null;
      }

      const student = mapStudentRow(data as StudentRow);
      if (!student.hasPass) {
        this.clearStudentSession();
        return null;
      }

      const refreshed: StudentSession = {
        id: student.id,
        email: student.email,
        name: student.name,
        hasPass: true,
        loggedInAt: session.loggedInAt,
      };
      this.saveStudentSession(refreshed);
      return refreshed;
    } catch {
      return session;
    }
  },

  loadStudentSession(): StudentSession | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(STUDENT_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<StudentSession>;
      if (!parsed?.email || !parsed?.hasPass) return null;
      return {
        id: String(parsed.id ?? ''),
        email: String(parsed.email),
        name: String(parsed.name ?? ''),
        hasPass: Boolean(parsed.hasPass),
        loggedInAt: String(parsed.loggedInAt ?? new Date().toISOString()),
      };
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
};
