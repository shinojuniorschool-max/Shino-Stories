import React, { useEffect, useRef, useState } from 'react';
import {
  FileUp,
  KeyRound,
  Lock,
  Trash2,
  Users,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  Loader2,
  UserPlus,
  LogOut,
  FileText,
  FolderPlus,
  Tags,
  Pencil,
  Check,
  X,
  Headphones,
  CreditCard,
  Crown,
  QrCode,
  ExternalLink,
  Calendar,
  RefreshCw,
  Search,
  Play,
  Image as ImageIcon,
  Video,
} from 'lucide-react';
import type {
  AccessType,
  AgeRange,
  AgeRangeFilter,
  CategoryFilter,
  CategoryItem,
  PassSettings,
  Story,
  StoryCategory,
  StudentAccess,
} from '../types/story';
import type {
  UpdatePassSettingsInput,
  UpdateStoryInput,
  UploadStoryInput,
  UploadVideoStoryInput,
} from '../services/storageService';
import {
  AGE_RANGE_OPTIONS,
  canDeleteCategory,
  countStoriesByAgeRange,
  countStoriesByCategory,
  filterStories,
  filterStoriesByCategory,
  formatDateBR,
  hashAdminPin,
  isValidEmail,
  normalizeCategoryName,
  resolveConfiguredAdminPin,
  validateAdminPin,
  validateCategoryName,
  validateNewAdminPin,
} from '../utils/accessRules';
import { validateMp3File } from '../utils/audioHelpers';
import {
  buildYouTubeThumbnailUrl,
  extractYouTubeVideoId,
  hasBothMedia,
  hasPdfMedia,
  hasVideoMedia,
  isVideoOnlyStory,
  isYouTubeThumbnailUrl,
  validateCoverImageFile,
} from '../utils/youtubeHelpers';
import {
  DEFAULT_PASS_SETTINGS,
  formatCurrencyBRL,
  formatDurationLabel,
  formatMonthlyBreakdownText,
  formatPlanFrequencyLabel,
  parseDurationMonthsInput,
  parsePriceInput,
  validateAsaasUrl,
} from '../utils/passSettings';
import {
  countStudentsByStatus,
  dateInputToExpiresAtIso,
  filterStudentsByStatus,
  formatExpiresAtBR,
  getDefaultExpiresDateInput,
  getRemainingDays,
  getStudentPassStatus,
  toDateInputValue,
  type StudentStatusFilter,
} from '../utils/studentPass';
import { extractPdfMetadataAndCover } from '../services/pdfService';
import { StoryCoverArt } from './StoryCoverArt';

const PERSONAL_PIN_HASH_STORAGE_KEY = 'shino_stories_admin_pin_hash_v1';
const MAX_PDF_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

interface AdminViewProps {
  isSupabaseReady: boolean;
  stories: Story[];
  categories: CategoryItem[];
  students: StudentAccess[];
  passSettings?: PassSettings;
  onUploadPdfStory: (input: UploadStoryInput) => Promise<void>;
  onUploadVideoStory?: (input: UploadVideoStoryInput) => Promise<void>;
  onUpdateStory: (story: Story, input: UpdateStoryInput) => Promise<void>;
  onToggleStoryAccess: (storyId: string) => Promise<void>;
  onDeleteStory: (story: Story) => Promise<void>;
  onPreviewStory: (story: Story) => void;
  onAddCategory: (name: string) => Promise<void>;
  onRenameCategory: (categoryId: string, newName: string) => Promise<void>;
  onDeleteCategory: (categoryId: string) => Promise<void>;
  onAddStudent: (
    email: string,
    name: string,
    hasPass: boolean,
    expiresAt: string | null
  ) => Promise<void>;
  onToggleStudentPass: (studentId: string) => Promise<void>;
  onUpdateStudentExpiresAt?: (
    studentId: string,
    expiresAt: string | null
  ) => Promise<void>;
  onRenewStudent?: (student: StudentAccess) => Promise<void>;
  onDeleteStudent: (studentId: string) => Promise<void>;
  onSavePassSettings?: (input: UpdatePassSettingsInput) => Promise<void>;
  onExitAdmin?: () => void;
}

type AdminSubTab = 'upload' | 'categorias' | 'alunos' | 'plano';

