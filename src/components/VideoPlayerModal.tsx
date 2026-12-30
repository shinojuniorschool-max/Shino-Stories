import React, { useEffect } from 'react';
import { AlertCircle, BookOpen, Film, X } from 'lucide-react';
import type { Story } from '../types/story';
import { buildYouTubeEmbedUrl, hasPdfMedia } from '../utils/youtubeHelpers';

interface VideoPlayerModalProps {
  story: Story;
  onClose: () => void;
  onSwitchToPdf?: () => void;
}

export const VideoPlayerModal: React.FC<VideoPlayerModalProps> = ({
  story,
  onClose,
  onSwitchToPdf,
}) => {
  const embedUrl = buildYouTubeEmbedUrl(story.videoUrl);
  const hasPdf = hasPdfMedia(story);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Player de vídeo: ${story.title}`}
      data-testid="video-player-modal"
      className="fixed inset-0 z-50 h-full w-full max-w-full overflow-hidden flex flex-col bg-[#040B1A] text-white"
    >
      {/* Top Bar respecting iOS/iPadOS env(safe-area-inset-top) with large Exit button */}
      <header
        data-testid="video-player-header"
        className="shrink-0 pt-safe bg-[#071124]/95 border-b border-white/10 w-full max-w-full box-border"
      >
        <div className="w-full max-w-6xl mx-auto min-h-[60px] px-3 sm:px-6 py-2 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-[#FC2E5E]/20 border border-[#FC2E5E]/40 text-[#FBD705] flex items-center justify-center shrink-0">
              <Film className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-sm sm:text-base text-white truncate leading-tight">
                {story.title}
              </h2>
              <p className="text-[11px] sm:text-xs font-semibold text-[#94A3B8] truncate">
                {story.category} · {story.ageRange} · Vídeo
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasPdf && onSwitchToPdf && (
              <button
                type="button"
                onClick={onSwitchToPdf}
                data-testid="video-switch-to-pdf"
                aria-label="Ler o gibi em PDF"
                title="Ler o gibi em PDF"
                className="min-h-[42px] px-3 sm:px-4 py-2 rounded-full bg-[#112240] hover:bg-[#1B345E] active:scale-95 text-white border border-white/20 font-display font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-sm transition-all whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-4 h-4 shrink-0 text-[#FBD705]" />
                <span>Ler Gibi</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              data-testid="video-player-exit"
              aria-label="Sair do player de vídeo"
              className="min-h-[44px] px-4 sm:px-5 py-2 rounded-full bg-[#FBD705] hover:bg-[#ffe135] active:scale-95 text-[#08142B] font-display font-bold text-sm inline-flex items-center gap-1.5 shadow-lg transition-all shrink-0"
            >
              <X className="w-4 h-4 shrink-0" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </header>

      {/* Responsive 16:9 YouTube Privacy-Enhanced Player Stage */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center p-3 sm:p-6 pb-safe overflow-y-auto">
        {embedUrl ? (
          <div className="w-full max-w-5xl mx-auto">
            <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-black border border-white/15 shadow-2xl">
              <iframe
                src={embedUrl}
                title={story.title}
                data-testid="youtube-video-iframe"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className="absolute inset-0 w-full h-full border-0"
              />
            </div>
          </div>
        ) : (
          <div
            role="alert"
            className="max-w-sm rounded-2xl bg-[#112240] border border-[#FC2E5E]/50 p-6 text-center space-y-3 shadow-xl"
          >
            <AlertCircle className="w-9 h-9 mx-auto text-[#FC2E5E]" />
            <p className="font-display font-bold text-base text-white">
              Vídeo indisponível no momento
            </p>
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              O link deste vídeo no YouTube não está configurado corretamente.
              Peça para a equipe da Shino School verificar o cadastro.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-5 rounded-xl bg-[#FBD705] text-[#08142B] font-display font-bold text-sm"
            >
              Voltar para a Estante
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
