import React from 'react';
import { AlertTriangle, Loader2, RotateCcw } from 'lucide-react';
import { isChunkLoadError, trySingleAutoReload } from '../utils/chunkRecovery';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  isAutoReloading: boolean;
  errorName: string;
  errorMessage: string;
  componentStack: string;
}

/**
 * Top-level ErrorBoundary so older tablets or unexpected runtime failures show
 * a clear diagnostic message and recovery actions instead of a blank screen.
 * Automatically performs a single silent reload when a stale deploy chunk fails to load.
 */
export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      isAutoReloading: false,
      errorName: '',
      errorMessage: '',
      componentStack: '',
    };
  }

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    if (error instanceof Error) {
      return {
        hasError: true,
        errorName: error.name || 'Error',
        errorMessage: error.message || 'Erro desconhecido ao renderizar o aplicativo.',
      };
    }
    return {
      hasError: true,
      errorName: 'Error',
      errorMessage:
        typeof error === 'string' && error.trim()
          ? error
          : 'Erro desconhecido ao renderizar o aplicativo.',
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    try {
      // If a fresh Vercel deploy replaced a lazy chunk, silently reload ONCE before showing an error
      if (isChunkLoadError(error) && trySingleAutoReload()) {
        this.setState({ isAutoReloading: true });
        return;
      }

      const stack = info?.componentStack ? String(info.componentStack).trim() : '';
      if (stack) {
        this.setState({ componentStack: stack });
      }
      if (typeof console !== 'undefined' && typeof console.error === 'function') {
        console.error('[Shino Stories ErrorBoundary]', error, info);
      }
    } catch {
      // Never throw inside error reporting
    }
  }

  handleReload = (): void => {
    try {
      window.location.reload();
    } catch {
      this.setState({
        hasError: false,
        isAutoReloading: false,
        errorName: '',
        errorMessage: '',
        componentStack: '',
      });
    }
  };

  handleRetry = (): void => {
    this.setState({
      hasError: false,
      isAutoReloading: false,
      errorName: '',
      errorMessage: '',
      componentStack: '',
    });
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (this.state.isAutoReloading) {
      return (
        <div
          role="status"
          className="min-h-screen-safe w-full flex flex-col items-center justify-center gap-3 p-6 bg-[#08142B] text-[#F1F5F9]"
        >
          <Loader2 className="w-8 h-8 animate-spin text-[#FBD705]" />
          <p className="font-display font-bold text-base">
            Atualizando o Shino Stories...
          </p>
        </div>
      );
    }

    const { errorName, errorMessage } = this.state;

    return (
      <div
        role="alert"
        data-testid="app-error-boundary"
        className="min-h-screen-safe w-full flex items-center justify-center p-4 sm:p-6 bg-[#08142B] text-[#F1F5F9]"
      >
        <div className="w-full max-w-md rounded-3xl bg-[#112240] border border-[rgba(148,163,184,0.2)] p-6 sm:p-7 shadow-2xl text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FC2E5E]/15 border border-[#FC2E5E]/30 flex items-center justify-center text-[#FC2E5E] mb-4">
            <AlertTriangle className="w-7 h-7" />
          </div>

          <h1 className="font-display font-bold text-xl sm:text-2xl text-[#F1F5F9]">
            Ops! Algo deu errado no Shino Stories
          </h1>

          <p className="mt-2 text-sm text-[#94A3B8] leading-relaxed">
            Ocorreu um problema inesperado neste dispositivo. Você pode tentar
            novamente ou recarregar o aplicativo.
          </p>

          <div
            data-testid="error-boundary-message"
            className="mt-4 rounded-2xl bg-[#0B1A33] border border-[rgba(148,163,184,0.16)] p-3.5 text-left overflow-auto max-h-40"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#FBD705] mb-1">
              Detalhes do erro ({errorName || 'Erro'})
            </p>
            <p className="text-xs font-mono text-[#E2E8F0] break-words select-all">
              {errorMessage}
            </p>
          </div>

          <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 min-h-[46px] px-4 rounded-2xl bg-[#FBD705] hover:bg-[#ffe135] text-[#08142B] font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Recarregar aplicativo
            </button>

            <button
              type="button"
              onClick={this.handleRetry}
              className="flex-1 min-h-[46px] px-4 rounded-2xl bg-[#1D6FD6] hover:bg-[#257BE6] text-white font-display font-bold text-sm inline-flex items-center justify-center transition-colors"
            >
              Tentar novamente
            </button>
          </div>
        </div>
      </div>
    );
  }
}
