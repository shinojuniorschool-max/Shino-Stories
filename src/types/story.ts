export type ThemeMode = 'dark' | 'light';

export type StoryCategory = string;

export interface CategoryItem {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
}

export type CategoryFilter = 'Todas' | StoryCategory;

export type AgeRange = '5-7 anos' | '8-10 anos';

export type AccessType = 'gratis' | 'exclusivo';

export type AppTab = 'estante' | 'categorias' | 'passe' | 'admin';

export interface DemoStoryPage {
  pageNumber: number;
  sceneKey: string;
  caption: string;
  dialogue: { speaker: string; text: string; color?: string }[];
  highlightTip?: string;
}

export interface Story {
  id: string;
  title: string;
  subtitle?: string;
  category: StoryCategory;
  ageRange: AgeRange;
  accessType: AccessType;
  /** 'demo' uses built-in illustrated SVG pages; 'pdf' reads binary PDF from IndexedDB */
  sourceType: 'demo' | 'pdf';
  /** For demo stories, identifies which custom cover SVG to render */
  coverSceneKey?: string;
  /** Data URL generated from Page 1 of uploaded PDFs */
  coverDataUrl?: string;
  /** Number of pages */
  pageCount: number;
  /** Illustrated demo pages for built-in stories */
  demoPages?: DemoStoryPage[];
  isFeatured?: boolean;
  createdAt: string;
}

export interface PassState {
  active: boolean;
  activatedAt: string | null;
  expiresAt: string | null;
  paymentProvider: 'asaas-pix';
  lastTransactionId?: string | null;
}

export interface StudentAccess {
  id: string;
  email: string;
  acesso_ate: string; // YYYY-MM-DD
  ativo: boolean;
  createdAt: string;
}
