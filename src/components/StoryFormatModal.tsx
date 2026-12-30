import React, { useEffect } from 'react';
import { BookOpen, Headphones, Play, X } from 'lucide-react';
import type { Story } from '../types/story';
import { isValidAudioUrl } from '../utils/audioHelpers';
import { StoryCoverArt } from './StoryCoverArt';

interface StoryFormatModalProps {
  story: Story | null;
  onClose: () => void;
  onChoosePdf: (story: Story) => void;
  onChooseVideo: (story: Story) => void;
}

export const StoryFormatModal: React.FC<StoryFormatModalProps> = ({
  story,
  onClose,
  onChoosePdf,
  onChooseVideo,
}) => {
  useEffect(() => {
    if (!story) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [story, onClose]);

  if (!story) return null;

  const hasAudio = isValidAudioUrl(story.audioUrl);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Escolher como aproveitar ${story.title}`}
      data-testid="story-format-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 pt-safe-modal pb-safe px-4 bg-[#040B1A]/75 backdrop-blur-sm flex items-center justify-center overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-3xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.2)] shadow-2xl p-5 sm:p-6 space-y-5 my-auto"
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          data-testid="story-format-close"
          aria-label="Fechar escolha de formato"
          className="absolute top-3.5 right-3.5 w-10 h-10 rounded-full bg-[#E7F1F9] dark:bg-[#0B1A33] text-[#022359] dark:text-[#E2E8F0] hover:bg-[#D5E6F6] dark:hover:bg-[#162C52] flex items-center justify-center transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Story Preview Header */}
        <div className="flex items-center gap-4 pr-8">
          <div className="w-20 aspect-[3/4] rounded-2xl overflow-hidden shrink-0 border-2 border-[#FBD705]/85 shadow-md bg-[#0B1A33]">
            <StoryCoverArt story={story} />
          </div>
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-[#005EB2] dark:text-[#FBD705]">
              {story.category} · {story.ageRange}
            </span>
            <h2 className="mt-1 font-display text-lg sm:text-xl font-bold text-[#022359] dark:text-[#F1F5F9] leading-snug line-clamp-2">
              {story.title}
            </h2>
            <p className="mt-1 text-xs font-semibold text-[#022359]/70 dark:text-[#94A3B8]">
              Como você quer curtir esta história agora?
            </p>
          </div>
        </div>

        {/* Two Large Kid-Friendly Options */}
        <div className="grid grid-cols-1 gap-3">
          <button
            type="button"
            data-testid="format-choose-pdf"
            onClick={() => onChoosePdf(story)}
            className="w-full min-h-[64px] px-5 py-3.5 rounded-2xl bg-[#005EB2] hover:bg-[#004c91] dark:bg-[#1D6FD6] dark:hover:bg-[#257BE6] active:scale-[0.98] text-white shadow-md transition-all flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                {hasAudio ? (
                  <Headphones className="w-6 h-6 text-[#FBD705]" />
                ) : (
                  <BookOpen className="w-6 h-6 text-[#FBD705]" />
                )}
              </div>
              <div className="min-w-0">
                <p className="font-display font-bold text-base sm:text-lg leading-tight">
                  {hasAudio ? '📖 Ler e Ouvir' : '📖 Ler Gibi'}
                </p>
                <p className="text-xs font-semibold text-white/80 truncate">
                  {hasAudio
                    ? `Gibi em PDF (${story.pageCount} ${
                        story.pageCount === 1 ? 'pág.' : 'págs.'
                      }) com narração em áudio`
                    : `Abrir livrinho em PDF (${story.pageCount} ${
                        story.pageCount === 1 ? 'página' : 'páginas'
                      })`}
                </p>
              </div>
            </div>
          </button>

          <button
            type="button"
            data-testid="format-choose-video"
            onClick={() => onChooseVideo(story)}
            className="w-full min-h-[64px] px-5 py-3.5 rounded-2xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] text-[#08142B] shadow-md transition-all flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#08142B]/12 flex items-center justify-center shrink-0">
                <Play className="w-6 h-6 fill-[#FC2E5E] text-[#FC2E5E]" />
              </div>
              <div className="min-w-0">
                <p className="font-display font-bold text-base sm:text-lg leading-tight">
                  ▶️ Assistir Vídeo
                </p>
                <p className="text-xs font-bold text-[#08142B]/75 truncate">
                  Abrir vídeo da história em tela cheia
                </p>
              </div>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