export const AdminView: React.FC<AdminViewProps> = ({
  isSupabaseReady,
  stories,
  categories,
  students,
  passSettings = DEFAULT_PASS_SETTINGS,
  onUploadPdfStory,
  onUploadVideoStory,
  onUpdateStory,
  onToggleStoryAccess,
  onDeleteStory,
  onPreviewStory,
  onAddCategory,
  onRenameCategory,
  onDeleteCategory,
  onAddStudent,
  onToggleStudentPass,
  onUpdateStudentExpiresAt,
  onRenewStudent,
  onDeleteStudent,
  onSavePassSettings,
  onExitAdmin,
}) => {
  const configuredEnvPin = resolveConfiguredAdminPin(
    import.meta.env.VITE_ADMIN_PIN
  );
  const [savedPersonalPinHash, setSavedPersonalPinHash] = useState<
    string | null
  >(() => {
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage.getItem(PERSONAL_PIN_HASH_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  const needsFirstRunSetup = !configuredEnvPin && !savedPersonalPinHash;

  const [isUnlocked, setIsUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<AdminSubTab>('upload');

  // Upload Story Form State (PDF + optional MP3 + optional YouTube Video — any combination)
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<StoryCategory>(
    () => categories[0]?.name ?? ''
  );
  const [storyCategoryFilter, setStoryCategoryFilter] =
    useState<CategoryFilter>('Todas');
  const [storyAgeFilter, setStoryAgeFilter] =
    useState<AgeRangeFilter>('Todas idades');
  const [storySearchQuery, setStorySearchQuery] = useState('');
  const [ageRange, setAgeRange] = useState<AgeRange>('5-7 anos');
  const [accessType, setAccessType] = useState<AccessType>('exclusivo');
  const [isLaunch, setIsLaunch] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedAudioFile, setSelectedAudioFile] = useState<File | null>(null);
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [selectedVideoCoverFile, setSelectedVideoCoverFile] =
    useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [confirmDeleteStoryId, setConfirmDeleteStoryId] = useState<
    string | null
  >(null);
  const [busyStoryId, setBusyStoryId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const videoCoverInputRef = useRef<HTMLInputElement | null>(null);

  // Edit Existing Story State (preserves existing PDF, MP3, and YouTube Video independently)
  const [editingStoryId, setEditingStoryId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<StoryCategory>('');
  const [editAgeRange, setEditAgeRange] = useState<AgeRange>('5-7 anos');
  const [editAccessType, setEditAccessType] = useState<AccessType>('exclusivo');
  const [editIsLaunch, setEditIsLaunch] = useState(false);
  const [editPdfFile, setEditPdfFile] = useState<File | null>(null);
  const [editAudioFile, setEditAudioFile] = useState<File | null>(null);
  const [editRemoveAudio, setEditRemoveAudio] = useState(false);
  const [editVideoUrl, setEditVideoUrl] = useState('');
  const [editRemoveVideo, setEditRemoveVideo] = useState(false);
  const [editCoverFile, setEditCoverFile] = useState<File | null>(null);
  const [editUseYoutubeThumb, setEditUseYoutubeThumb] = useState(false);
  const [savingStoryEdit, setSavingStoryEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [storyListNotice, setStoryListNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const editPdfInputRef = useRef<HTMLInputElement | null>(null);
  const editAudioInputRef = useRef<HTMLInputElement | null>(null);
  const editCoverInputRef = useRef<HTMLInputElement | null>(null);

  // Dynamic Categories Management State
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryFeedback, setCategoryFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [savingCategory, setSavingCategory] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
    null
  );
  const [editingCategoryName, setEditingCategoryName] = useState('');
  const [confirmDeleteCategoryId, setConfirmDeleteCategoryId] = useState<
    string | null
  >(null);

  // Student Access Form State (matches Supabase "students" table: email, name, has_pass, expires_at)
  const [studentName, setStudentName] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [studentHasPass, setStudentHasPass] = useState(true);
  const [studentExpiresDate, setStudentExpiresDate] = useState(() =>
    getDefaultExpiresDateInput(passSettings.durationMonths)
  );
  const [studentExpiresTouched, setStudentExpiresTouched] = useState(false);
  const [savingStudent, setSavingStudent] = useState(false);
  const [studentStatusFilter, setStudentStatusFilter] =
    useState<StudentStatusFilter>('todos');
  const [renewingStudentId, setRenewingStudentId] = useState<string | null>(
    null
  );
  const [editingExpiresStudentId, setEditingExpiresStudentId] = useState<
    string | null
  >(null);
  const [editingExpiresDate, setEditingExpiresDate] = useState('');
  const [savingExpiresStudentId, setSavingExpiresStudentId] = useState<
    string | null
  >(null);
  const [confirmDeleteStudentId, setConfirmDeleteStudentId] = useState<
    string | null
  >(null);
  const [studentFeedback, setStudentFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Pass Settings Form State (Supabase "settings" table, row id = 1)
  const [planPriceInput, setPlanPriceInput] = useState(() =>
    passSettings.price.toFixed(2)
  );
  const [planDurationInput, setPlanDurationInput] = useState(() =>
    String(passSettings.durationMonths)
  );
  const [planPromoBadgeInput, setPlanPromoBadgeInput] = useState(
    () => passSettings.promoBadge
  );
  const [planAsaasUrlInput, setPlanAsaasUrlInput] = useState(
    () => passSettings.asaasUrl ?? ''
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Sync form inputs whenever passSettings updates from Supabase
  useEffect(() => {
    setPlanPriceInput(passSettings.price.toFixed(2));
    setPlanDurationInput(String(passSettings.durationMonths));
    setPlanPromoBadgeInput(passSettings.promoBadge);
    setPlanAsaasUrlInput(passSettings.asaasUrl ?? '');
  }, [
    passSettings.price,
    passSettings.durationMonths,
    passSettings.promoBadge,
    passSettings.asaasUrl,
  ]);

  // Keep default expires_at in sync with settings.duration_months unless manually edited
  useEffect(() => {
    if (!studentExpiresTouched) {
      setStudentExpiresDate(
        getDefaultExpiresDateInput(passSettings.durationMonths)
      );
    }
  }, [passSettings.durationMonths, studentExpiresTouched]);

  // Keep PDF upload category select & list filter synchronized when categories change
  useEffect(() => {
    if (categories.length === 0) {
      setCategory('');
      setStoryCategoryFilter('Todas');
      return;
    }
    const stillExists = categories.some((c) => c.name === category);
    if (!stillExists) {
      setCategory(categories[0].name);
    }
    if (
      storyCategoryFilter !== 'Todas' &&
      !categories.some((c) => c.name === storyCategoryFilter)
    ) {
      setStoryCategoryFilter('Todas');
    }
  }, [categories, category, storyCategoryFilter]);

  const handleSaveSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsFeedback(null);

    if (!onSavePassSettings) return;

    const parsedPrice = parsePriceInput(planPriceInput);
    if (parsedPrice === null) {
      setSettingsFeedback({
        type: 'error',
        message:
          'Informe um valor válido em reais (exemplo: 29.90 ou 29,90).',
      });
      return;
    }

    const parsedDuration = parseDurationMonthsInput(planDurationInput);
    if (parsedDuration === null) {
      setSettingsFeedback({
        type: 'error',
        message: 'Informe uma duração inteira entre 1 e 60 meses.',
      });
      return;
    }

    const cleanBadge = planPromoBadgeInput.trim();
    if (!cleanBadge) {
      setSettingsFeedback({
        type: 'error',
        message: 'Informe o selo ou texto promocional do topo.',
      });
      return;
    }

    const asaasCheck = validateAsaasUrl(planAsaasUrlInput);
    if (!asaasCheck.valid) {
      setSettingsFeedback({
        type: 'error',
        message: asaasCheck.error ?? 'Link do Asaas inválido.',
      });
      return;
    }

    setSavingSettings(true);
    try {
      await onSavePassSettings({
        price: parsedPrice,
        durationMonths: parsedDuration,
        promoBadge: cleanBadge,
        asaasUrl: asaasCheck.normalized,
      });
      setSettingsFeedback({
        type: 'success',
        message:
          'Configurações do Passe Pix salvas com sucesso! A tela pública já está atualizada.',
      });
    } catch (err) {
      setSettingsFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Erro ao salvar configurações no Supabase.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const categoryCounts = countStoriesByCategory(
    stories,
    categories.map((c) => c.name)
  );

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);

    if (needsFirstRunSetup) {
      const validationMsg = validateNewAdminPin(pinInput);
      if (validationMsg) {
        setPinError(validationMsg);
        return;
      }
      if (pinInput.trim() !== confirmPinInput.trim()) {
        setPinError('Os dois campos de PIN não conferem.');
        return;
      }
      const digest = await hashAdminPin(pinInput);
      try {
        window.localStorage.setItem(PERSONAL_PIN_HASH_STORAGE_KEY, digest);
      } catch {
        // Ignore storage error
      }
      setSavedPersonalPinHash(digest);
      setIsUnlocked(true);
      setPinInput('');
      setConfirmPinInput('');
      return;
    }

    if (configuredEnvPin) {
      if (validateAdminPin(pinInput, configuredEnvPin)) {
        setIsUnlocked(true);
        setPinInput('');
      } else {
        setPinError('PIN incorreto. Tente novamente.');
      }
      return;
    }

    if (savedPersonalPinHash) {
      const candidateHash = await hashAdminPin(pinInput);
      if (candidateHash === savedPersonalPinHash) {
        setIsUnlocked(true);
        setPinInput('');
      } else {
        setPinError('PIN incorreto. Tente novamente.');
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setUploadFeedback(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (
      file.type !== 'application/pdf' &&
      !file.name.toLowerCase().endsWith('.pdf')
    ) {
      setSelectedFile(null);
      setUploadFeedback({
        type: 'error',
        message: 'Por favor, selecione um arquivo no formato .pdf.',
      });
      return;
    }
    if (file.size > MAX_PDF_SIZE_BYTES) {
      setSelectedFile(null);
      setUploadFeedback({
        type: 'error',
        message: 'O arquivo PDF ultrapassa o limite máximo de 50 MB.',
      });
      return;
    }
    setSelectedFile(file);
    if (!title.trim()) {
      const cleanName = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
      setTitle(cleanName);
    }
  };

  const handleClearSelectedPdf = () => {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleAudioFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setUploadFeedback(null);
    if (!file) {
      setSelectedAudioFile(null);
      return;
    }
    const validationErr = validateMp3File(file);
    if (validationErr) {
      setSelectedAudioFile(null);
      if (audioFileInputRef.current) {
        audioFileInputRef.current.value = '';
      }
      setUploadFeedback({
        type: 'error',
        message: validationErr,
      });
      return;
    }
    setSelectedAudioFile(file);
  };

  const handleClearSelectedAudio = () => {
    setSelectedAudioFile(null);
    if (audioFileInputRef.current) {
      audioFileInputRef.current.value = '';
    }
  };

  const handleVideoCoverFileChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0] ?? null;
    setUploadFeedback(null);
    if (!file) {
      setSelectedVideoCoverFile(null);
      return;
    }
    const validationErr = validateCoverImageFile(file);
    if (validationErr) {
      setSelectedVideoCoverFile(null);
      if (videoCoverInputRef.current) {
        videoCoverInputRef.current.value = '';
      }
      setUploadFeedback({
        type: 'error',
        message: validationErr,
      });
      return;
    }
    setSelectedVideoCoverFile(file);
  };

  const handleClearSelectedVideoCover = () => {
    setSelectedVideoCoverFile(null);
    if (videoCoverInputRef.current) {
      videoCoverInputRef.current.value = '';
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadFeedback(null);

    if (!title.trim()) {
      setUploadFeedback({
        type: 'error',
        message: 'Informe o título da história antes de salvar.',
      });
      return;
    }
    if (!category) {
      setUploadFeedback({
        type: 'error',
        message:
          'Cadastre pelo menos uma categoria na aba "Categorias" antes de publicar uma história.',
      });
      return;
    }

    const trimmedVideoUrl = videoUrlInput.trim();
    const extractedVideoId = trimmedVideoUrl
      ? extractYouTubeVideoId(trimmedVideoUrl)
      : null;

    if (trimmedVideoUrl && !extractedVideoId) {
      setUploadFeedback({
        type: 'error',
        message:
          'Link do YouTube inválido. Cole um link completo (youtube.com/watch?v=..., youtu.be/..., /shorts/... ou /embed/...).',
      });
      return;
    }

    if (!selectedFile && !extractedVideoId) {
      setUploadFeedback({
        type: 'error',
        message:
          'Envie um arquivo PDF do gibi ou informe um link do YouTube (ou ambos) para publicar.',
      });
      return;
    }

    setUploading(true);
    try {
      const savedTitle = title.trim();
      const hasPdf = Boolean(selectedFile);
      const hasAudio = Boolean(selectedAudioFile);
      const hasVideo = Boolean(extractedVideoId);
      const hadCustomCover = Boolean(selectedVideoCoverFile);

      let pageCount = 0;
      let coverBlob: Blob | null = null;
      if (selectedFile) {
        const arrayBuffer = await selectedFile.arrayBuffer();
        const extracted = await extractPdfMetadataAndCover(arrayBuffer);
        pageCount = extracted.pageCount;
        coverBlob = extracted.coverBlob;
      }

      if (!hasPdf && hasVideo && onUploadVideoStory && !hasAudio) {
        await onUploadVideoStory({
          title: savedTitle,
          category,
          ageRange,
          isFree: accessType === 'gratis',
          isLaunch,
          videoUrl: trimmedVideoUrl,
          coverFile: selectedVideoCoverFile,
        });
      } else {
        await onUploadPdfStory({
          title: savedTitle,
          category,
          ageRange,
          isFree: accessType === 'gratis',
          isLaunch,
          pageCount,
          pdfFile: selectedFile,
          coverBlob,
          audioFile: selectedAudioFile,
          videoUrl: hasVideo ? trimmedVideoUrl : null,
          coverFile: !hasPdf ? selectedVideoCoverFile : null,
        });
      }

      setTitle('');
      setIsLaunch(false);
      setSelectedFile(null);
      setSelectedAudioFile(null);
      setVideoUrlInput('');
      setSelectedVideoCoverFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      if (audioFileInputRef.current) {
        audioFileInputRef.current.value = '';
      }
      if (videoCoverInputRef.current) {
        videoCoverInputRef.current.value = '';
      }

      const publishedParts: string[] = [];
      if (hasPdf) {
        publishedParts.push(
          `PDF (${pageCount} ${pageCount === 1 ? 'página' : 'páginas'})`
        );
      }
      if (hasAudio) {
        publishedParts.push('áudio MP3');
      }
      if (hasVideo) {
        publishedParts.push(`vídeo do YouTube (ID ${extractedVideoId})`);
      }

      setUploadFeedback({
        type: 'success',
        message: `História "${savedTitle}" publicada na estante com ${publishedParts.join(
          ' + '
        )}${
          !hasPdf && hasVideo
            ? hadCustomCover
              ? ' e capa personalizada'
              : ' e miniatura automática do YouTube'
            : ''
        }!`,
      });
    } catch (err) {
      setUploadFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível salvar a história no Supabase.',
      });
    } finally {
      setUploading(false);
    }
  };

  const startEditingStory = (story: Story) => {
    setUploadFeedback(null);
    setStoryListNotice(null);
    setEditError(null);
    setConfirmDeleteStoryId(null);
    setEditingStoryId(story.id);
    setEditTitle(story.title);
    setEditCategory(story.category);
    setEditAgeRange(story.ageRange);
    setEditAccessType(story.accessType);
    setEditIsLaunch(Boolean(story.isLaunch));
    setEditPdfFile(null);
    setEditAudioFile(null);
    setEditRemoveAudio(false);
    setEditVideoUrl(story.videoUrl ?? '');
    setEditRemoveVideo(false);
    setEditCoverFile(null);
    setEditUseYoutubeThumb(false);
    if (editPdfInputRef.current) {
      editPdfInputRef.current.value = '';
    }
    if (editAudioInputRef.current) {
      editAudioInputRef.current.value = '';
    }
    if (editCoverInputRef.current) {
      editCoverInputRef.current.value = '';
    }
  };

  const cancelEditingStory = () => {
    setEditingStoryId(null);
    setEditIsLaunch(false);
    setEditPdfFile(null);
    setEditAudioFile(null);
    setEditRemoveAudio(false);
    setEditVideoUrl('');
    setEditRemoveVideo(false);
    setEditCoverFile(null);
    setEditUseYoutubeThumb(false);
    setEditError(null);
    if (editPdfInputRef.current) {
      editPdfInputRef.current.value = '';
    }
    if (editAudioInputRef.current) {
      editAudioInputRef.current.value = '';
    }
    if (editCoverInputRef.current) {
      editCoverInputRef.current.value = '';
    }
  };

  const handleEditPdfFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setEditError(null);
    if (!file) {
      setEditPdfFile(null);
      return;
    }
    if (
      file.type !== 'application/pdf' &&
      !file.name.toLowerCase().endsWith('.pdf')
    ) {
      setEditPdfFile(null);
      if (editPdfInputRef.current) {
        editPdfInputRef.current.value = '';
      }
      setEditError('Por favor, selecione um arquivo no formato .pdf.');
      return;
    }
    if (file.size > MAX_PDF_SIZE_BYTES) {
      setEditPdfFile(null);
      if (editPdfInputRef.current) {
        editPdfInputRef.current.value = '';
      }
      setEditError('O arquivo PDF ultrapassa o limite máximo de 50 MB.');
      return;
    }
    setEditPdfFile(file);
  };

  const handleEditAudioFileChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0] ?? null;
    setEditError(null);
    if (!file) {
      setEditAudioFile(null);
      return;
    }
    const validationErr = validateMp3File(file);
    if (validationErr) {
      setEditAudioFile(null);
      if (editAudioInputRef.current) {
        editAudioInputRef.current.value = '';
      }
      setEditError(validationErr);
      return;
    }
    setEditAudioFile(file);
    setEditRemoveAudio(false);
  };

  const handleEditCoverFileChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0] ?? null;
    setEditError(null);
    if (!file) {
      setEditCoverFile(null);
      return;
    }
    const validationErr = validateCoverImageFile(file);
    if (validationErr) {
      setEditCoverFile(null);
      if (editCoverInputRef.current) {
        editCoverInputRef.current.value = '';
      }
      setEditError(validationErr);
      return;
    }
    setEditCoverFile(file);
    setEditUseYoutubeThumb(false);
  };

  const handleSaveStoryEdit = async (story: Story) => {
    setEditError(null);
    setStoryListNotice(null);

    if (!editTitle.trim()) {
      setEditError('O título da história não pode ficar vazio.');
      return;
    }

    const trimmedEditVideoUrl = editVideoUrl.trim();
    const detectedEditVideoId =
      !editRemoveVideo && trimmedEditVideoUrl
        ? extractYouTubeVideoId(trimmedEditVideoUrl)
        : null;

    if (!editRemoveVideo && trimmedEditVideoUrl && !detectedEditVideoId) {
      setEditError(
        'Link do YouTube inválido. Cole um link válido do YouTube (watch, youtu.be, shorts ou embed).'
      );
      return;
    }

    const finalHasPdf = hasPdfMedia(story) || Boolean(editPdfFile);
    const finalHasVideo = Boolean(detectedEditVideoId);
    const shouldRemoveVideo =
      editRemoveVideo ||
      (hasVideoMedia(story) && trimmedEditVideoUrl.length === 0);

    if (!finalHasPdf && !finalHasVideo) {
      setEditError(
        'A história precisa manter pelo menos um arquivo PDF ou um link de vídeo do YouTube.'
      );
      return;
    }

    setSavingStoryEdit(true);
    setBusyStoryId(story.id);
    try {
      let newPdfPageCount: number | undefined;
      let newPdfCoverBlob: Blob | null = null;
      if (editPdfFile) {
        const arrayBuffer = await editPdfFile.arrayBuffer();
        const extracted = await extractPdfMetadataAndCover(arrayBuffer);
        newPdfPageCount = extracted.pageCount;
        newPdfCoverBlob = extracted.coverBlob;
      }

      await onUpdateStory(story, {
        title: editTitle.trim(),
        category: editCategory || story.category,
        ageRange: editAgeRange,
        isFree: editAccessType === 'gratis',
        isLaunch: editIsLaunch,
        pdfFile: editPdfFile,
        coverBlob: newPdfCoverBlob,
        pageCount: newPdfPageCount,
        videoUrl: shouldRemoveVideo
          ? null
          : finalHasVideo
          ? trimmedEditVideoUrl
          : undefined,
        removeVideo: shouldRemoveVideo,
        coverFile: !finalHasPdf ? editCoverFile : null,
        useYoutubeThumbnail: !finalHasPdf ? editUseYoutubeThumb : false,
        audioFile: editAudioFile,
        removeAudio: editRemoveAudio,
      });
      // Automatically close the edit panel and display green confirmation in the list
      cancelEditingStory();
      setStoryListNotice({
        type: 'success',
        message: 'História atualizada com sucesso!',
      });
    } catch (err) {
      const exactMessage =
        err instanceof Error && err.message.trim()
          ? err.message
          : typeof err === 'string' && err.trim()
          ? err
          : 'Erro inesperado ao salvar as alterações no Supabase.';
      setEditError(exactMessage);
    } finally {
      setSavingStoryEdit(false);
      setBusyStoryId(null);
    }
  };

  const handleToggleStoryAccessClick = async (storyId: string) => {
    setStoryListNotice(null);
    setBusyStoryId(storyId);
    try {
      await onToggleStoryAccess(storyId);
    } catch (err) {
      setStoryListNotice({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Erro ao atualizar acesso da história.',
      });
    } finally {
      setBusyStoryId(null);
    }
  };

  const handleDeleteStoryConfirm = async (story: Story) => {
    setStoryListNotice(null);
    setBusyStoryId(story.id);
    try {
      await onDeleteStory(story);
      setConfirmDeleteStoryId(null);
      if (editingStoryId === story.id) {
        cancelEditingStory();
      }
      setStoryListNotice({
        type: 'success',
        message: `História "${story.title}" removida do banco e do Storage.`,
      });
    } catch (err) {
      setStoryListNotice({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Erro ao excluir história do Supabase.',
      });
    } finally {
      setBusyStoryId(null);
    }
  };

  const handleAddStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStudentFeedback(null);

    if (!studentName.trim()) {
      setStudentFeedback({
        type: 'error',
        message: 'Informe o nome do aluno ou responsável.',
      });
      return;
    }
    if (!isValidEmail(studentEmail)) {
      setStudentFeedback({
        type: 'error',
        message: 'Digite um endereço de e-mail válido.',
      });
      return;
    }

    const expiresAtIso = dateInputToExpiresAtIso(studentExpiresDate);

    setSavingStudent(true);
    try {
      await onAddStudent(
        studentEmail.trim().toLowerCase(),
        studentName.trim(),
        studentHasPass,
        expiresAtIso
      );
      const savedDateBR = formatExpiresAtBR(expiresAtIso);
      setStudentName('');
      setStudentEmail('');
      setStudentHasPass(true);
      setStudentExpiresTouched(false);
      setStudentExpiresDate(
        getDefaultExpiresDateInput(passSettings.durationMonths)
      );
      setStudentFeedback({
        type: 'success',
        message: savedDateBR
          ? `Aluno salvo no Supabase com validade até ${savedDateBR}!`
          : 'Aluno salvo na tabela students do Supabase!',
      });
    } catch (err) {
      setStudentFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível cadastrar o aluno.',
      });
    } finally {
      setSavingStudent(false);
    }
  };

  const handleToggleStudentPassClick = async (studentId: string) => {
    setStudentFeedback(null);
    try {
      await onToggleStudentPass(studentId);
    } catch (err) {
      setStudentFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Erro ao atualizar passe do aluno.',
      });
    }
  };

  const handleRenewStudentClick = async (student: StudentAccess) => {
    if (!onRenewStudent) return;
    setStudentFeedback(null);
    setRenewingStudentId(student.id);
    try {
      await onRenewStudent(student);
      setStudentFeedback({
        type: 'success',
        message: `Passe de ${student.name || student.email} renovado com +${formatDurationLabel(
          passSettings.durationMonths
        )}!`,
      });
    } catch (err) {
      setStudentFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Erro ao renovar passe do aluno.',
      });
    } finally {
      setRenewingStudentId(null);
    }
  };

  const handleStartEditStudentExpires = (student: StudentAccess) => {
    setStudentFeedback(null);
    setConfirmDeleteStudentId(null);
    setEditingExpiresStudentId(student.id);
    setEditingExpiresDate(toDateInputValue(student.expiresAt));
  };

  const handleSaveStudentExpires = async (student: StudentAccess) => {
    if (!onUpdateStudentExpiresAt) return;
    setStudentFeedback(null);
    setSavingExpiresStudentId(student.id);
    try {
      const nextIso = dateInputToExpiresAtIso(editingExpiresDate);
      await onUpdateStudentExpiresAt(student.id, nextIso);
      const formatted = formatExpiresAtBR(nextIso);
      setEditingExpiresStudentId(null);
      setStudentFeedback({
        type: 'success',
        message: formatted
          ? `Validade de ${student.name || student.email} atualizada para ${formatted}.`
          : `Data de vencimento removida para ${student.name || student.email}.`,
      });
    } catch (err) {
      setStudentFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Erro ao atualizar validade do aluno.',
      });
    } finally {
      setSavingExpiresStudentId(null);
    }
  };

  const handleDeleteStudentConfirm = async (student: StudentAccess) => {
    setStudentFeedback(null);
    try {
      await onDeleteStudent(student.id);
      setConfirmDeleteStudentId(null);
      setStudentFeedback({
        type: 'success',
        message: `Aluno ${student.email} removido com sucesso.`,
      });
    } catch (err) {
      setStudentFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Erro ao remover aluno.',
      });
    }
  };

  const handleAddCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCategoryFeedback(null);

    const validationError = validateCategoryName(newCategoryName, categories);
    if (validationError) {
      setCategoryFeedback({
        type: 'error',
        message: validationError,
      });
      return;
    }

    const cleanName = normalizeCategoryName(newCategoryName);
    setSavingCategory(true);
    try {
      await onAddCategory(cleanName);
      setNewCategoryName('');
      setCategoryFeedback({
        type: 'success',
        message: `Categoria "${cleanName}" salva no Supabase! Ela já aparece na Estante e no formulário de PDF.`,
      });
    } catch (err) {
      setCategoryFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível salvar a nova categoria.',
      });
    } finally {
      setSavingCategory(false);
    }
  };

  const handleStartEditCategory = (cat: CategoryItem) => {
    setCategoryFeedback(null);
    setConfirmDeleteCategoryId(null);
    setEditingCategoryId(cat.id);
    setEditingCategoryName(cat.name);
  };

  const handleSaveEditCategory = async (cat: CategoryItem) => {
    setCategoryFeedback(null);
    const validationError = validateCategoryName(
      editingCategoryName,
      categories,
      cat.id
    );
    if (validationError) {
      setCategoryFeedback({
        type: 'error',
        message: validationError,
      });
      return;
    }

    const cleanName = normalizeCategoryName(editingCategoryName);
    if (cleanName === cat.name) {
      setEditingCategoryId(null);
      return;
    }

    setSavingCategory(true);
    try {
      await onRenameCategory(cat.id, cleanName);
      const linkedCount = categoryCounts[cat.name] ?? 0;
      setEditingCategoryId(null);
      setCategoryFeedback({
        type: 'success',
        message:
          linkedCount > 0
            ? `Categoria renomeada para "${cleanName}" e ${linkedCount} ${
                linkedCount === 1
                  ? 'história vinculada foi atualizada'
                  : 'histórias vinculadas foram atualizadas'
              } automaticamente.`
            : `Categoria renomeada para "${cleanName}" com sucesso.`,
      });
    } catch (err) {
      setCategoryFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível renomear a categoria.',
      });
    } finally {
      setSavingCategory(false);
    }
  };

  const handleRequestDeleteCategory = (cat: CategoryItem) => {
    setCategoryFeedback(null);
    setEditingCategoryId(null);

    const check = canDeleteCategory(cat.name, stories);
    if (!check.allowed) {
      setConfirmDeleteCategoryId(null);
      setCategoryFeedback({
        type: 'error',
        message: `Não é possível excluir "${cat.name}" porque ${
          check.linkedCount === 1
            ? 'existe 1 história vinculada'
            : `existem ${check.linkedCount} histórias vinculadas`
        } a esta categoria. Renomeie a categoria ou exclua as histórias vinculadas primeiro.`,
      });
      return;
    }

    setConfirmDeleteCategoryId(cat.id);
  };

  const handleConfirmDeleteCategory = async (cat: CategoryItem) => {
    setCategoryFeedback(null);
    setSavingCategory(true);
    try {
      await onDeleteCategory(cat.id);
      setConfirmDeleteCategoryId(null);
      setCategoryFeedback({
        type: 'success',
        message: `Categoria "${cat.name}" excluída da tabela categories.`,
      });
    } catch (err) {
      setCategoryFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível excluir a categoria.',
      });
    } finally {
      setSavingCategory(false);
    }
  };

  // PIN Lock Screen
  if (!isUnlocked) {
    return (
      <div className="max-w-md mx-auto py-6 sm:py-10">
        <div className="rounded-3xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-6 sm:p-8 shadow-lg text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#005EB2]/15 dark:bg-[#005EB2]/35 text-[#005EB2] dark:text-[#FBD705] flex items-center justify-center">
            <KeyRound className="w-7 h-7" />
          </div>

          <div>
            <h1 className="font-display text-2xl font-bold text-[#022359] dark:text-[#E7F1F9]">
              {needsFirstRunSetup
                ? 'Configurar PIN Administrativo'
                : 'Painel Admin Shino School'}
            </h1>
            <p className="mt-1 text-sm text-[#022359]/75 dark:text-[#94A3B8]">
              {needsFirstRunSetup
                ? 'Defina seu PIN pessoal para proteger o painel (ou configure a variável VITE_ADMIN_PIN).'
                : 'Digite o PIN administrativo para gerenciar PDFs, categorias e acessos dos alunos.'}
            </p>
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-4">
            <div className="text-left">
              <label
                htmlFor="admin-pin-input"
                className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1.5"
              >
                {needsFirstRunSetup ? 'Novo PIN de acesso' : 'PIN de acesso'}
              </label>
              <input
                id="admin-pin-input"
                type="password"
                inputMode="numeric"
                maxLength={16}
                autoComplete="off"
                placeholder="••••"
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setPinError(null);
                }}
                className="w-full min-h-[48px] rounded-2xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] px-4 text-center font-mono text-xl tracking-[0.4em] text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
              />
            </div>

            {needsFirstRunSetup && (
              <div className="text-left">
                <label
                  htmlFor="admin-pin-confirm"
                  className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1.5"
                >
                  Confirmar PIN de acesso
                </label>
                <input
                  id="admin-pin-confirm"
                  type="password"
                  inputMode="numeric"
                  maxLength={16}
                  autoComplete="off"
                  placeholder="••••"
                  value={confirmPinInput}
                  onChange={(e) => {
                    setConfirmPinInput(e.target.value);
                    setPinError(null);
                  }}
                  className="w-full min-h-[48px] rounded-2xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] px-4 text-center font-mono text-xl tracking-[0.4em] text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                />
              </div>
            )}

            {pinError && (
              <p
                role="alert"
                className="text-xs font-bold text-[#C50606] dark:text-[#FC2E5E] flex items-center justify-center gap-1.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                {pinError}
              </p>
            )}

            <button
              type="submit"
              className="w-full min-h-[48px] rounded-2xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] text-[#08142B] font-display font-bold text-base flex items-center justify-center gap-2 shadow-md transition-all"
            >
              <Lock className="w-4 h-4" />
              {needsFirstRunSetup
                ? 'Salvar PIN e Entrar'
                : 'Entrar no Painel Admin'}
            </button>

            {onExitAdmin && (
              <button
                type="button"
                onClick={onExitAdmin}
                className="w-full min-h-[40px] rounded-xl text-xs font-bold text-[#022359]/65 dark:text-[#94A3B8] hover:text-[#005EB2] dark:hover:text-[#FBD705] transition-colors"
              >
                Voltar para a Estante
              </button>
            )}
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Admin Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#022359] dark:text-[#E7F1F9]">
            Painel Admin
          </h1>
          <p className="text-xs sm:text-sm font-semibold text-[#022359]/70 dark:text-[#94A3B8]">
            Gestão de gibis (PDFs e capas no Supabase), categorias e acessos dos
            alunos
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsUnlocked(false)}
          className="min-h-[40px] px-3.5 rounded-xl border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] bg-white dark:bg-[#112240] text-xs font-bold text-[#022359] dark:text-[#E7F1F9] inline-flex items-center gap-1.5 hover:border-[#FC2E5E] transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Bloquear PIN
        </button>
      </div>

      {/* Warning when Supabase env vars are missing */}
      {!isSupabaseReady && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FC2E5E]/15 border border-[#FC2E5E]/50 p-4 text-xs sm:text-sm font-bold text-[#C50606] dark:text-[#FBD705] flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#FC2E5E]" />
          <div>
            <p>Supabase ainda não configurado neste ambiente.</p>
            <p className="mt-0.5 font-semibold text-[#022359]/80 dark:text-[#E7F1F9]/85">
              Adicione <code className="font-mono">VITE_SUPABASE_URL</code> e{' '}
              <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> nas
              variáveis de ambiente para salvar histórias, categorias e alunos.
            </p>
          </div>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div
        role="tablist"
        aria-label="Seções do painel administrativo"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 p-1.5 rounded-2xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'upload'}
          onClick={() => setActiveSubTab('upload')}
          className={`min-h-[44px] px-3 py-2 rounded-xl font-display font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all ${
            activeSubTab === 'upload'
              ? 'bg-[#005EB2] dark:bg-[#1D6FD6] text-white shadow-sm'
              : 'text-[#022359] dark:text-[#E7F1F9] hover:bg-[#E7F1F9] dark:hover:bg-[#0B1A33]'
          }`}
        >
          <FileUp className="w-4 h-4 shrink-0" />
          <span className="truncate">Histórias</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'categorias'}
          onClick={() => setActiveSubTab('categorias')}
          className={`min-h-[44px] px-3 py-2 rounded-xl font-display font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all ${
            activeSubTab === 'categorias'
              ? 'bg-[#005EB2] dark:bg-[#1D6FD6] text-white shadow-sm'
              : 'text-[#022359] dark:text-[#E7F1F9] hover:bg-[#E7F1F9] dark:hover:bg-[#0B1A33]'
          }`}
        >
          <Tags className="w-4 h-4 shrink-0" />
          <span className="truncate">Categorias</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'alunos'}
          onClick={() => setActiveSubTab('alunos')}
          className={`min-h-[44px] px-3 py-2 rounded-xl font-display font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all ${
            activeSubTab === 'alunos'
              ? 'bg-[#005EB2] dark:bg-[#1D6FD6] text-white shadow-sm'
              : 'text-[#022359] dark:text-[#E7F1F9] hover:bg-[#E7F1F9] dark:hover:bg-[#0B1A33]'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span className="truncate">Alunos / Acessos</span>
        </button>
        <button
          type="button"
          role="tab"
          data-testid="admin-tab-plano"
          aria-selected={activeSubTab === 'plano'}
          onClick={() => setActiveSubTab('plano')}
          className={`min-h-[44px] px-3 py-2 rounded-xl font-display font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all ${
            activeSubTab === 'plano'
              ? 'bg-[#005EB2] dark:bg-[#1D6FD6] text-white shadow-sm'
              : 'text-[#022359] dark:text-[#E7F1F9] hover:bg-[#E7F1F9] dark:hover:bg-[#0B1A33]'
          }`}
        >
          <CreditCard className="w-4 h-4 shrink-0" />
          <span className="truncate">Preço / Plano</span>
        </button>
      </div>

      {/* SUB-TAB 1: Upload PDF & Manage Stories */}
      {activeSubTab === 'upload' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Upload Form (PDF + optional MP3 + optional YouTube Video on the same screen) */}
          <section className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-5 sm:p-6 shadow-sm space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#022359] dark:text-[#E7F1F9]">
                Nova História
              </h2>
              <p className="mt-0.5 text-xs font-semibold text-[#022359]/70 dark:text-[#94A3B8]">
                Envie PDF, áudio MP3 e/ou vídeo do YouTube na mesma história.
              </p>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="story-title"
                  className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1.5"
                >
                  Título da História
                </label>
                <input
                  id="story-title"
                  type="text"
                  placeholder="Ex.: As Aventuras de Luísa no Jardim"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] px-3.5 text-sm font-semibold text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="story-category"
                    className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1.5"
                  >
                    Categoria
                  </label>
                  <select
                    id="story-category"
                    data-testid="upload-category-select"
                    value={category}
                    onChange={(e) => {
                      const nextCategory = e.target.value as StoryCategory;
                      setCategory(nextCategory);
                      setStoryCategoryFilter(nextCategory || 'Todas');
                    }}
                    disabled={categories.length === 0}
                    className="w-full min-h-[44px] rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] px-3 text-sm font-semibold text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705] disabled:opacity-60"
                  >
                    {categories.length === 0 ? (
                      <option value="">Cadastre uma categoria</option>
                    ) : (
                      categories.map((cat) => (
                        <option key={cat.id} value={cat.name}>
                          {cat.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="story-age"
                    className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1.5"
                  >
                    Faixa Etária
                  </label>
                  <select
                    id="story-age"
                    data-testid="upload-age-select"
                    value={ageRange}
                    onChange={(e) => {
                      const nextAge = e.target.value as AgeRange;
                      setAgeRange(nextAge);
                      setStoryAgeFilter(nextAge);
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] px-3 text-sm font-semibold text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                  >
                    <option value="5-7 anos">5-7 anos</option>
                    <option value="8-10 anos">8-10 anos</option>
                  </select>
                </div>
              </div>

              {/* Access Type Switch: Grátis vs Exclusivo */}
              <div className="rounded-2xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wide text-[#022359] dark:text-[#E7F1F9]">
                    Tipo de Acesso
                  </p>
                  <p className="text-xs font-semibold text-[#022359]/75 dark:text-[#94A3B8]">
                    {accessType === 'gratis'
                      ? 'Grátis — aberto para todas as crianças'
                      : 'Exclusivo — liberado para alunos com Passe Ativo'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={accessType === 'exclusivo'}
                  aria-label="Alternar tipo de acesso entre Grátis e Exclusivo"
                  onClick={() =>
                    setAccessType((prev) =>
                      prev === 'gratis' ? 'exclusivo' : 'gratis'
                    )
                  }
                  className={`relative w-14 h-8 rounded-full transition-colors shrink-0 ${
                    accessType === 'exclusivo' ? 'bg-[#FC2E5E]' : 'bg-[#16A34A]'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
                      accessType === 'exclusivo'
                        ? 'translate-x-6'
                        : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Manual Launch Highlight Switch */}
              <div className="rounded-2xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wide text-[#022359] dark:text-[#E7F1F9]">
                    ✨ Destacar como Lançamento
                  </p>
                  <p className="text-xs font-semibold text-[#022359]/75 dark:text-[#94A3B8]">
                    {isLaunch
                      ? 'Ativo — aparece em destaque no topo e no filtro Lançamentos'
                      : 'Opcional — histórias novas já entram automaticamente por 14 dias'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isLaunch}
                  data-testid="create-story-launch-toggle"
                  aria-label="Destacar esta história como Lançamento"
                  onClick={() => setIsLaunch((prev) => !prev)}
                  className={`relative w-14 h-8 rounded-full transition-colors shrink-0 ${
                    isLaunch
                      ? 'bg-[#D97706] dark:bg-[#F59E0B]'
                      : 'bg-[#94A3B8]/60 dark:bg-[#243B61]'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
                      isLaunch ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* 1. Optional PDF File Picker (required only if no YouTube video) */}
              <div>
                <label
                  htmlFor="story-pdf-file"
                  className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1.5"
                >
                  Arquivo PDF do Gibi (.pdf) — Opcional
                </label>
                <div className="rounded-2xl border-2 border-dashed border-[#005EB2]/55 dark:border-[#FBD705]/50 bg-[#E7F1F9]/60 dark:bg-[#0B1A33]/70 p-3.5 text-center">
                  <input
                    ref={fileInputRef}
                    id="story-pdf-file"
                    data-testid="story-pdf-input"
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handleFileChange}
                    className="block w-full text-xs text-[#022359] dark:text-[#E7F1F9] file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#005EB2] file:text-white hover:file:bg-[#004c91] cursor-pointer"
                  />
                  {selectedFile ? (
                    <div className="mt-2 flex items-center justify-center gap-2 text-xs font-bold text-[#005EB2] dark:text-[#FBD705]">
                      <FileText className="w-4 h-4 shrink-0" />
                      <span className="truncate max-w-[200px]">
                        {selectedFile.name} (
                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)
                      </span>
                      <button
                        type="button"
                        onClick={handleClearSelectedPdf}
                        aria-label="Remover arquivo PDF selecionado"
                        className="px-2 py-0.5 rounded-lg bg-[#FC2E5E]/15 text-[#C50606] dark:text-[#FC2E5E] text-[11px] font-extrabold hover:bg-[#FC2E5E]/25"
                      >
                        Limpar
                      </button>
                    </div>
                  ) : (
                    <p className="mt-2 text-[11px] font-semibold text-[#022359]/65 dark:text-[#94A3B8]">
                      Obrigatório se não houver vídeo. A capa (Página 1) é gerada
                      automaticamente.
                    </p>
                  )}
                </div>
              </div>

              {/* 2. Optional MP3 Narration Audio Picker */}
              <div>
                <label
                  htmlFor="story-audio-file"
                  className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1.5"
                >
                  Áudio da Narração (.mp3) — Opcional
                </label>
                <div className="rounded-2xl border border-dashed border-[#005EB2]/45 dark:border-[#3B598A] bg-[#E7F1F9]/55 dark:bg-[#0B1A33]/70 p-3.5 text-center">
                  <input
                    ref={audioFileInputRef}
                    id="story-audio-file"
                    data-testid="story-audio-input"
                    type="file"
                    accept="audio/mpeg,.mp3"
                    onChange={handleAudioFileChange}
                    className="block w-full text-xs text-[#022359] dark:text-[#E7F1F9] file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#1D6FD6] file:text-white hover:file:bg-[#257BE6] cursor-pointer"
                  />
                  {selectedAudioFile ? (
                    <div className="mt-2 flex items-center justify-center gap-2 text-xs font-bold text-[#005EB2] dark:text-[#FBD705]">
                      <Headphones className="w-4 h-4 shrink-0" />
                      <span className="truncate max-w-[200px]">
                        {selectedAudioFile.name} (
                        {(selectedAudioFile.size / (1024 * 1024)).toFixed(2)}{' '}
                        MB)
                      </span>
                      <button
                        type="button"
                        onClick={handleClearSelectedAudio}
                        aria-label="Remover áudio MP3 selecionado"
                        className="px-2 py-0.5 rounded-lg bg-[#FC2E5E]/15 text-[#C50606] dark:text-[#FC2E5E] text-[11px] font-extrabold hover:bg-[#FC2E5E]/25"
                      >
                        Limpar
                      </button>
                    </div>
                  ) : (
                    <p className="mt-2 text-[11px] font-semibold text-[#022359]/65 dark:text-[#94A3B8]">
                      Narração em MP3 para acompanhar a leitura do gibi no leitor.
                    </p>
                  )}
                </div>
              </div>

              {/* 3. Optional YouTube Unlisted Video Link Input + Live ID/Thumbnail Preview */}
              {(() => {
                const detectedVideoId = extractYouTubeVideoId(videoUrlInput);
                return (
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor="story-video-url"
                        className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8]"
                      >
                        Link do Vídeo no YouTube (Não listado) — Opcional
                      </label>
                      {videoUrlInput.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setVideoUrlInput('');
                            setUploadFeedback(null);
                          }}
                          className="text-[11px] font-extrabold text-[#C50606] dark:text-[#FC2E5E] hover:underline"
                        >
                          Limpar
                        </button>
                      )}
                    </div>
                    <input
                      id="story-video-url"
                      data-testid="story-video-url-input"
                      type="url"
                      placeholder="https://www.youtube.com/watch?v=... ou https://youtu.be/..."
                      value={videoUrlInput}
                      onChange={(e) => {
                        setVideoUrlInput(e.target.value);
                        setUploadFeedback(null);
                      }}
                      className="w-full min-h-[44px] rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] px-3.5 text-sm font-semibold text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                    />
                    {videoUrlInput.trim().length > 0 &&
                      (detectedVideoId ? (
                        <div
                          data-testid="upload-youtube-preview"
                          className="mt-2.5 rounded-xl bg-[#E7F1F9]/80 dark:bg-[#0B1A33] border border-[#16A34A]/35 p-2.5 flex items-center gap-3"
                        >
                          <img
                            src={
                              buildYouTubeThumbnailUrl(detectedVideoId) ??
                              undefined
                            }
                            alt="Miniatura do vídeo no YouTube"
                            referrerPolicy="no-referrer"
                            className="w-20 h-12 rounded-lg object-cover shrink-0 border border-[#C4DCF2] dark:border-[#243B61]"
                          />
                          <div className="min-w-0 text-left">
                            <p className="text-[11px] font-extrabold text-[#15803D] dark:text-[#4ADE80] flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              Vídeo identificado
                            </p>
                            <p className="text-[11px] font-mono font-bold text-[#022359]/75 dark:text-[#CBD5E1] truncate">
                              ID: {detectedVideoId}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-1.5 text-[11px] font-bold text-[#C50606] dark:text-[#FC2E5E] flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          Não foi possível identificar o ID do vídeo. Aceita
                          links watch?v=, youtu.be/, shorts/ ou embed/.
                        </p>
                      ))}
                  </div>
                );
              })()}

              {/* Optional Custom Cover Image Upload (shown for video-only stories without a PDF) */}
              {!selectedFile && extractYouTubeVideoId(videoUrlInput) && (
                <div>
                  <label
                    htmlFor="story-video-cover"
                    className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1.5"
                  >
                    Capa (imagem) — Opcional
                  </label>
                  <div className="rounded-2xl border border-dashed border-[#005EB2]/45 dark:border-[#3B598A] bg-[#E7F1F9]/55 dark:bg-[#0B1A33]/70 p-3.5 text-center">
                    <input
                      ref={videoCoverInputRef}
                      id="story-video-cover"
                      data-testid="story-video-cover-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif"
                      onChange={handleVideoCoverFileChange}
                      className="block w-full text-xs text-[#022359] dark:text-[#E7F1F9] file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#1D6FD6] file:text-white hover:file:bg-[#257BE6] cursor-pointer"
                    />
                    {selectedVideoCoverFile ? (
                      <div className="mt-2 flex items-center justify-center gap-2 text-xs font-bold text-[#005EB2] dark:text-[#FBD705]">
                        <ImageIcon className="w-4 h-4 shrink-0" />
                        <span className="truncate max-w-[200px]">
                          {selectedVideoCoverFile.name}
                        </span>
                        <button
                          type="button"
                          onClick={handleClearSelectedVideoCover}
                          aria-label="Remover capa personalizada selecionada"
                          className="px-2 py-0.5 rounded-lg bg-[#FC2E5E]/15 text-[#C50606] dark:text-[#FC2E5E] text-[11px] font-extrabold hover:bg-[#FC2E5E]/25"
                        >
                          Limpar
                        </button>
                      </div>
                    ) : (
                      <p className="mt-2 text-[11px] font-semibold text-[#022359]/65 dark:text-[#94A3B8]">
                        Se ficar vazio, usaremos automaticamente a miniatura do
                        YouTube como capa na estante.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {uploadFeedback && (
                <div
                  role="alert"
                  data-testid="upload-story-feedback"
                  className={`rounded-xl p-3 text-xs font-bold flex items-start gap-2 ${
                    uploadFeedback.type === 'success'
                      ? 'bg-[#16A34A]/15 text-[#15803D] dark:text-[#4ADE80]'
                      : 'bg-[#FC2E5E]/15 text-[#C50606] dark:text-[#FC2E5E]'
                  }`}
                >
                  {uploadFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{uploadFeedback.message}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={uploading}
                data-testid="upload-story-submit"
                className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] disabled:opacity-60 text-[#08142B] font-display font-bold text-base inline-flex items-center justify-center gap-2 shadow-md transition-all"
              >
                {uploading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Salvando história no Supabase...
                  </>
                ) : !selectedFile && extractYouTubeVideoId(videoUrlInput) ? (
                  <>
                    <Video className="w-5 h-5" />
                    Publicar Vídeo na Estante
                  </>
                ) : (
                  <>
                    <FileUp className="w-5 h-5" />
                    Publicar História na Estante
                  </>
                )}
              </button>
            </form>
          </section>

          {/* Registered Stories Management List */}
          {(() => {
            const categoryFilteredStories = filterStoriesByCategory(
              stories,
              storyCategoryFilter
            );
            const ageCountsInCategory = countStoriesByAgeRange(
              categoryFilteredStories
            );
            const filteredAdminStories = filterStories(stories, {
              category: storyCategoryFilter,
              ageRange: storyAgeFilter,
              searchQuery: storySearchQuery,
            });
            const hasActiveAdminFilter =
              storyCategoryFilter !== 'Todas' ||
              storyAgeFilter !== 'Todas idades' ||
              storySearchQuery.trim().length > 0;
            const filterTabs: { name: CategoryFilter; count: number }[] = [
              { name: 'Todas', count: stories.length },
              ...categories.map((cat) => ({
                name: cat.name as CategoryFilter,
                count: categoryCounts[cat.name] ?? 0,
              })),
            ];
            const ageFilterTabs: { name: AgeRangeFilter; count: number }[] = [
              { name: 'Todas idades', count: categoryFilteredStories.length },
              ...AGE_RANGE_OPTIONS.map((age) => ({
                name: age as AgeRangeFilter,
                count: ageCountsInCategory[age] ?? 0,
              })),
            ];

            return (
              <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-5 sm:p-6 shadow-sm space-y-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-[#022359] dark:text-[#E7F1F9]">
                    Histórias Cadastradas
                  </h2>
                  <span
                    data-testid="admin-stories-count"
                    className="text-xs font-bold text-[#022359]/65 dark:text-[#94A3B8] tabular-nums"
                  >
                    {!hasActiveAdminFilter
                      ? `${stories.length} no catálogo`
                      : `${filteredAdminStories.length} de ${stories.length} no catálogo`}
                  </span>
                </div>

                {/* Dynamic Wrapping Category Filter Pills (100% visible across multiple lines) */}
                <div className="space-y-2.5">
                  <div
                    data-testid="admin-stories-category-filters"
                    role="group"
                    aria-label="Filtrar histórias cadastradas por categoria"
                    className="flex flex-wrap items-center gap-2 w-full"
                  >
                    {filterTabs.map((tab) => {
                      const isActive = storyCategoryFilter === tab.name;
                      return (
                        <button
                          key={tab.name}
                          type="button"
                          aria-pressed={isActive}
                          data-testid={`admin-story-filter-${tab.name}`}
                          onClick={() => setStoryCategoryFilter(tab.name)}
                          className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-all tabular-nums ${
                            isActive
                              ? 'bg-[#005EB2] dark:bg-[#0A66C2] text-white border-[#005EB2] dark:border-[#3888E0] shadow-xs'
                              : 'bg-[#E7F1F9] dark:bg-[#0B1A33] text-[#022359] dark:text-[#E2E8F0] border-[#C4DCF2] dark:border-[#243B61] hover:border-[#005EB2] dark:hover:border-[#3B598A] dark:hover:text-white'
                          }`}
                        >
                          {tab.name} ({tab.count})
                        </button>
                      );
                    })}
                  </div>

                  {/* Discreet Wrapping Age-Range Filter Pills (synced with upload form select) */}
                  <div
                    data-testid="admin-stories-age-filters"
                    role="group"
                    aria-label="Filtrar histórias cadastradas por faixa etária"
                    className="flex flex-wrap items-center gap-1.5 w-full"
                  >
                    {ageFilterTabs.map((tab) => {
                      const isActive = storyAgeFilter === tab.name;
                      return (
                        <button
                          key={tab.name}
                          type="button"
                          aria-pressed={isActive}
                          data-testid={`admin-story-age-filter-${tab.name}`}
                          onClick={() => setStoryAgeFilter(tab.name)}
                          className={`min-h-[30px] px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap border transition-all tabular-nums ${
                            isActive
                              ? 'bg-[#022359] dark:bg-[#FBD705] text-white dark:text-[#08142B] border-[#022359] dark:border-[#FBD705] shadow-xs'
                              : 'bg-[#E7F1F9]/75 dark:bg-[#0B1A33]/80 text-[#022359]/80 dark:text-[#CBD5E1] border-[#C4DCF2]/85 dark:border-[#243B61]/85 hover:border-[#005EB2] dark:hover:border-[#FBD705]/70 dark:hover:text-white'
                          }`}
                        >
                          {tab.name} ({tab.count})
                        </button>
                      );
                    })}
                  </div>

                  {/* Optional Quick Title Search */}
                  <div className="relative w-full">
                    <Search
                      aria-hidden="true"
                      className="w-4 h-4 text-[#022359]/50 dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                    <input
                      type="text"
                      enterKeyHint="search"
                      data-testid="admin-story-search-input"
                      aria-label="Buscar história cadastrada pelo título"
                      placeholder="Buscar título..."
                      value={storySearchQuery}
                      onChange={(e) => setStorySearchQuery(e.target.value)}
                      className="w-full min-h-[38px] rounded-xl bg-[#E7F1F9]/75 dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.18)] pl-9 pr-9 text-xs font-semibold text-[#022359] dark:text-[#E7F1F9] placeholder:text-[#022359]/50 dark:placeholder:text-[#94A3B8]/80 focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                    />
                    {storySearchQuery.trim().length > 0 && (
                      <button
                        type="button"
                        onClick={() => setStorySearchQuery('')}
                        aria-label="Limpar busca por título"
                        data-testid="admin-story-search-clear"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#022359]/60 dark:text-[#94A3B8] hover:text-[#022359] dark:hover:text-white transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {storyListNotice && (
                  <div
                    role="status"
                    aria-live="polite"
                    data-testid="story-list-notice"
                    className={`rounded-xl p-3 text-xs font-bold flex items-start justify-between gap-2 border ${
                      storyListNotice.type === 'success'
                        ? 'bg-[#16A34A]/15 border-[#16A34A]/35 text-[#15803D] dark:text-[#4ADE80]'
                        : 'bg-[#FC2E5E]/15 border-[#FC2E5E]/35 text-[#C50606] dark:text-[#FC2E5E]'
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      {storyListNotice.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <span className="break-words">{storyListNotice.message}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStoryListNotice(null)}
                      aria-label="Fechar notificação"
                      className="p-0.5 rounded hover:opacity-75 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {stories.length === 0 ? (
                  <p className="text-sm text-[#022359]/70 dark:text-[#94A3B8] py-6 text-center">
                    Nenhuma história publicada no Supabase ainda. Envie o primeiro
                    PDF ao lado!
                  </p>
                ) : filteredAdminStories.length === 0 ? (
                  <div className="py-6 text-center space-y-2.5">
                    <p className="text-sm text-[#022359]/70 dark:text-[#94A3B8]">
                      Nenhuma história encontrada
                      {storyCategoryFilter !== 'Todas' && (
                        <>
                          {' '}
                          em{' '}
                          <strong className="text-[#022359] dark:text-[#F1F5F9]">
                            {storyCategoryFilter}
                          </strong>
                        </>
                      )}
                      {storyAgeFilter !== 'Todas idades' && (
                        <>
                          {' '}
                          para{' '}
                          <strong className="text-[#022359] dark:text-[#F1F5F9]">
                            {storyAgeFilter}
                          </strong>
                        </>
                      )}
                      {storySearchQuery.trim() && (
                        <>
                          {' '}
                          com{' '}
                          <strong className="text-[#022359] dark:text-[#F1F5F9]">
                            &ldquo;{storySearchQuery.trim()}&rdquo;
                          </strong>
                        </>
                      )}
                      .
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setStoryCategoryFilter('Todas');
                        setStoryAgeFilter('Todas idades');
                        setStorySearchQuery('');
                      }}
                      className="min-h-[36px] px-3.5 rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[#243B61] text-xs font-bold text-[#005EB2] dark:text-[#FBD705] hover:border-[#005EB2] dark:hover:border-[#FBD705] transition-colors"
                    >
                      Ver todas ({stories.length})
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[#D5E6F6] dark:divide-[rgba(148,163,184,0.14)]">
                    {filteredAdminStories.map((story) => {
                      const isFree = story.accessType === 'gratis';
                      const hasPdf = hasPdfMedia(story);
                      const hasVideo = hasVideoMedia(story);
                      const hasBoth = hasBothMedia(story);
                      const videoOnly = isVideoOnlyStory(story);
                      const isConfirming = confirmDeleteStoryId === story.id;
                      const isEditing = editingStoryId === story.id;
                      const isBusy = busyStoryId === story.id;

                      return (
                        <div key={story.id} className="py-3.5 first:pt-0 last:pb-0 space-y-3">
                      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-11 aspect-[3/4] rounded-lg overflow-hidden shrink-0 border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)]">
                            <StoryCoverArt story={story} />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <p className="font-display font-bold text-sm text-[#022359] dark:text-[#E7F1F9] truncate max-w-full">
                                {story.title}
                              </p>
                              {story.audioUrl && (
                                <span
                                  data-testid="story-audio-badge"
                                  title="Esta história possui narração em MP3 salva"
                                  className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#1D6FD6]/15 dark:bg-[#1D6FD6]/25 border border-[#1D6FD6]/25 text-[#005EB2] dark:text-[#93C5FD] text-[10px] font-extrabold whitespace-nowrap"
                                >
                                  🎵 Áudio
                                </span>
                              )}
                              {hasVideo && (
                                <span
                                  data-testid="story-video-badge-admin"
                                  title="Esta história possui vídeo do YouTube vinculado"
                                  className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FC2E5E]/15 dark:bg-[#FC2E5E]/25 border border-[#FC2E5E]/30 text-[#C50606] dark:text-[#FDA4AF] text-[10px] font-extrabold whitespace-nowrap"
                                >
                                  🎬 Vídeo
                                </span>
                              )}
                              {Boolean(story.isLaunch) && (
                                <span
                                  data-testid="story-launch-badge-admin"
                                  title="Marcada manualmente como Lançamento"
                                  className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FBD705]/25 dark:bg-[#FBD705]/20 border border-[#D97706]/35 dark:border-[#FBD705]/40 text-[#92400E] dark:text-[#FBD705] text-[10px] font-extrabold whitespace-nowrap"
                                >
                                  ✨ Lançamento
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-semibold text-[#022359]/65 dark:text-[#94A3B8] truncate">
                              {story.category} · {story.ageRange} ·{' '}
                              {hasPdf
                                ? `${story.pageCount} ${
                                    story.pageCount === 1 ? 'pág.' : 'págs.'
                                  }${hasVideo ? ' · Vídeo' : ''}`
                                : 'Vídeo'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap">
                          <button
                            type="button"
                            onClick={() => onPreviewStory(story)}
                            aria-label={
                              videoOnly
                                ? `Assistir vídeo ${story.title}`
                                : hasBoth
                                ? `Abrir opções de leitura ou vídeo para ${story.title}`
                                : `Abrir leitor para ${story.title}`
                            }
                            className="min-h-[38px] px-2.5 rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] text-[#005EB2] dark:text-[#FBD705] hover:opacity-90 text-xs font-bold inline-flex items-center gap-1"
                          >
                            {videoOnly ? (
                              <>
                                <Play className="w-3.5 h-3.5 fill-current" />
                                Assistir
                              </>
                            ) : (
                              <>
                                <BookOpen className="w-3.5 h-3.5" />
                                {hasBoth ? 'Abrir' : 'Ler'}
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              isEditing
                                ? cancelEditingStory()
                                : startEditingStory(story)
                            }
                            aria-label={`Editar história ${story.title}`}
                            className={`min-h-[38px] px-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition-colors disabled:opacity-60 ${
                              isEditing
                                ? 'bg-[#1D6FD6] text-white'
                                : 'bg-[#E7F1F9] dark:bg-[#0B1A33] text-[#022359] dark:text-[#E2E8F0] hover:opacity-90'
                            }`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Editar
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleToggleStoryAccessClick(story.id)
                            }
                            aria-label={`Alternar acesso de ${story.title}, atualmente ${
                              isFree ? 'Grátis' : 'Exclusivo'
                            }`}
                            className={`min-h-[38px] px-3 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap disabled:opacity-60 ${
                              isFree
                                ? 'bg-[#16A34A] text-white hover:bg-[#15803D]'
                                : 'bg-[#FC2E5E] text-white hover:bg-[#e11d48]'
                            }`}
                          >
                            {isFree ? 'GRÁTIS' : 'EXCLUSIVO'}
                          </button>

                          {isConfirming ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDeleteStoryConfirm(story)}
                                aria-label={`Confirmar exclusão de ${story.title}`}
                                className="min-h-[38px] px-2.5 rounded-xl bg-[#C50606] text-white text-xs font-bold disabled:opacity-60"
                              >
                                {isBusy ? 'Excluindo...' : 'Excluir'}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteStoryId(null)}
                                className="min-h-[38px] px-2 rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] text-xs font-bold"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteStoryId(story.id)}
                              aria-label={`Excluir história ${story.title}`}
                              className="min-h-[38px] min-w-[38px] rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] text-[#C50606] dark:text-[#FC2E5E] hover:bg-[#FC2E5E] hover:text-white flex items-center justify-center transition-colors disabled:opacity-60"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Inline Edit Story Panel (All media fields visible & preserved independently) */}
                      {isEditing && (
                        <div
                          data-testid="edit-story-panel"
                          className="rounded-2xl bg-[#E7F1F9]/75 dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.18)] p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-extrabold uppercase tracking-wide text-[#005EB2] dark:text-[#FBD705]">
                              Editar História (PDF, Áudio MP3 e Vídeo)
                            </p>
                            <button
                              type="button"
                              onClick={cancelEditingStory}
                              aria-label="Fechar edição"
                              className="p-1 rounded-lg text-[#022359]/70 dark:text-[#94A3B8] hover:bg-white/60 dark:hover:bg-[#112240]"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="sm:col-span-2">
                              <label
                                htmlFor={`edit-title-${story.id}`}
                                className="block text-[11px] font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1"
                              >
                                Título
                              </label>
                              <input
                                id={`edit-title-${story.id}`}
                                type="text"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                className="w-full min-h-[40px] rounded-xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[#243B61] px-3 text-sm font-semibold text-[#022359] dark:text-[#F1F5F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                              />
                            </div>

                            <div>
                              <label
                                htmlFor={`edit-cat-${story.id}`}
                                className="block text-[11px] font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1"
                              >
                                Categoria
                              </label>
                              <select
                                id={`edit-cat-${story.id}`}
                                value={editCategory}
                                onChange={(e) =>
                                  setEditCategory(
                                    e.target.value as StoryCategory
                                  )
                                }
                                className="w-full min-h-[40px] rounded-xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[#243B61] px-3 text-sm font-semibold text-[#022359] dark:text-[#F1F5F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                              >
                                {categories.map((cat) => (
                                  <option key={cat.id} value={cat.name}>
                                    {cat.name}
                                  </option>
                                ))}
                                {!categories.some(
                                  (c) => c.name === editCategory
                                ) &&
                                  editCategory && (
                                    <option value={editCategory}>
                                      {editCategory}
                                    </option>
                                  )}
                              </select>
                            </div>

                            <div>
                              <label
                                htmlFor={`edit-age-${story.id}`}
                                className="block text-[11px] font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1"
                              >
                                Faixa Etária
                              </label>
                              <select
                                id={`edit-age-${story.id}`}
                                value={editAgeRange}
                                onChange={(e) =>
                                  setEditAgeRange(e.target.value as AgeRange)
                                }
                                className="w-full min-h-[40px] rounded-xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[#243B61] px-3 text-sm font-semibold text-[#022359] dark:text-[#F1F5F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                              >
                                <option value="5-7 anos">5-7 anos</option>
                                <option value="8-10 anos">8-10 anos</option>
                              </select>
                            </div>

                            {/* Access Type Switch inside Edit Panel */}
                            <div className="sm:col-span-2 rounded-xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[#243B61] px-3 py-2.5 flex items-center justify-between gap-3">
                              <div>
                                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#022359] dark:text-[#E7F1F9]">
                                  Tipo de Acesso
                                </p>
                                <p className="text-[11px] font-semibold text-[#022359]/70 dark:text-[#94A3B8]">
                                  {editAccessType === 'gratis'
                                    ? 'Grátis — liberado para todos'
                                    : 'Exclusivo — requer Passe Ativo'}
                                </p>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={editAccessType === 'exclusivo'}
                                aria-label="Alternar acesso na edição entre Grátis e Exclusivo"
                                onClick={() =>
                                  setEditAccessType((prev) =>
                                    prev === 'gratis' ? 'exclusivo' : 'gratis'
                                  )
                                }
                                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                                  editAccessType === 'exclusivo'
                                    ? 'bg-[#FC2E5E]'
                                    : 'bg-[#16A34A]'
                                }`}
                              >
                                <span
                                  className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
                                    editAccessType === 'exclusivo'
                                      ? 'translate-x-5'
                                      : 'translate-x-0'
                                  }`}
                                />
                              </button>
                            </div>

                            {/* Manual Launch Highlight Switch inside Edit Panel */}
                            <div className="sm:col-span-2 rounded-xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[#243B61] px-3 py-2.5 flex items-center justify-between gap-3">
                              <div>
                                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#022359] dark:text-[#E7F1F9]">
                                  ✨ Destacar como Lançamento
                                </p>
                                <p className="text-[11px] font-semibold text-[#022359]/70 dark:text-[#94A3B8]">
                                  {editIsLaunch
                                    ? 'Destacada manualmente como Lançamento na estante'
                                    : 'Desativado — histórias novas entram automaticamente por 14 dias'}
                                </p>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={editIsLaunch}
                                data-testid="edit-story-launch-toggle"
                                aria-label="Destacar esta história como Lançamento na edição"
                                onClick={() =>
                                  setEditIsLaunch((prev) => !prev)
                                }
                                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                                  editIsLaunch
                                    ? 'bg-[#D97706] dark:bg-[#F59E0B]'
                                    : 'bg-[#94A3B8]/60 dark:bg-[#243B61]'
                                }`}
                              >
                                <span
                                  className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
                                    editIsLaunch
                                      ? 'translate-x-5'
                                      : 'translate-x-0'
                                  }`}
                                />
                              </button>
                            </div>
                          </div>

                          {/* 1. PDF Section in Edit Mode (preserved automatically unless replaced) */}
                          <div className="rounded-xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <label
                                htmlFor={`edit-pdf-${story.id}`}
                                className="text-[11px] font-extrabold uppercase tracking-wide text-[#022359]/80 dark:text-[#94A3B8] inline-flex items-center gap-1.5"
                              >
                                <FileText className="w-3.5 h-3.5 text-[#1D6FD6] dark:text-[#FBD705]" />
                                Arquivo PDF do Gibi (.pdf)
                              </label>
                              {hasPdf && !editPdfFile && (
                                <span className="text-[11px] font-bold text-[#15803D] dark:text-[#4ADE80]">
                                  PDF atual mantido ({story.pageCount}{' '}
                                  {story.pageCount === 1 ? 'pág.' : 'págs.'})
                                </span>
                              )}
                            </div>
                            <input
                              ref={editPdfInputRef}
                              id={`edit-pdf-${story.id}`}
                              data-testid="edit-pdf-input"
                              type="file"
                              accept="application/pdf,.pdf"
                              onChange={handleEditPdfFileChange}
                              className="block w-full text-xs text-[#022359] dark:text-[#E7F1F9] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#005EB2] file:text-white hover:file:bg-[#004c91] cursor-pointer"
                            />
                            {editPdfFile && (
                              <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#005EB2] dark:text-[#FBD705]">
                                <span className="truncate">
                                  Novo PDF: {editPdfFile.name} (
                                  {(
                                    editPdfFile.size /
                                    (1024 * 1024)
                                  ).toFixed(2)}{' '}
                                  MB)
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditPdfFile(null);
                                    if (editPdfInputRef.current) {
                                      editPdfInputRef.current.value = '';
                                    }
                                  }}
                                  className="text-[11px] text-[#C50606] dark:text-[#FC2E5E] hover:underline shrink-0"
                                >
                                  Limpar
                                </button>
                              </div>
                            )}
                          </div>

                          {/* 2. Optional MP3 Narration Section in Edit Mode */}
                          <div className="rounded-xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-3 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <label
                                htmlFor={`edit-audio-${story.id}`}
                                className="text-[11px] font-extrabold uppercase tracking-wide text-[#022359]/80 dark:text-[#94A3B8] inline-flex items-center gap-1.5"
                              >
                                <Headphones className="w-3.5 h-3.5 text-[#1D6FD6] dark:text-[#FBD705]" />
                                Áudio da Narração (.mp3) — Opcional
                              </label>
                              {story.audioUrl &&
                                !editRemoveAudio &&
                                !editAudioFile && (
                                  <button
                                    type="button"
                                    onClick={() => setEditRemoveAudio(true)}
                                    className="text-[11px] font-bold text-[#C50606] dark:text-[#FC2E5E] hover:underline"
                                  >
                                    Remover áudio atual
                                  </button>
                                )}
                            </div>

                            {story.audioUrl &&
                              !editRemoveAudio &&
                              !editAudioFile && (
                                <audio
                                  controls
                                  preload="none"
                                  src={story.audioUrl}
                                  className="w-full h-9"
                                />
                              )}

                            {editRemoveAudio && (
                              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#C50606] dark:text-[#FC2E5E] bg-[#FC2E5E]/10 px-3 py-2 rounded-lg">
                                <span>
                                  O áudio atual será removido ao salvar.
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setEditRemoveAudio(false)}
                                  className="underline font-bold"
                                >
                                  Desfazer
                                </button>
                              </div>
                            )}

                            <input
                              ref={editAudioInputRef}
                              id={`edit-audio-${story.id}`}
                              data-testid="edit-audio-input"
                              type="file"
                              accept="audio/mpeg,.mp3"
                              onChange={handleEditAudioFileChange}
                              className="block w-full text-xs text-[#022359] dark:text-[#E7F1F9] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#1D6FD6] file:text-white hover:file:bg-[#257BE6] cursor-pointer"
                            />
                            {editAudioFile && (
                              <p className="text-xs font-bold text-[#005EB2] dark:text-[#FBD705] truncate">
                                Novo MP3: {editAudioFile.name} (
                                {(
                                  editAudioFile.size /
                                  (1024 * 1024)
                                ).toFixed(2)}{' '}
                                MB)
                              </p>
                            )}
                          </div>

                          {/* 3. Optional YouTube Video Section in Edit Mode (never erases PDF/MP3) */}
                          <div className="rounded-xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-3 space-y-2.5">
                            {(() => {
                              const detectedEditId = !editRemoveVideo
                                ? extractYouTubeVideoId(editVideoUrl)
                                : null;
                              return (
                                <div>
                                  <div className="flex items-center justify-between gap-2 mb-1">
                                    <label
                                      htmlFor={`edit-video-url-${story.id}`}
                                      className="text-[11px] font-extrabold uppercase tracking-wide text-[#022359]/80 dark:text-[#94A3B8] inline-flex items-center gap-1.5"
                                    >
                                      <Video className="w-3.5 h-3.5 text-[#FC2E5E]" />
                                      Link do Vídeo no YouTube (Não listado) —
                                      Opcional
                                    </label>
                                    {hasVideo && !editRemoveVideo && (
                                      <button
                                        type="button"
                                        data-testid="edit-remove-video-button"
                                        onClick={() => {
                                          setEditRemoveVideo(true);
                                          setEditError(null);
                                        }}
                                        className="text-[11px] font-bold text-[#C50606] dark:text-[#FC2E5E] hover:underline shrink-0"
                                      >
                                        Remover vídeo
                                      </button>
                                    )}
                                  </div>

                                  {editRemoveVideo ? (
                                    <div
                                      data-testid="edit-remove-video-banner"
                                      className="flex items-center justify-between gap-2 text-xs font-semibold text-[#C50606] dark:text-[#FC2E5E] bg-[#FC2E5E]/10 px-3 py-2 rounded-lg"
                                    >
                                      <span>
                                        O vídeo será removido ao salvar (o PDF e
                                        o áudio serão mantidos).
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditRemoveVideo(false)
                                        }
                                        className="underline font-bold shrink-0"
                                      >
                                        Desfazer
                                      </button>
                                    </div>
                                  ) : (
                                    <>
                                      <input
                                        id={`edit-video-url-${story.id}`}
                                        data-testid="edit-video-url-input"
                                        type="url"
                                        placeholder="https://www.youtube.com/watch?v=... ou https://youtu.be/..."
                                        value={editVideoUrl}
                                        onChange={(e) => {
                                          setEditVideoUrl(e.target.value);
                                          setEditError(null);
                                        }}
                                        className="w-full min-h-[40px] rounded-xl bg-[#E7F1F9]/60 dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[#243B61] px-3 text-sm font-semibold text-[#022359] dark:text-[#F1F5F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                                      />
                                      {detectedEditId && (
                                        <div className="mt-2 flex items-center gap-2.5 text-[11px] font-bold text-[#15803D] dark:text-[#4ADE80]">
                                          <img
                                            src={
                                              buildYouTubeThumbnailUrl(
                                                detectedEditId
                                              ) ?? undefined
                                            }
                                            alt="Miniatura do vídeo"
                                            referrerPolicy="no-referrer"
                                            className="w-16 h-10 rounded-md object-cover border border-[#C4DCF2] dark:border-[#243B61]"
                                          />
                                          <span className="font-mono">
                                            ID: {detectedEditId}
                                          </span>
                                        </div>
                                      )}
                                    </>
                                  )}
                                </div>
                              );
                            })()}

                            {/* Custom cover picker only needed for video-only stories without a PDF */}
                            {!hasPdf && !editPdfFile && (
                              <div className="space-y-1.5 pt-2 border-t border-[#C4DCF2]/60 dark:border-[rgba(148,163,184,0.14)]">
                                <div className="flex items-center justify-between gap-2">
                                  <label
                                    htmlFor={`edit-cover-${story.id}`}
                                    className="text-[11px] font-extrabold uppercase tracking-wide text-[#022359]/80 dark:text-[#94A3B8] inline-flex items-center gap-1.5"
                                  >
                                    <ImageIcon className="w-3.5 h-3.5 text-[#1D6FD6] dark:text-[#FBD705]" />
                                    Capa (imagem) — Opcional
                                  </label>
                                  {story.coverUrl &&
                                    !isYouTubeThumbnailUrl(story.coverUrl) &&
                                    !editUseYoutubeThumb &&
                                    !editCoverFile && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditUseYoutubeThumb(true)
                                        }
                                        className="text-[11px] font-bold text-[#005EB2] dark:text-[#FBD705] hover:underline"
                                      >
                                        Usar miniatura do YouTube
                                      </button>
                                    )}
                                </div>

                                {editUseYoutubeThumb && (
                                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#005EB2] dark:text-[#FBD705] bg-[#005EB2]/10 px-3 py-2 rounded-lg">
                                    <span>
                                      A capa voltará para a miniatura automática
                                      do YouTube ao salvar.
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditUseYoutubeThumb(false)
                                      }
                                      className="underline font-bold shrink-0"
                                    >
                                      Desfazer
                                    </button>
                                  </div>
                                )}

                                <input
                                  ref={editCoverInputRef}
                                  id={`edit-cover-${story.id}`}
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif"
                                  onChange={handleEditCoverFileChange}
                                  className="block w-full text-xs text-[#022359] dark:text-[#E7F1F9] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#1D6FD6] file:text-white hover:file:bg-[#257BE6] cursor-pointer"
                                />
                                {editCoverFile && (
                                  <p className="text-xs font-bold text-[#005EB2] dark:text-[#FBD705] truncate">
                                    Nova capa: {editCoverFile.name}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>

                          {editError && (
                            <div
                              role="alert"
                              data-testid="edit-story-error"
                              className="rounded-xl p-3 text-xs font-bold flex items-start gap-2 bg-[#FC2E5E]/15 border border-[#FC2E5E]/40 text-[#C50606] dark:text-[#FC2E5E]"
                            >
                              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                              <span className="break-words">{editError}</span>
                            </div>
                          )}

                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              disabled={savingStoryEdit}
                              onClick={cancelEditingStory}
                              className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[#243B61] text-xs font-bold text-[#022359] dark:text-[#E2E8F0] disabled:opacity-60"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={savingStoryEdit}
                              data-testid="save-story-edit-button"
                              onClick={() => handleSaveStoryEdit(story)}
                              className="min-h-[40px] px-4 rounded-xl bg-[#FBD705] hover:bg-[#ffe135] disabled:opacity-60 text-[#08142B] font-display font-bold text-xs sm:text-sm inline-flex items-center gap-1.5"
                            >
                              {savingStoryEdit ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  Salvando...
                                </>
                              ) : (
                                <>
                                  <Check className="w-4 h-4" />
                                  Salvar Alterações
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
              </section>
            );
          })()}
        </div>
      )}

      {/* SUB-TAB 2: Manage Dynamic Categories ("categories" table) */}
      {activeSubTab === 'categorias' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Add Category Form */}
          <section className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-5 sm:p-6 shadow-sm space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#022359] dark:text-[#E7F1F9]">
                Gerenciar Categorias
              </h2>
              <p className="mt-0.5 text-xs font-semibold text-[#022359]/70 dark:text-[#94A3B8]">
                Crie, edite ou exclua temas diretamente na tabela{' '}
                <span className="font-mono">categories</span> do Supabase.
              </p>
            </div>

            <form onSubmit={handleAddCategorySubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="new-category-name"
                  className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1.5"
                >
                  Nome da Nova Categoria
                </label>
                <input
                  id="new-category-name"
                  type="text"
                  maxLength={40}
                  placeholder="Ex.: Gibis da Luísa, Inglês, Ciências..."
                  value={newCategoryName}
                  onChange={(e) => {
                    setNewCategoryName(e.target.value);
                    if (categoryFeedback) setCategoryFeedback(null);
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] px-3.5 text-sm font-semibold text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                />
              </div>

              <button
                type="submit"
                disabled={savingCategory}
                className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] disabled:opacity-60 text-[#08142B] font-display font-bold text-base inline-flex items-center justify-center gap-2 shadow-md transition-all"
              >
                <FolderPlus className="w-5 h-5" />
                Adicionar Categoria
              </button>
            </form>

            {categoryFeedback && (
              <div
                role="alert"
                className={`rounded-xl p-3 text-xs font-bold flex items-start gap-2 ${
                  categoryFeedback.type === 'success'
                    ? 'bg-[#16A34A]/15 text-[#15803D] dark:text-[#4ADE80]'
                    : 'bg-[#FC2E5E]/15 text-[#C50606] dark:text-[#FC2E5E]'
                }`}
              >
                {categoryFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{categoryFeedback.message}</span>
              </div>
            )}
          </section>

          {/* Categories List */}
          <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#022359] dark:text-[#E7F1F9]">
                Categorias Cadastradas
              </h2>
              <span className="text-xs font-bold text-[#022359]/65 dark:text-[#94A3B8] tabular-nums">
                {categories.length}{' '}
                {categories.length === 1 ? 'categoria' : 'categorias'}
              </span>
            </div>

            {categories.length === 0 ? (
              <p className="text-sm text-[#022359]/70 dark:text-[#94A3B8] py-6 text-center">
                Nenhuma categoria cadastrada na tabela categories ainda.
              </p>
            ) : (
              <div className="divide-y divide-[#D5E6F6] dark:divide-[rgba(148,163,184,0.14)]">
                {categories.map((cat) => {
                  const linkedCount = categoryCounts[cat.name] ?? 0;
                  const isEditing = editingCategoryId === cat.id;
                  const isConfirmingDelete =
                    confirmDeleteCategoryId === cat.id;

                  return (
                    <div
                      key={cat.id}
                      className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                    >
                      {isEditing ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleSaveEditCategory(cat);
                          }}
                          className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full"
                        >
                          <input
                            type="text"
                            maxLength={40}
                            aria-label={`Editar nome da categoria ${cat.name}`}
                            value={editingCategoryName}
                            onChange={(e) =>
                              setEditingCategoryName(e.target.value)
                            }
                            autoFocus
                            className="flex-1 min-w-[160px] min-h-[40px] rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#005EB2] dark:border-[#FBD705] px-3 text-sm font-bold text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                          />
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="submit"
                              disabled={savingCategory}
                              aria-label={`Salvar novo nome para ${cat.name}`}
                              className="min-h-[40px] px-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold inline-flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Salvar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCategoryId(null);
                                setCategoryFeedback(null);
                              }}
                              aria-label="Cancelar edição da categoria"
                              className="min-h-[40px] px-2.5 rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] text-[#022359] dark:text-[#E7F1F9] text-xs font-bold inline-flex items-center gap-1"
                            >
                              <X className="w-3.5 h-3.5" />
                              Cancelar
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="min-w-0 flex-1">
                            <p className="font-display font-bold text-sm sm:text-base text-[#022359] dark:text-[#E7F1F9] truncate">
                              {cat.name}
                            </p>
                            <p className="mt-0.5 text-xs font-semibold text-[#022359]/65 dark:text-[#94A3B8] tabular-nums">
                              {linkedCount === 0
                                ? 'Nenhuma história vinculada'
                                : linkedCount === 1
                                ? '1 história vinculada'
                                : `${linkedCount} histórias vinculadas`}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {isConfirmingDelete ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={savingCategory}
                                  onClick={() =>
                                    handleConfirmDeleteCategory(cat)
                                  }
                                  aria-label={`Confirmar exclusão da categoria ${cat.name}`}
                                  className="min-h-[38px] px-3 rounded-xl bg-[#C50606] text-white text-xs font-bold"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDeleteCategoryId(null)
                                  }
                                  className="min-h-[38px] px-2.5 rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] text-[#022359] dark:text-[#E7F1F9] text-xs font-bold"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleStartEditCategory(cat)}
                                  aria-label={`Editar categoria ${cat.name}`}
                                  className="min-h-[38px] px-3 rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] text-[#005EB2] dark:text-[#FBD705] hover:opacity-90 text-xs font-bold inline-flex items-center gap-1.5"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRequestDeleteCategory(cat)
                                  }
                                  aria-label={`Excluir categoria ${cat.name}`}
                                  className="min-h-[38px] min-w-[38px] rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] text-[#C50606] dark:text-[#FC2E5E] hover:bg-[#FC2E5E] hover:text-white flex items-center justify-center transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 3: Manage Students / Acessos ("students" table) */}
      {activeSubTab === 'alunos' && (() => {
        const studentCounts = countStudentsByStatus(students);
        const filteredStudents = filterStudentsByStatus(
          students,
          studentStatusFilter
        );
        const renewDurationLabel = `+${formatDurationLabel(
          passSettings.durationMonths
        )}`;

        const filterButtons: {
          key: StudentStatusFilter;
          label: string;
          count: number;
          activeClass: string;
        }[] = [
          {
            key: 'todos',
            label: 'Todos',
            count: studentCounts.todos,
            activeClass:
              'bg-[#005EB2] dark:bg-[#1D6FD6] text-white border-[#005EB2] dark:border-[#3888E0]',
          },
          {
            key: 'ativos',
            label: 'Ativos',
            count: studentCounts.ativos,
            activeClass:
              'bg-[#16A34A] text-white border-[#16A34A]',
          },
          {
            key: 'vence_em_breve',
            label: 'Vencem em breve',
            count: studentCounts.vence_em_breve,
            activeClass:
              'bg-[#D97706] text-white border-[#D97706]',
          },
          {
            key: 'vencidos',
            label: 'Vencidos',
            count: studentCounts.vencidos,
            activeClass:
              'bg-[#DC2626] text-white border-[#DC2626]',
          },
        ];

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Add Student Form */}
            <section className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-5 sm:p-6 shadow-sm space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#022359] dark:text-[#E7F1F9]">
                  Liberar Acesso do Aluno
                </h2>
                <p className="mt-0.5 text-xs font-semibold text-[#022359]/70 dark:text-[#94A3B8]">
                  Salvo na tabela <span className="font-mono">students</span> do
                  Supabase com controle automático de validade (
                  <span className="font-mono">expires_at</span>).
                </p>
              </div>

              <form onSubmit={handleAddStudentSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="student-name"
                    className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1.5"
                  >
                    Nome do Aluno / Responsável
                  </label>
                  <input
                    id="student-name"
                    type="text"
                    placeholder="Ex.: Família da Luísa"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] px-3.5 text-sm font-semibold text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="student-email"
                    className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1.5"
                  >
                    E-mail do Responsável / Aluno
                  </label>
                  <input
                    id="student-email"
                    type="email"
                    placeholder="responsavel@email.com.br"
                    value={studentEmail}
                    onChange={(e) => setStudentEmail(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] px-3.5 text-sm font-semibold text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="student-expires-at"
                      className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8]"
                    >
                      Validade do Passe (expires_at)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setStudentExpiresTouched(false);
                        setStudentExpiresDate(
                          getDefaultExpiresDateInput(passSettings.durationMonths)
                        );
                      }}
                      className="text-[11px] font-bold text-[#005EB2] dark:text-[#FBD705] hover:underline"
                    >
                      Padrão ({renewDurationLabel})
                    </button>
                  </div>
                  <input
                    id="student-expires-at"
                    data-testid="student-expires-input"
                    type="date"
                    value={studentExpiresDate}
                    onChange={(e) => {
                      setStudentExpiresTouched(true);
                      setStudentExpiresDate(e.target.value);
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] px-3.5 text-sm font-semibold text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                  />
                  <p className="mt-1 text-[11px] font-semibold text-[#022359]/65 dark:text-[#94A3B8]">
                    Preenchido automaticamente com hoje +{' '}
                    {formatDurationLabel(passSettings.durationMonths)} (editável
                    manualmente).
                  </p>
                </div>

                <div className="rounded-2xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wide text-[#022359] dark:text-[#E7F1F9]">
                      Passe Ativo (has_pass)
                    </p>
                    <p className="text-xs font-semibold text-[#022359]/75 dark:text-[#94A3B8]">
                      {studentHasPass
                        ? 'Liberado — acessa todos os livros exclusivos'
                        : 'Inativo — apenas livros gratuitos'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={studentHasPass}
                    aria-label="Alternar status inicial do Passe do aluno"
                    onClick={() => setStudentHasPass((prev) => !prev)}
                    className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                      studentHasPass
                        ? 'bg-[#16A34A]'
                        : 'bg-[#94A3B8] dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
                        studentHasPass ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {studentFeedback && (
                  <div
                    role="alert"
                    className={`rounded-xl p-3 text-xs font-bold flex items-start gap-2 ${
                      studentFeedback.type === 'success'
                        ? 'bg-[#16A34A]/15 text-[#15803D] dark:text-[#4ADE80]'
                        : 'bg-[#FC2E5E]/15 text-[#C50606] dark:text-[#FC2E5E]'
                    }`}
                  >
                    {studentFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{studentFeedback.message}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={savingStudent}
                  className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] disabled:opacity-60 text-[#08142B] font-display font-bold text-base inline-flex items-center justify-center gap-2 shadow-md transition-all"
                >
                  {savingStudent ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Salvando aluno...
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-5 h-5" />
                      Cadastrar Aluno
                    </>
                  )}
                </button>
              </form>
            </section>

            {/* Students List with Status Badges, Quick Filters, Inline Date Edit, and +X meses Renewal */}
            <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-[#022359] dark:text-[#E7F1F9]">
                  Alunos e Acessos
                </h2>
                <span className="text-xs font-bold text-[#022359]/65 dark:text-[#94A3B8] tabular-nums">
                  {filteredStudents.length} de {students.length}{' '}
                  {students.length === 1 ? 'registro' : 'registros'}
                </span>
              </div>

              {/* Quick Status Filter Bar */}
              <div
                data-testid="student-status-filters"
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Filtrar alunos por status do passe"
              >
                {filterButtons.map((btn) => {
                  const isActive = studentStatusFilter === btn.key;
                  return (
                    <button
                      key={btn.key}
                      type="button"
                      data-testid={`student-filter-${btn.key}`}
                      aria-pressed={isActive}
                      onClick={() => setStudentStatusFilter(btn.key)}
                      className={`min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-colors ${
                        isActive
                          ? btn.activeClass
                          : 'bg-[#E7F1F9] dark:bg-[#0B1A33] text-[#022359] dark:text-[#E2E8F0] border-[#C4DCF2] dark:border-[#243B61] hover:border-[#005EB2] dark:hover:border-[#3B598A]'
                      }`}
                    >
                      <span>{btn.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-white dark:bg-[#112240] text-[#022359]/75 dark:text-[#94A3B8]'
                        }`}
                      >
                        {btn.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {students.length === 0 ? (
                <p className="text-sm text-[#022359]/70 dark:text-[#94A3B8] py-6 text-center">
                  Nenhum aluno cadastrado na tabela students ainda.
                </p>
              ) : filteredStudents.length === 0 ? (
                <p className="text-sm text-[#022359]/70 dark:text-[#94A3B8] py-6 text-center">
                  Nenhum aluno encontrado neste filtro.
                </p>
              ) : (
                <div className="divide-y divide-[#D5E6F6] dark:divide-[rgba(148,163,184,0.14)]">
                  {filteredStudents.map((student) => {
                    const isConfirming = confirmDeleteStudentId === student.id;
                    const isRenewing = renewingStudentId === student.id;
                    const isEditingExpires =
                      editingExpiresStudentId === student.id;
                    const isSavingExpires =
                      savingExpiresStudentId === student.id;
                    const passStatus = getStudentPassStatus(student);
                    const expiresBR = formatExpiresAtBR(student.expiresAt);
                    const remainingDays = getRemainingDays(student.expiresAt);

                    return (
                      <div
                        key={student.id}
                        className="py-4 first:pt-0 last:pb-0 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-display font-bold text-sm text-[#022359] dark:text-[#E7F1F9] truncate">
                                {student.name || 'Aluno Shino School'}
                              </p>
                              {/* Colored Status Badge: Verde Ativo / Amarelo Vence em breve / Vermelho Vencido */}
                              {passStatus === 'ativo' && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-[#16A34A]/15 text-[#15803D] dark:text-[#4ADE80] border border-[#16A34A]/35">
                                  Ativo
                                </span>
                              )}
                              {passStatus === 'vence_em_breve' && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-[#F59E0B]/20 text-[#B45309] dark:text-[#FBBF24] border border-[#F59E0B]/40">
                                  Vence em breve
                                  {remainingDays !== null && remainingDays >= 0
                                    ? ` · ${remainingDays}d`
                                    : ''}
                                </span>
                              )}
                              {passStatus === 'vencido' && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-[#FC2E5E]/15 text-[#C50606] dark:text-[#FC2E5E] border border-[#FC2E5E]/35">
                                  Vencido
                                </span>
                              )}
                            </div>

                            <p className="text-xs font-semibold text-[#022359]/75 dark:text-[#94A3B8] truncate">
                              {student.email}
                            </p>

                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-semibold text-[#022359]/65 dark:text-[#94A3B8] tabular-nums">
                              <span>
                                Cadastrado em {formatDateBR(student.createdAt)}
                              </span>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1 font-bold text-[#022359]/85 dark:text-[#E2E8F0]">
                                <Calendar className="w-3 h-3 text-[#005EB2] dark:text-[#FBD705]" />
                                {expiresBR
                                  ? `Válido até ${expiresBR}`
                                  : 'Sem vencimento'}
                              </span>
                              {onUpdateStudentExpiresAt && !isEditingExpires && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleStartEditStudentExpires(student)
                                  }
                                  className="text-[#005EB2] dark:text-[#60A5FA] hover:underline font-bold"
                                >
                                  Alterar data
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {/* 1-click renewal button (+6 meses or dynamic settings.duration_months) */}
                            {onRenewStudent && (
                              <button
                                type="button"
                                disabled={isRenewing}
                                data-testid={`renew-student-${student.id}`}
                                onClick={() => handleRenewStudentClick(student)}
                                title={`Renovar passe com ${renewDurationLabel}`}
                                className="min-h-[36px] px-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1 shadow-xs transition-colors"
                              >
                                {isRenewing ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <RefreshCw className="w-3.5 h-3.5" />
                                )}
                                <span>{renewDurationLabel}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              role="switch"
                              aria-checked={student.hasPass}
                              aria-label={`${
                                student.hasPass ? 'Desativar' : 'Ativar'
                              } passe de ${student.email}`}
                              onClick={() =>
                                handleToggleStudentPassClick(student.id)
                              }
                              className={`relative w-12 h-7 rounded-full transition-colors ${
                                student.hasPass
                                  ? 'bg-[#16A34A]'
                                  : 'bg-[#94A3B8] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)]'
                              }`}
                            >
                              <span
                                className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
                                  student.hasPass
                                    ? 'translate-x-5'
                                    : 'translate-x-0'
                                }`}
                              />
                            </button>

                            {isConfirming ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDeleteStudentConfirm(student)
                                  }
                                  aria-label={`Confirmar remoção de ${student.email}`}
                                  className="min-h-[36px] px-2.5 rounded-xl bg-[#C50606] text-white text-xs font-bold"
                                >
                                  Excluir
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteStudentId(null)}
                                  className="min-h-[36px] px-2 rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] text-xs font-bold"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDeleteStudentId(student.id)
                                }
                                aria-label={`Remover aluno ${student.email}`}
                                className="min-h-[36px] min-w-[36px] rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] text-[#C50606] dark:text-[#FC2E5E] hover:bg-[#FC2E5E] hover:text-white flex items-center justify-center transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Inline Manual Expiration Date Editor */}
                        {isEditingExpires && (
                          <div className="rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[#243B61] p-3 flex flex-wrap items-center gap-2">
                            <input
                              type="date"
                              aria-label={`Editar data de validade de ${student.email}`}
                              value={editingExpiresDate}
                              onChange={(e) =>
                                setEditingExpiresDate(e.target.value)
                              }
                              className="min-h-[38px] rounded-lg bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[#243B61] px-2.5 text-xs font-bold text-[#022359] dark:text-[#E7F1F9]"
                            />
                            <button
                              type="button"
                              disabled={isSavingExpires}
                              onClick={() => handleSaveStudentExpires(student)}
                              className="min-h-[38px] px-3 rounded-lg bg-[#005EB2] dark:bg-[#1D6FD6] text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-60"
                            >
                              {isSavingExpires ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              Salvar data
                            </button>
                            <button
                              type="button"
                              disabled={isSavingExpires}
                              onClick={() => setEditingExpiresStudentId(null)}
                              className="min-h-[38px] px-2.5 rounded-lg bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[#243B61] text-xs font-bold text-[#022359] dark:text-[#E2E8F0]"
                            >
                              Cancelar
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        );
      })()}

      {/* SUB-TAB 4: Pricing / Plan Settings (Supabase "settings" row id = 1) */}
      {activeSubTab === 'plano' && (() => {
        const previewPrice =
          parsePriceInput(planPriceInput) ?? passSettings.price;
        const previewDuration =
          parseDurationMonthsInput(planDurationInput) ??
          passSettings.durationMonths;
        const previewBadge =
          planPromoBadgeInput.trim() || passSettings.promoBadge;
        const previewAsaasCheck = validateAsaasUrl(planAsaasUrlInput);
        const previewFormattedPrice = formatCurrencyBRL(previewPrice);
        const previewDurationLabel = formatDurationLabel(previewDuration);
        const previewMonthlyText = formatMonthlyBreakdownText(
          previewPrice,
          previewDuration
        );
        const previewFrequency = formatPlanFrequencyLabel(previewDuration);

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-5 sm:p-6 shadow-sm space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#022359] dark:text-[#E7F1F9] flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-[#005EB2] dark:text-[#FBD705]" />
                  Preço / Plano do Passe Pix
                </h2>
                <p className="mt-1 text-xs font-semibold text-[#022359]/70 dark:text-[#94A3B8]">
                  Edite o valor, a duração, o selo promocional e o link de
                  pagamento do Asaas exibidos na aba pública Passe Pix.
                </p>
              </div>

              <form onSubmit={handleSaveSettingsSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="settings-price-input"
                      className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1"
                    >
                      Valor do Passe (R$)
                    </label>
                    <input
                      id="settings-price-input"
                      data-testid="settings-price-input"
                      type="text"
                      inputMode="decimal"
                      value={planPriceInput}
                      onChange={(e) => {
                        setPlanPriceInput(e.target.value);
                        setSettingsFeedback(null);
                      }}
                      placeholder="29.90"
                      className="w-full min-h-[44px] rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] px-3.5 text-sm font-semibold text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="settings-duration-input"
                      className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1"
                    >
                      Duração em meses
                    </label>
                    <input
                      id="settings-duration-input"
                      data-testid="settings-duration-input"
                      type="number"
                      min={1}
                      max={60}
                      step={1}
                      value={planDurationInput}
                      onChange={(e) => {
                        setPlanDurationInput(e.target.value);
                        setSettingsFeedback(null);
                      }}
                      placeholder="6"
                      className="w-full min-h-[44px] rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] px-3.5 text-sm font-semibold text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="settings-promo-input"
                    className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1"
                  >
                    Selo / texto promocional do topo
                  </label>
                  <input
                    id="settings-promo-input"
                    data-testid="settings-promo-input"
                    type="text"
                    maxLength={90}
                    value={planPromoBadgeInput}
                    onChange={(e) => {
                      setPlanPromoBadgeInput(e.target.value);
                      setSettingsFeedback(null);
                    }}
                    placeholder="PASSE SHINO STORIES • PIX 6 MESES"
                    className="w-full min-h-[44px] rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] px-3.5 text-sm font-semibold text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                  />
                  <p className="mt-1 text-[11px] font-semibold text-[#022359]/60 dark:text-[#94A3B8]">
                    Ex.: &quot;PASSE SHINO STORIES • PIX 6 MESES&quot; ou
                    &quot;PROMOÇÃO DE LANÇAMENTO&quot;
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="settings-asaas-input"
                    className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1"
                  >
                    Link de pagamento do Asaas (opcional)
                  </label>
                  <input
                    id="settings-asaas-input"
                    data-testid="settings-asaas-input"
                    type="url"
                    value={planAsaasUrlInput}
                    onChange={(e) => {
                      setPlanAsaasUrlInput(e.target.value);
                      setSettingsFeedback(null);
                    }}
                    placeholder="https://www.asaas.com/c/..."
                    className="w-full min-h-[44px] rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] px-3.5 text-sm font-semibold text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                  />
                  <p className="mt-1 text-[11px] font-semibold text-[#022359]/60 dark:text-[#94A3B8]">
                    Quando preenchido, o botão &quot;GERAR PIX&quot; abre este
                    link do Asaas em uma nova aba.
                  </p>
                </div>

                {settingsFeedback && (
                  <div
                    role={
                      settingsFeedback.type === 'error' ? 'alert' : 'status'
                    }
                    data-testid="settings-feedback"
                    className={`rounded-xl px-3.5 py-2.5 text-xs font-bold flex items-start gap-2 ${
                      settingsFeedback.type === 'success'
                        ? 'bg-[#16A34A]/15 text-[#15803D] dark:text-[#4ADE80] border border-[#16A34A]/40'
                        : 'bg-[#FC2E5E]/15 text-[#C50606] dark:text-[#FC2E5E] border border-[#FC2E5E]/40'
                    }`}
                  >
                    {settingsFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{settingsFeedback.message}</span>
                  </div>
                )}

                <button
                  type="submit"
                  data-testid="save-settings-button"
                  disabled={savingSettings || !isSupabaseReady}
                  className="w-full min-h-[48px] rounded-2xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] disabled:opacity-60 text-[#08142B] font-display font-bold text-base inline-flex items-center justify-center gap-2 shadow-md transition-all"
                >
                  {savingSettings ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    <>
                      <Check className="w-5 h-5" />
                      Salvar Configurações
                    </>
                  )}
                </button>
              </form>
            </section>

            {/* Live Preview of the Public Passe Pix Card */}
            <aside className="lg:col-span-5 rounded-3xl overflow-hidden bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] shadow-sm">
              <div className="bg-gradient-to-br from-[#005EB2] via-[#0B2A5B] to-[#08142B] dark:from-[#162C52] dark:via-[#112240] dark:to-[#0B1A33] p-5 text-white">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-white/70 mb-2">
                  Pré-visualização ao vivo (Passe Pix)
                </p>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#FBD705]">
                  <Crown className="w-3.5 h-3.5 shrink-0" />
                  <span>{previewBadge}</span>
                </div>
                <h3 className="mt-1.5 font-display text-xl font-bold leading-tight text-white">
                  Acesso Completo por {previewDurationLabel}!
                </h3>
                <p className="mt-1.5 text-xs font-bold text-[#FBD705]">
                  Apenas {previewFormattedPrice} no Pix • Sem mensalidade e sem
                  cartão preso!
                </p>
              </div>

              <div className="p-5 space-y-4">
                <div className="rounded-2xl bg-[#E7F1F9] dark:bg-[#0B1A33] p-3.5 flex items-center justify-between gap-3 border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)]">
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#005EB2] dark:text-[#FBD705]">
                      {previewFrequency}
                    </p>
                    <p className="text-xs font-semibold text-[#022359]/75 dark:text-[#94A3B8] mt-0.5">
                      {previewMonthlyText}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-display text-xl font-bold text-[#022359] dark:text-[#FBD705] tabular-nums leading-none">
                      {previewFormattedPrice}
                    </p>
                    <p className="text-[11px] font-bold text-[#022359]/65 dark:text-[#94A3B8] mt-0.5">
                      por {previewDurationLabel}
                    </p>
                  </div>
                </div>

                <div className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#FBD705] text-[#08142B] font-display font-bold text-sm flex items-center justify-center gap-2 shadow-xs">
                  <QrCode className="w-4 h-4 text-[#005EB2] shrink-0" />
                  <span>GERAR PIX • {previewFormattedPrice}</span>
                  {previewAsaasCheck.valid && previewAsaasCheck.normalized && (
                    <ExternalLink className="w-3.5 h-3.5 text-[#08142B]/70 shrink-0" />
                  )}
                </div>

                <p className="text-[11px] font-semibold text-center text-[#022359]/65 dark:text-[#94A3B8]">
                  {previewAsaasCheck.valid && previewAsaasCheck.normalized
                    ? 'Ação do botão: abre o link do Asaas em nova aba.'
                    : 'Preencha o link do Asaas acima para direcionar o pagamento.'}
                </p>
              </div>
            </aside>
          </div>
        );
      })()}
    </div>
  );
};
