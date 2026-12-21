// Re-export storageService under storageRepository for backwards-compatible imports
export {
  storageService,
  storageService as storageRepository,
  type IStorageService,
} from './storageService';
