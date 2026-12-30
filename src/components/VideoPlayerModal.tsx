import React, { useEffect } from 'react';
import { AlertCircle, Film, X } from 'lucide-react';
import type { Story } from '../types/story';
import { buildYouTubeEmbedUrl } from '../utils/youtubeHelpers';
import { lockBodyScroll } from '../utils/bodyScrollLock';

interface VideoPlayerModalProps {
  story: Story;
  onClose: () => void;
  returnToReader?: boolean;
}

export const VideoPlayerModal: React.FC<VideoPlayerModalProps> = ({
  story,
  onClose,
  returnToReader = false,
}) => {
  const embedUrl = buildYouTubeEmbedUrl(story.videoUrl);

  // Lock background body scrolling while the pure-CSS fullscreen video overlay is open
  useEffect(() => lockBodyScroll(), []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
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
      className="fixed inset-0 z-[60] h-screen-safe h-[100dvh] w-screen max-w-full overflow-hidden flex flex-col bg-[#08142B] text-white pt-safe pb-safe px-safe"
    >
      {/* Compact Top Bar (extra compact on short landscape mobile screens to maximize video height) */}
      <header
        data-testid="video-player-header"
        className="shrink-0 bg-[#071124]/95 border-b border-white/10 w-full max-w-full box-border"
      >
        <div className="video-header-inner w-full max-w-6xl mx-auto min-h-[54px] px-3 sm:px-6 py-1.5 sm:py-2 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#FC2E5E]/20 border border-[#FC2E5E]/40 text-[#FBD705] flex items-center justify-center shrink-0">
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

          <button
            type="button"
            onClick={onClose}
            data-testid="video-player-exit"
            aria-label={
              returnToReader
                ? 'Sair do vídeo e voltar para o gibi'
                : 'Sair do player de vídeo'
            }
            className="video-header-exit min-h-[40px] sm:min-h-[44px] px-3.5 sm:px-5 py-1.5 sm:py-2 rounded-full bg-[#FBD705] hover:bg-[#ffe135] active:scale-95 text-[#08142B] font-display font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-lg transition-all shrink-0"
          >
            <X className="w-4 h-4 shrink-0" />
            <span>Sair</span>
          </button>
        </div>
      </header>

      {/* Responsive 16:9 YouTube Player Stage: fits 100% within width & height in BOTH portrait and landscape */}
      <div
        data-testid="video-player-stage"
        className="flex-1 min-h-0 w-full flex items-center justify-center p-2 sm:p-4 overflow-hidden"
      >
        {embedUrl ? (
          <div className="video-stage-container max-w-6xl mx-auto">
            <div
              data-testid="video-16x9-wrapper"
              className="video-16x9-box rounded-xl sm:rounded-2xl overflow-hidden bg-black border border-white/15 shadow-2xl"
            >
              <iframe
                src={embedUrl}
                title={story.title}
                data-testid="youtube-video-iframe"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className="block w-full h-full border-0"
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
              {returnToReader ? 'Voltar para o Gibi' : 'Voltar para a Estante'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
