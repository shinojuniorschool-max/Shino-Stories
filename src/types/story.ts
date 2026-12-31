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

export type AgeRangeFilter = 'Todas idades' | AgeRange;

export type AccessType = 'gratis' | 'exclusivo';

export type MediaType = 'pdf' | 'video';

export type AppTab = 'estante' | 'categorias' | 'passe' | 'admin';

export interface Story {
  id: string;
  title: string;
  category: StoryCategory;
  ageRange: AgeRange;
  isFree: boolean;
  isLaunch?: boolean;
  accessType: AccessType;
  mediaType?: MediaType;
  pdfUrl: string;
  videoUrl?: string | null;
  coverUrl: string;
  audioUrl?: string | null;
  pageCount: number;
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
  name: string;
  hasPass: boolean;
  expiresAt: string | null;
  createdAt: string;
}

export interface StudentSession {
  id: string;
  email: string;
  name: string;
  hasPass: boolean;
  expiresAt: string | null;
  loggedInAt: string;
}

export interface PassSettings {
  id: number;
  price: number;
  durationMonths: number;
  asaasUrl: string | null;
  promoBadge: string;
}

