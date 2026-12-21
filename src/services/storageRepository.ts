import type { PassState, Story, StudentAccess } from '../types/story';
import { SEED_STORIES } from '../data/seedStories';
import {
  createFreeModePass,
  getDefaultAccessUntilDate,
} from '../utils/accessRules';

/**
 * Storage Repository Layer (Etapa 1: Local IndexedDB + localStorage)
 * -------------------------------------------------------------------
 * Etapa 2 (Supabase + Webhook Asaas):
 * Substitua as implementações abaixo mantendo a mesma assinatura assíncrona:
 * - getStories / saveUploadedPdfStory / updateStory / deleteStory -> Supabase DB + Storage
 * - getPdfBuffer -> Signed URL / Supabase Storage download
 * - getPassState / savePassState -> Tabela `assinaturas_passe` atualizada via Webhook Asaas
 * - getStudents / saveStudents -> Tabela `alunos_acessos` no Supabase
 */

const DB_NAME = 'shino_story_library_db';
const DB_VERSION = 1;
const STORE_STORIES = 'stories';
const STORE_PDFS = 'pdf_files';

const PASS_STORAGE_KEY = 'shino_story_pass_state_v1';
const STUDENTS_STORAGE_KEY = 'shino_story_students_v1';
const SEED_INITIALIZED_KEY = 'shino_story_seeded_v1';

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
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Erro ao abrir banco local IndexedDB.'));
  });
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Erro na operação IndexedDB.'));
  });
}

function waitForTx(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Erro na transação IndexedDB.'));
    tx.onabort = () => reject(tx.error ?? new Error('Transação IndexedDB abortada.'));
  });
}

export const storageRepository = {
  /**
   * Loads all stories from IndexedDB, seeding the 4 sample stories on first launch.
   */
  async loadStories(): Promise<Story[]> {
    try {
      const db = await openDatabase();
      const tx = db.transaction(STORE_STORIES, 'readonly');
      const store = tx.objectStore(STORE_STORIES);
      const existing = (await idbRequest(store.getAll())) as Story[];

      const alreadySeeded =
        typeof window !== 'undefined' &&
        window.localStorage.getItem(SEED_INITIALIZED_KEY) === 'true';

      if (existing.length === 0 && !alreadySeeded) {
        const writeTx = db.transaction(STORE_STORIES, 'readwrite');
        const writeStore = writeTx.objectStore(STORE_STORIES);
        for (const story of SEED_STORIES) {
          writeStore.put(story);
        }
        await waitForTx(writeTx);
        try {
          window.localStorage.setItem(SEED_INITIALIZED_KEY, 'true');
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

  /**
   * Saves a newly uploaded PDF story (metadata + binary PDF ArrayBuffer) into IndexedDB.
   */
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

  /**
   * Updates story metadata (e.g., toggling gratis <-> exclusivo).
   */
  async updateStory(story: Story): Promise<void> {
    const db = await openDatabase();
    const tx = db.transaction(STORE_STORIES, 'readwrite');
    tx.objectStore(STORE_STORIES).put(story);
    await waitForTx(tx);
    db.close();
  },

  /**
   * Deletes a story and its associated PDF file (if any) from IndexedDB.
   */
  async deleteStory(storyId: string): Promise<void> {
    const db = await openDatabase();
    const tx = db.transaction([STORE_STORIES, STORE_PDFS], 'readwrite');
    tx.objectStore(STORE_STORIES).delete(storyId);
    tx.objectStore(STORE_PDFS).delete(storyId);
    await waitForTx(tx);
    db.close();
  },

  /**
   * Retrieves the stored PDF binary ArrayBuffer for a given story ID.
   */
  async getPdfBuffer(storyId: string): Promise<ArrayBuffer | null> {
    const db = await openDatabase();
    const tx = db.transaction(STORE_PDFS, 'readonly');
    const record = (await idbRequest(
      tx.objectStore(STORE_PDFS).get(storyId)
    )) as { id: string; buffer: ArrayBuffer } | undefined;
    db.close();
    return record?.buffer ?? null;
  },

  /**
   * Loads the user's 6-month Pix Pass state from localStorage.
   */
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

  /**
   * Loads student access records for the Admin tab.
   */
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
