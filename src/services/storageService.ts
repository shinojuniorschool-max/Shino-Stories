import type {
  CategoryItem,
  PassState,
  Story,
  StudentAccess,
} from '../types/story';
import { SEED_STORIES } from '../data/seedStories';
import {
  createFreeModePass,
  getDefaultAccessUntilDate,
  normalizeCategoryName,
} from '../utils/accessRules';

/**
 * Storage Service Layer — Shino Stories
 * =====================================================================
 * Etapa 1 (atual): IndexedDB (histórias, PDFs binários, categorias) +
 * localStorage (estado do Passe Pix e acessos manuais de alunos).
 *
 * Etapa 2 (migração para Supabase + Webhook Asaas):
 * Implemente a interface `IStorageService` abaixo usando `@supabase/supabase-js`:
 *  - stories     -> tabela `stories` + bucket `comics` (PDFs + capas)
 *  - categories  -> tabela `categories` (id, name, description, created_at)
 *  - passState   -> tabela `user_passes` atualizada via Webhook do Asaas
 *  - students    -> tabela `student_access`
 */

export interface IStorageService {
  // Stories & PDFs
  loadStories(): Promise<Story[]>;
  savePdfStory(story: Story, pdfBuffer: ArrayBuffer): Promise<void>;
  updateStory(story: Story): Promise<void>;
  deleteStory(storyId: string): Promise<void>;
  getPdfBuffer(storyId: string): Promise<ArrayBuffer | null>;

  // Dynamic Categories
  loadCategories(): Promise<CategoryItem[]>;
  addCategory(name: string, description?: string): Promise<CategoryItem>;
  renameCategory(
    categoryId: string,
    newName: string
  ): Promise<{ updatedCategory: CategoryItem; oldName: string } | null>;
  deleteCategory(categoryId: string): Promise<void>;

  // Pix Pass & Student Access
  loadPassState(): PassState;
  savePassState(pass: PassState): void;
  loadStudents(): StudentAccess[];
  saveStudents(students: StudentAccess[]): void;
}

const DB_NAME = 'shino_story_library_db';
const DB_VERSION = 2; // v2 adds `categories` object store
const STORE_STORIES = 'stories';
const STORE_PDFS = 'pdf_files';
const STORE_CATEGORIES = 'categories';

const PASS_STORAGE_KEY = 'shino_story_pass_state_v1';
const STUDENTS_STORAGE_KEY = 'shino_story_students_v1';
const SEED_STORIES_KEY = 'shino_story_seeded_v1';
const SEED_CATEGORIES_KEY = 'shino_stories_categories_seeded_v1';
const CATEGORIES_FALLBACK_KEY = 'shino_stories_categories_fallback_v1';

export const DEFAULT_CATEGORY_ITEMS: CategoryItem[] = [
  {
    id: 'cat-gibis-luisa',
    name: 'Gibis da Luísa',
    description:
      'Aventuras divertidas de amizade, família, imaginação e descobertas do dia a dia.',
    createdAt: '2026-01-01T10:00:00.000Z',
  },
  {
    id: 'cat-ingles',
    name: 'Inglês',
    description:
      'Primeiras palavras e expressões em inglês aprendidas brincando no método Shino School.',
    createdAt: '2026-01-02T10:00:00.000Z',
  },
  {
    id: 'cat-biblicas',
    name: 'Bíblicas',
    description:
      'Histórias cheias de amor, coragem, bondade e valores para toda a família ler junta.',
    createdAt: '2026-01-03T10:00:00.000Z',
  },
  {
    id: 'cat-matematica',
    name: 'Matemática',
    description:
      'Desafios lúdicos com números, formas e raciocínio lógico para crianças de 5 a 10 anos.',
    createdAt: '2026-01-04T10:00:00.000Z',
  },
];

const DEFAULT_STUDENTS: StudentAccess[] = [
  {
    id: 'student-demo-1',
    email: 'familia.luisa@shinoschool.com.br',
    acesso_ate: getDefaultAccessUntilDate(new Date(), 6),
    ativo: true,
    createdAt: '2026-01-15T12:00:00.000Z',
  },
  {
    id: 'student-demo-2',
    email: 'pedro.pais@exemplo.com.br',
    acesso_ate: getDefaultAccessUntilDate(new Date(), 3),
    ativo: false,
    createdAt: '2026-01-20T14:30:00.000Z',
  },
];

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível neste navegador.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_STORIES)) {
        db.createObjectStore(STORE_STORIES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PDFS)) {
        db.createObjectStore(STORE_PDFS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_CATEGORIES)) {
        db.createObjectStore(STORE_CATEGORIES, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Erro ao abrir banco local IndexedDB.'));
  });
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error('Erro na operação IndexedDB.'));
  });
}

