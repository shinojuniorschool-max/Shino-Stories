import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        aria-label="Instalar aplicativo Shino Stories"
        className="min-h-[38px] min-w-[38px] sm:min-h-[40px] px-2 sm:px-3 py-1.5 rounded-xl bg-[#005EB2] hover:bg-[#004c91] text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">Instalar App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Como instalar no iPhone ou iPad"
          className="min-h-[38px] min-w-[38px] sm:min-h-[40px] px-2 sm:px-3 py-1.5 rounded-xl bg-[#005EB2] text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Instalar</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#011536]/80 backdrop-blur-sm p-4"
          >
            <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#011536] border border-[#C4DCF2] dark:border-[#005EB2]/60 p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-2">
                <h3
                  id="ios-install-title"
                  className="font-display text-lg font-bold text-[#022359] dark:text-[#E7F1F9]"
                >
                  Instalar Shino Stories no iPhone
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fechar instruções de instalação"
                  className="min-h-[40px] min-w-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-xl text-[#022359]/70 dark:text-[#E7F1F9]/70"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-[#022359]/85 dark:text-[#E7F1F9]/85 list-decimal list-inside">
                <li>
                  Toque no botão <strong>Compartilhar</strong> na barra do
                  Safari.
                </li>
                <li>
                  Role para baixo e toque em{' '}
                  <strong>Adicionar à Tela de Início</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[#FBD705] text-[#022359] font-display font-bold text-sm"
              >
                Entendi!
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
