import React from 'react';
import { Lock, QrCode, X, CheckCircle2, Mail } from 'lucide-react';
import type { PassSettings, Story } from '../types/story';
import {
  DEFAULT_PASS_SETTINGS,
  formatCurrencyBRL,
  formatDurationLabel,
} from '../utils/passSettings';
import { StoryCoverArt } from './StoryCoverArt';

interface LockedStoryModalProps {
  story: Story | null;
  passSettings?: PassSettings;
  onClose: () => void;
  onOpenLogin: () => void;
  onGoToPass: () => void;
}

export const LockedStoryModal: React.FC<LockedStoryModalProps> = ({
  story,
  passSettings = DEFAULT_PASS_SETTINGS,
  onClose,
  onOpenLogin,
  onGoToPass,
}) => {
  if (!story) return null;

  const formattedPrice = formatCurrencyBRL(passSettings.price);
  const durationLabel = formatDurationLabel(passSettings.durationMonths);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#040B1A]/80 backdrop-blur-md pt-safe-modal pb-safe px-0 sm:px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="locked-story-title"
    >
      <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] shadow-2xl">
        <div className="w-10 h-1.5 rounded-full bg-[#022359]/20 dark:bg-[#94A3B8]/35 mx-auto mt-3 sm:hidden" />

        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#FC2E5E]">
              <Lock className="w-4 h-4" />
              História Exclusiva
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar aviso de história exclusiva"
              className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-xl text-[#022359]/70 dark:text-[#94A3B8] hover:bg-[#E7F1F9] dark:hover:bg-[#0B1A33] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="mt-3 flex items-center gap-4">
            <div className="w-20 aspect-[3/4] rounded-xl overflow-hidden shrink-0 border-2 border-[#FBD705] shadow-md">
              <StoryCoverArt story={story} />
            </div>
            <div className="min-w-0">
              <h3
                id="locked-story-title"
                className="font-display text-xl font-bold leading-tight text-[#022359] dark:text-[#F1F5F9]"
              >
                {story.title}
              </h3>
              <p className="mt-1 text-xs font-semibold text-[#022359]/70 dark:text-[#94A3B8]">
                {story.category} · {story.ageRange}
              </p>
              <p className="mt-2 text-sm text-[#022359]/85 dark:text-[#E2E8F0] leading-snug">
                Entre com seu e-mail de aluno ou libere toda a biblioteca com o{' '}
                <strong className="text-[#005EB2] dark:text-[#FBD705]">
                  Passe Shino Stories
                </strong>
                !
              </p>
            </div>
          </div>

          <div className="mt-5 rounded-2xl bg-[#E7F1F9] dark:bg-[#0B1A33] dark:border dark:border-[rgba(148,163,184,0.14)] p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#022359] dark:text-[#E2E8F0]">
              <CheckCircle2 className="w-4 h-4 text-[#005EB2] dark:text-[#FBD705] shrink-0" />
              <span>
                Apenas {formattedPrice} no Pix por {durationLabel} inteiros
              </span>
            </div>
            <div className="flex items-center gap-2 text-sm font-bold text-[#022359] dark:text-[#E2E8F0]">
              <CheckCircle2 className="w-4 h-4 text-[#005EB2] dark:text-[#FBD705] shrink-0" />
              <span>Sem mensalidade e sem cartão preso</span>
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onOpenLogin}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#005EB2] dark:bg-[#1D6FD6] hover:bg-[#004c91] dark:hover:bg-[#257BE6] active:scale-[0.98] text-white font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-sm transition-all"
            >
              <Mail className="w-5 h-5 shrink-0" />
              Já tenho acesso (Entrar com meu e-mail)
            </button>
            <button
              type="button"
              onClick={onGoToPass}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] text-[#08142B] font-display font-bold text-base flex items-center justify-center gap-2 shadow-md transition-all"
            >
              <QrCode className="w-5 h-5 shrink-0" />
              Ativar Passe Pix
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[42px] rounded-xl text-sm font-bold text-[#022359]/75 dark:text-[#94A3B8] hover:bg-[#E7F1F9] dark:hover:bg-[#0B1A33] dark:hover:text-[#F1F5F9] transition-colors"
            >
              Continuar no Modo Gratuito
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