function waitForTx(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error('Erro na transação IndexedDB.'));
    tx.onabort = () =>
      reject(tx.error ?? new Error('Transação IndexedDB abortada.'));
  });
}

function saveCategoriesFallback(categories: CategoryItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      CATEGORIES_FALLBACK_KEY,
      JSON.stringify(categories)
    );
  } catch {
    // Ignore storage error
  }
}

function loadCategoriesFallback(): CategoryItem[] {
  if (typeof window === 'undefined') return [...DEFAULT_CATEGORY_ITEMS];
  try {
    const raw = window.localStorage.getItem(CATEGORIES_FALLBACK_KEY);
    if (!raw) return [...DEFAULT_CATEGORY_ITEMS];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : [...DEFAULT_CATEGORY_ITEMS];
  } catch {
    return [...DEFAULT_CATEGORY_ITEMS];
  }
}

export const storageService: IStorageService = {
  async loadStories(): Promise<Story[]> {
    try {
      const db = await openDatabase();
      const tx = db.transaction(STORE_STORIES, 'readonly');
      const store = tx.objectStore(STORE_STORIES);
      const existing = (await idbRequest(store.getAll())) as Story[];

      const alreadySeeded =
        typeof window !== 'undefined' &&
        window.localStorage.getItem(SEED_STORIES_KEY) === 'true';

      if (existing.length === 0 && !alreadySeeded) {
        const writeTx = db.transaction(STORE_STORIES, 'readwrite');
        const writeStore = writeTx.objectStore(STORE_STORIES);
        for (const story of SEED_STORIES) {
          writeStore.put(story);
        }
        await waitForTx(writeTx);
        try {
          window.localStorage.setItem(SEED_STORIES_KEY, 'true');
        } catch {
          // Ignore storage error
        }
        db.close();
        return [...SEED_STORIES];
      }

      db.close();
      return existing.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    } catch {
      return [...SEED_STORIES];
    }
  },

  async savePdfStory(story: Story, pdfBuffer: ArrayBuffer): Promise<void> {
    const db = await openDatabase();
    const tx = db.transaction([STORE_STORIES, STORE_PDFS], 'readwrite');
    tx.objectStore(STORE_STORIES).put(story);
    tx.objectStore(STORE_PDFS).put({
      id: story.id,
      buffer: pdfBuffer,
      updatedAt: new Date().toISOString(),
    });
    await waitForTx(tx);
    db.close();
  },

  async updateStory(story: Story): Promise<void> {
    const db = await openDatabase();
    const tx = db.transaction(STORE_STORIES, 'readwrite');
    tx.objectStore(STORE_STORIES).put(story);
    await waitForTx(tx);
    db.close();
  },

  async deleteStory(storyId: string): Promise<void> {
    const db = await openDatabase();
    const tx = db.transaction([STORE_STORIES, STORE_PDFS], 'readwrite');
    tx.objectStore(STORE_STORIES).delete(storyId);
    tx.objectStore(STORE_PDFS).delete(storyId);
    await waitForTx(tx);
    db.close();
  },

  async getPdfBuffer(storyId: string): Promise<ArrayBuffer | null> {
    const db = await openDatabase();
    const tx = db.transaction(STORE_PDFS, 'readonly');
    const record = (await idbRequest(
      tx.objectStore(STORE_PDFS).get(storyId)
    )) as { id: string; buffer: ArrayBuffer } | undefined;
    db.close();
    return record?.buffer ?? null;
  },

  async loadCategories(): Promise<CategoryItem[]> {
    try {
      const db = await openDatabase();
      const tx = db.transaction(STORE_CATEGORIES, 'readonly');
      const existing = (await idbRequest(
        tx.objectStore(STORE_CATEGORIES).getAll()
      )) as CategoryItem[];

      const alreadySeeded =
        typeof window !== 'undefined' &&
        window.localStorage.getItem(SEED_CATEGORIES_KEY) === 'true';

      if (existing.length === 0 && !alreadySeeded) {
        const writeTx = db.transaction(STORE_CATEGORIES, 'readwrite');
        const store = writeTx.objectStore(STORE_CATEGORIES);
        for (const cat of DEFAULT_CATEGORY_ITEMS) {
          store.put(cat);
        }
        await waitForTx(writeTx);
        try {
          window.localStorage.setItem(SEED_CATEGORIES_KEY, 'true');
        } catch {
          // Ignore storage error
        }
        saveCategoriesFallback(DEFAULT_CATEGORY_ITEMS);
        db.close();
        return [...DEFAULT_CATEGORY_ITEMS];
      }

      db.close();
      const sorted = existing.sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
      saveCategoriesFallback(sorted);
      return sorted;
    } catch {
      return loadCategoriesFallback();
    }
  },

  async addCategory(name: string, description?: string): Promise<CategoryItem> {
    const cleanName = normalizeCategoryName(name);
    const newItem: CategoryItem = {
      id: `cat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      description:
        description?.trim() ||
        'Histórias e gibis educativos selecionados pela equipe Shino School.',
      createdAt: new Date().toISOString(),
    };

    try {
      const db = await openDatabase();
      const tx = db.transaction(STORE_CATEGORIES, 'readwrite');
      tx.objectStore(STORE_CATEGORIES).put(newItem);
      await waitForTx(tx);
      db.close();
    } catch {
      const current = loadCategoriesFallback();
      saveCategoriesFallback([...current, newItem]);
    }

    return newItem;
  },

  async renameCategory(
    categoryId: string,
    newName: string
  ): Promise<{ updatedCategory: CategoryItem; oldName: string } | null> {
    const cleanName = normalizeCategoryName(newName);
    try {
      const db = await openDatabase();
      const tx = db.transaction([STORE_CATEGORIES, STORE_STORIES], 'readwrite');
      const catStore = tx.objectStore(STORE_CATEGORIES);
      const storyStore = tx.objectStore(STORE_STORIES);

      const existingCat = (await idbRequest(
        catStore.get(categoryId)
      )) as CategoryItem | undefined;

      if (!existingCat) {
        db.close();
        return null;
      }

      const oldName = existingCat.name;
      const updatedCategory: CategoryItem = {
        ...existingCat,
        name: cleanName,
      };
      catStore.put(updatedCategory);

      // Update all linked stories in the same atomic transaction
      const allStories = (await idbRequest(storyStore.getAll())) as Story[];
      for (const story of allStories) {
        if (story.category === oldName) {
          storyStore.put({ ...story, category: cleanName });
        }
      }

      await waitForTx(tx);
      db.close();
      return { updatedCategory, oldName };
    } catch {
      const current = loadCategoriesFallback();
      const target = current.find((c) => c.id === categoryId);
      if (!target) return null;
      const oldName = target.name;
      const updatedCategory = { ...target, name: cleanName };
      saveCategoriesFallback(
        current.map((c) => (c.id === categoryId ? updatedCategory : c))
      );
      return { updatedCategory, oldName };
    }
  },

  async deleteCategory(categoryId: string): Promise<void> {
    try {
      const db = await openDatabase();
      const tx = db.transaction(STORE_CATEGORIES, 'readwrite');
      tx.objectStore(STORE_CATEGORIES).delete(categoryId);
      await waitForTx(tx);
      db.close();
    } catch {
      const current = loadCategoriesFallback();
      saveCategoriesFallback(current.filter((c) => c.id !== categoryId));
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

  loadStudents(): StudentAccess[] {
    if (typeof window === 'undefined') return [...DEFAULT_STUDENTS];
    try {
      const raw = window.localStorage.getItem(STUDENTS_STORAGE_KEY);
      if (!raw) {
        window.localStorage.setItem(
          STUDENTS_STORAGE_KEY,
          JSON.stringify(DEFAULT_STUDENTS)
        );
        return [...DEFAULT_STUDENTS];
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [...DEFAULT_STUDENTS];
    } catch {
      return [...DEFAULT_STUDENTS];
    }
  },

  saveStudents(students: StudentAccess[]): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        STUDENTS_STORAGE_KEY,
        JSON.stringify(students)
      );
    } catch {
      // Ignore storage quota error
    }
  },
};
