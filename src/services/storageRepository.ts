// Re-export storageService under storageRepository for backwards-compatible imports
export {
  storageService,
  storageService as storageRepository,
  DEFAULT_CATEGORY_ITEMS,
  type IStorageService,
} from './storageService';
