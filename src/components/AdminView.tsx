import React, { useRef, useState } from 'react';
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
} from 'lucide-react';
import type {
  AccessType,
  AgeRange,
  Story,
  StoryCategory,
  StudentAccess,
} from '../types/story';
import {
  STORY_CATEGORIES,
  formatDateBR,
  getDefaultAccessUntilDate,
  getStudentAccessStatus,
  hashAdminPin,
  isValidEmail,
  resolveConfiguredAdminPin,
  validateAdminPin,
  validateNewAdminPin,
} from '../utils/accessRules';
import { extractPdfMetadataAndCover } from '../services/pdfService';
import { StoryCoverArt } from './StoryCoverArt';

const PERSONAL_PIN_HASH_STORAGE_KEY = 'shino_stories_admin_pin_hash_v1';

interface AdminViewProps {
  stories: Story[];
  students: StudentAccess[];
  onAddPdfStory: (story: Story, pdfBuffer: ArrayBuffer) => Promise<void>;
  onToggleStoryAccess: (storyId: string) => Promise<void>;
  onDeleteStory: (storyId: string) => Promise<void>;
  onPreviewStory: (story: Story) => void;
  onAddStudent: (email: string, acessoAte: string) => void;
  onToggleStudentActive: (studentId: string) => void;
  onDeleteStudent: (studentId: string) => void;
  onExitAdmin?: () => void;
}

type AdminSubTab = 'upload' | 'alunos';

export const AdminView: React.FC<AdminViewProps> = ({
  stories,
  students,
  onAddPdfStory,
  onToggleStoryAccess,
  onDeleteStory,
  onPreviewStory,
  onAddStudent,
  onToggleStudentActive,
  onDeleteStudent,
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

  // Upload PDF Form State
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<StoryCategory>('Gibis da Luísa');
  const [ageRange, setAgeRange] = useState<AgeRange>('5-7 anos');
  const [accessType, setAccessType] = useState<AccessType>('exclusivo');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [confirmDeleteStoryId, setConfirmDeleteStoryId] = useState<
    string | null
  >(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Student Access Form State
  const [studentEmail, setStudentEmail] = useState('');
  const [studentAccessUntil, setStudentAccessUntil] = useState(() =>
    getDefaultAccessUntilDate(new Date(), 6)
  );
  const [studentFeedback, setStudentFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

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
    setSelectedFile(file);
    if (!title.trim()) {
      const cleanName = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
      setTitle(cleanName);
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
    if (!selectedFile) {
      setUploadFeedback({
        type: 'error',
        message: 'Selecione um arquivo PDF do gibi para subir.',
      });
      return;
    }

    setUploading(true);
    try {
      const arrayBuffer = await selectedFile.arrayBuffer();
      const { pageCount, coverDataUrl } =
        await extractPdfMetadataAndCover(arrayBuffer);

      const newStory: Story = {
        id: `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: title.trim(),
        category,
        ageRange,
        accessType,
        sourceType: 'pdf',
        coverDataUrl,
        pageCount,
        createdAt: new Date().toISOString(),
      };

      await onAddPdfStory(newStory, arrayBuffer);

      setTitle('');
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setUploadFeedback({
        type: 'success',
        message: `História "${newStory.title}" (${pageCount} ${
          pageCount === 1 ? 'página' : 'páginas'
        }) salva no IndexedDB com capa extraída da Página 1!`,
      });
    } catch (err) {
      setUploadFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? `Erro ao processar o PDF: ${err.message}`
            : 'Não foi possível ler este arquivo PDF.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleAddStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setStudentFeedback(null);

    if (!isValidEmail(studentEmail)) {
      setStudentFeedback({
        type: 'error',
        message: 'Digite um endereço de e-mail válido.',
      });
      return;
    }
    if (!studentAccessUntil) {
      setStudentFeedback({
        type: 'error',
        message: 'Defina a data de validade do acesso.',
      });
      return;
    }

    onAddStudent(studentEmail.trim().toLowerCase(), studentAccessUntil);
    setStudentEmail('');
    setStudentAccessUntil(getDefaultAccessUntilDate(new Date(), 6));
    setStudentFeedback({
      type: 'success',
      message: 'Aluno cadastrado com acesso ativo por 6 meses!',
    });
  };

  // PIN Lock Screen
  if (!isUnlocked) {
    return (
      <div className="max-w-md mx-auto py-6 sm:py-10">
        <div className="rounded-3xl bg-white dark:bg-[#011536] border border-[#C4DCF2] dark:border-[#005EB2]/60 p-6 sm:p-8 shadow-lg text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#005EB2]/15 dark:bg-[#005EB2]/35 text-[#005EB2] dark:text-[#FBD705] flex items-center justify-center">
            <KeyRound className="w-7 h-7" />
          </div>

          <div>
            <h1 className="font-display text-2xl font-bold text-[#022359] dark:text-[#E7F1F9]">
              {needsFirstRunSetup
                ? 'Configurar PIN Administrativo'
                : 'Painel Admin Shino School'}
            </h1>
            <p className="mt-1 text-sm text-[#022359]/75 dark:text-[#E7F1F9]/75">
              {needsFirstRunSetup
                ? 'Defina seu PIN pessoal para proteger o painel (ou configure a variável VITE_ADMIN_PIN).'
                : 'Digite o PIN administrativo para subir PDFs e gerenciar acessos dos alunos.'}
            </p>
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-4">
            <div className="text-left">
              <label
                htmlFor="admin-pin-input"
                className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#E7F1F9]/75 mb-1.5"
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
                className="w-full min-h-[48px] rounded-2xl bg-[#E7F1F9] dark:bg-[#022359] border border-[#C4DCF2] dark:border-[#005EB2]/60 px-4 text-center font-mono text-xl tracking-[0.4em] text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
              />
            </div>

            {needsFirstRunSetup && (
              <div className="text-left">
                <label
                  htmlFor="admin-pin-confirm"
                  className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#E7F1F9]/75 mb-1.5"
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
                  className="w-full min-h-[48px] rounded-2xl bg-[#E7F1F9] dark:bg-[#022359] border border-[#C4DCF2] dark:border-[#005EB2]/60 px-4 text-center font-mono text-xl tracking-[0.4em] text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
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
              className="w-full min-h-[48px] rounded-2xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] text-[#022359] font-display font-bold text-base flex items-center justify-center gap-2 shadow-md transition-all"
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
                className="w-full min-h-[40px] rounded-xl text-xs font-bold text-[#022359]/65 dark:text-[#E7F1F9]/70 hover:text-[#005EB2] dark:hover:text-[#FBD705] transition-colors"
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
      {/* Admin Header & Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#022359] dark:text-[#E7F1F9]">
            Painel Admin
          </h1>
          <p className="text-xs sm:text-sm font-semibold text-[#022359]/70 dark:text-[#E7F1F9]/75">
            Gestão de gibis em PDF (IndexedDB) e acessos dos alunos
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsUnlocked(false)}
          className="min-h-[40px] px-3.5 rounded-xl border border-[#C4DCF2] dark:border-[#005EB2]/50 bg-white dark:bg-[#011536] text-xs font-bold text-[#022359] dark:text-[#E7F1F9] inline-flex items-center gap-1.5 hover:border-[#FC2E5E] transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Bloquear PIN
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div
        role="tablist"
        aria-label="Seções do painel administrativo"
        className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-white dark:bg-[#011536] border border-[#C4DCF2] dark:border-[#005EB2]/50"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'upload'}
          onClick={() => setActiveSubTab('upload')}
          className={`min-h-[44px] px-3 py-2 rounded-xl font-display font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all ${
            activeSubTab === 'upload'
              ? 'bg-[#005EB2] text-white shadow-sm'
              : 'text-[#022359] dark:text-[#E7F1F9] hover:bg-[#E7F1F9] dark:hover:bg-[#022359]'
          }`}
        >
          <FileUp className="w-4 h-4 shrink-0" />
          <span className="truncate">Subir Nova História (PDF)</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'alunos'}
          onClick={() => setActiveSubTab('alunos')}
          className={`min-h-[44px] px-3 py-2 rounded-xl font-display font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all ${
            activeSubTab === 'alunos'
              ? 'bg-[#005EB2] text-white shadow-sm'
              : 'text-[#022359] dark:text-[#E7F1F9] hover:bg-[#E7F1F9] dark:hover:bg-[#022359]'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span className="truncate">Gerenciar Alunos / Acessos</span>
        </button>
      </div>

      {/* SUB-TAB 1: Upload PDF & Manage Stories */}
      {activeSubTab === 'upload' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Upload Form */}
          <section className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#011536] border border-[#C4DCF2] dark:border-[#005EB2]/55 p-5 sm:p-6 shadow-sm space-y-4">
            <h2 className="font-display text-lg font-bold text-[#022359] dark:text-[#E7F1F9]">
              Nova História em PDF
            </h2>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="story-title"
                  className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#E7F1F9]/75 mb-1.5"
                >
                  Título da História
                </label>
                <input
                  id="story-title"
                  type="text"
                  placeholder="Ex.: As Aventuras de Luísa no Jardim"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#E7F1F9] dark:bg-[#022359] border border-[#C4DCF2] dark:border-[#005EB2]/55 px-3.5 text-sm font-semibold text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="story-category"
                    className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#E7F1F9]/75 mb-1.5"
                  >
                    Categoria
                  </label>
                  <select
                    id="story-category"
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as StoryCategory)
                    }
                    className="w-full min-h-[44px] rounded-xl bg-[#E7F1F9] dark:bg-[#022359] border border-[#C4DCF2] dark:border-[#005EB2]/55 px-3 text-sm font-semibold text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                  >
                    {STORY_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="story-age"
                    className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#E7F1F9]/75 mb-1.5"
                  >
                    Faixa Etária
                  </label>
                  <select
                    id="story-age"
                    value={ageRange}
                    onChange={(e) => setAgeRange(e.target.value as AgeRange)}
                    className="w-full min-h-[44px] rounded-xl bg-[#E7F1F9] dark:bg-[#022359] border border-[#C4DCF2] dark:border-[#005EB2]/55 px-3 text-sm font-semibold text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                  >
                    <option value="5-7 anos">5-7 anos</option>
                    <option value="8-10 anos">8-10 anos</option>
                  </select>
                </div>
              </div>

              {/* Access Type Switch: Grátis vs Exclusivo (Passe Ativo) */}
              <div className="rounded-2xl bg-[#E7F1F9] dark:bg-[#022359] border border-[#C4DCF2] dark:border-[#005EB2]/50 p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wide text-[#022359] dark:text-[#E7F1F9]">
                    Tipo de Acesso
                  </p>
                  <p className="text-xs font-semibold text-[#022359]/75 dark:text-[#E7F1F9]/75">
                    {accessType === 'gratis'
                      ? 'Grátis — aberto para todas as crianças'
                      : 'Exclusivo — liberado no Passe Ativo'}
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

              {/* Real PDF File Picker */}
              <div>
                <label
                  htmlFor="story-pdf-file"
                  className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#E7F1F9]/75 mb-1.5"
                >
                  Arquivo PDF do Gibi (.pdf)
                </label>
                <div className="rounded-2xl border-2 border-dashed border-[#005EB2]/55 dark:border-[#FBD705]/50 bg-[#E7F1F9]/60 dark:bg-[#022359]/70 p-4 text-center">
                  <input
                    ref={fileInputRef}
                    id="story-pdf-file"
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handleFileChange}
                    className="block w-full text-xs text-[#022359] dark:text-[#E7F1F9] file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#005EB2] file:text-white hover:file:bg-[#004c91] cursor-pointer"
                  />
                  {selectedFile ? (
                    <p className="mt-2 text-xs font-bold text-[#005EB2] dark:text-[#FBD705] flex items-center justify-center gap-1.5 truncate">
                      <FileText className="w-4 h-4 shrink-0" />
                      {selectedFile.name} (
                      {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)
                    </p>
                  ) : (
                    <p className="mt-2 text-[11px] font-semibold text-[#022359]/65 dark:text-[#E7F1F9]/65">
                      A Página 1 será extraída automaticamente como capa na
                      estante.
                    </p>
                  )}
                </div>
              </div>

              {uploadFeedback && (
                <div
                  role="alert"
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
                className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] disabled:opacity-60 text-[#022359] font-display font-bold text-base inline-flex items-center justify-center gap-2 shadow-md transition-all"
              >
                {uploading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Extraindo capa e salvando PDF...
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
          <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#011536] border border-[#C4DCF2] dark:border-[#005EB2]/55 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#022359] dark:text-[#E7F1F9]">
                Histórias Cadastradas
              </h2>
              <span className="text-xs font-bold text-[#022359]/65 dark:text-[#E7F1F9]/70 tabular-nums">
                {stories.length} no catálogo
              </span>
            </div>

            {stories.length === 0 ? (
              <p className="text-sm text-[#022359]/70 dark:text-[#E7F1F9]/70 py-6 text-center">
                Nenhuma história cadastrada ainda.
              </p>
            ) : (
              <div className="divide-y divide-[#D5E6F6] dark:divide-[#005EB2]/35">
                {stories.map((story) => {
                  const isFree = story.accessType === 'gratis';
                  const isConfirming = confirmDeleteStoryId === story.id;
                  return (
                    <div
                      key={story.id}
                      className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-11 aspect-[3/4] rounded-lg overflow-hidden shrink-0 border border-[#C4DCF2] dark:border-[#005EB2]/60">
                          <StoryCoverArt story={story} />
                        </div>
                        <div className="min-w-0">
                          <p className="font-display font-bold text-sm text-[#022359] dark:text-[#E7F1F9] truncate">
                            {story.title}
                          </p>
                          <p className="text-xs font-semibold text-[#022359]/65 dark:text-[#E7F1F9]/70 truncate">
                            {story.category} · {story.ageRange} ·{' '}
                            {story.sourceType === 'pdf' ? 'PDF Real' : 'Demo'} (
                            {story.pageCount} pág.)
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onPreviewStory(story)}
                          aria-label={`Abrir leitor para ${story.title}`}
                          className="min-h-[38px] px-2.5 rounded-xl bg-[#E7F1F9] dark:bg-[#022359] text-[#005EB2] dark:text-[#FBD705] hover:opacity-90 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          Ler
                        </button>

                        <button
                          type="button"
                          onClick={() => onToggleStoryAccess(story.id)}
                          aria-label={`Alternar acesso de ${story.title}, atualmente ${
                            isFree ? 'Grátis' : 'Exclusivo'
                          }`}
                          className={`min-h-[38px] px-3 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap ${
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
                              onClick={async () => {
                                await onDeleteStory(story.id);
                                setConfirmDeleteStoryId(null);
                              }}
                              aria-label={`Confirmar exclusão de ${story.title}`}
                              className="min-h-[38px] px-2.5 rounded-xl bg-[#C50606] text-white text-xs font-bold"
                            >
                              Excluir
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStoryId(null)}
                              className="min-h-[38px] px-2 rounded-xl bg-[#E7F1F9] dark:bg-[#022359] text-xs font-bold"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteStoryId(story.id)}
                            aria-label={`Excluir história ${story.title}`}
                            className="min-h-[38px] min-w-[38px] rounded-xl bg-[#E7F1F9] dark:bg-[#022359] text-[#C50606] dark:text-[#FC2E5E] hover:bg-[#FC2E5E] hover:text-white flex items-center justify-center transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 2: Manage Students / Acessos */}
      {activeSubTab === 'alunos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Add Student Form */}
          <section className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#011536] border border-[#C4DCF2] dark:border-[#005EB2]/55 p-5 sm:p-6 shadow-sm space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#022359] dark:text-[#E7F1F9]">
                Liberar Acesso Manual
              </h2>
              <p className="mt-0.5 text-xs font-semibold text-[#022359]/70 dark:text-[#E7F1F9]/70">
                Estrutura pronta para sincronizar com Supabase + Webhook Asaas.
              </p>
            </div>

            <form onSubmit={handleAddStudentSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="student-email"
                  className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#E7F1F9]/75 mb-1.5"
                >
                  E-mail do Responsável / Aluno
                </label>
                <input
                  id="student-email"
                  type="email"
                  placeholder="responsavel@email.com.br"
                  value={studentEmail}
                  onChange={(e) => setStudentEmail(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#E7F1F9] dark:bg-[#022359] border border-[#C4DCF2] dark:border-[#005EB2]/55 px-3.5 text-sm font-semibold text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                />
              </div>

              <div>
                <label
                  htmlFor="student-acesso-ate"
                  className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#E7F1F9]/75 mb-1.5"
                >
                  Validade do Passe (acesso_ate • +6 meses)
                </label>
                <input
                  id="student-acesso-ate"
                  type="date"
                  value={studentAccessUntil}
                  onChange={(e) => setStudentAccessUntil(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#E7F1F9] dark:bg-[#022359] border border-[#C4DCF2] dark:border-[#005EB2]/55 px-3.5 text-sm font-semibold tabular-nums text-[#022359] dark:text-[#E7F1F9] focus:outline-none focus:ring-2 focus:ring-[#FBD705]"
                />
              </div>

              {studentFeedback && (
                <div
                  role="alert"
                  className={`rounded-xl p-3 text-xs font-bold flex items-center gap-2 ${
                    studentFeedback.type === 'success'
                      ? 'bg-[#16A34A]/15 text-[#15803D] dark:text-[#4ADE80]'
                      : 'bg-[#FC2E5E]/15 text-[#C50606] dark:text-[#FC2E5E]'
                  }`}
                >
                  {studentFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{studentFeedback.message}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] text-[#022359] font-display font-bold text-base inline-flex items-center justify-center gap-2 shadow-md transition-all"
              >
                <UserPlus className="w-5 h-5" />
                Cadastrar Aluno (+6 Meses)
              </button>
            </form>
          </section>

          {/* Students List */}
          <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#011536] border border-[#C4DCF2] dark:border-[#005EB2]/55 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#022359] dark:text-[#E7F1F9]">
                Alunos e Acessos
              </h2>
              <span className="text-xs font-bold text-[#022359]/65 dark:text-[#E7F1F9]/70 tabular-nums">
                {students.length} registros
              </span>
            </div>

            {students.length === 0 ? (
              <p className="text-sm text-[#022359]/70 dark:text-[#E7F1F9]/70 py-6 text-center">
                Nenhum aluno cadastrado ainda.
              </p>
            ) : (
              <div className="divide-y divide-[#D5E6F6] dark:divide-[#005EB2]/35">
                {students.map((student) => {
                  const status = getStudentAccessStatus(student);
                  return (
                    <div
                      key={student.id}
                      className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-sm text-[#022359] dark:text-[#E7F1F9] truncate">
                          {student.email}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-[#022359]/70 dark:text-[#E7F1F9]/70 tabular-nums">
                          acesso_ate: {formatDateBR(student.acesso_ate)} ·{' '}
                          <span
                            className={
                              status === 'ativo'
                                ? 'text-[#15803D] dark:text-[#4ADE80] font-extrabold'
                                : status === 'pausado'
                                ? 'text-[#B45309] dark:text-[#FBD705] font-extrabold'
                                : 'text-[#C50606] dark:text-[#FC2E5E] font-extrabold'
                            }
                          >
                            {status === 'ativo'
                              ? 'Ativo'
                              : status === 'pausado'
                              ? 'Pausado'
                              : 'Vencido'}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={student.ativo}
                          aria-label={`${
                            student.ativo ? 'Pausar' : 'Ativar'
                          } acesso de ${student.email}`}
                          onClick={() => onToggleStudentActive(student.id)}
                          className={`relative w-12 h-7 rounded-full transition-colors ${
                            student.ativo
                              ? 'bg-[#16A34A]'
                              : 'bg-[#94A3B8] dark:bg-[#022359] border border-[#C4DCF2] dark:border-[#005EB2]/50'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
                              student.ativo ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() => onDeleteStudent(student.id)}
                          aria-label={`Remover aluno ${student.email}`}
                          className="min-h-[38px] min-w-[38px] rounded-xl bg-[#E7F1F9] dark:bg-[#022359] text-[#C50606] dark:text-[#FC2E5E] hover:bg-[#FC2E5E] hover:text-white flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
