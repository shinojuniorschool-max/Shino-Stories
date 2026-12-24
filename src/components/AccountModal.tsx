import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Crown,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  QrCode,
  UserCheck,
  X,
} from 'lucide-react';
import type { StudentSession } from '../types/story';
import type { StudentLoginResult } from '../services/storageService';
import { formatDateBR, isValidEmail } from '../utils/accessRules';
import { formatExpiresAtBR, isStudentPassValid } from '../utils/studentPass';

interface AccountModalProps {
  isOpen: boolean;
  studentSession: StudentSession | null;
  onClose: () => void;
  onLoginByEmail: (email: string) => Promise<StudentLoginResult>;
  onLogout: () => void;
  onGoToPass: () => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  studentSession,
  onClose,
  onLoginByEmail,
  onLogout,
  onGoToPass,
}) => {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    showPassCta?: boolean;
    passCtaLabel?: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setFeedback(null);
      setEmail('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const hasValidSession = isStudentPassValid(studentSession);
  const sessionExpiresBR = hasValidSession
    ? formatExpiresAtBR(studentSession?.expiresAt)
    : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const normalized = email.trim().toLowerCase();
    if (!isValidEmail(normalized)) {
      setFeedback({
        type: 'error',
        message: 'Digite um endereço de e-mail válido.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const result = await onLoginByEmail(normalized);
      if (result.status === 'ok') {
        const validUntil = formatExpiresAtBR(result.session.expiresAt);
        setFeedback({
          type: 'success',
          message: `Bem-vindo(a), ${
            result.session.name || result.session.email
          }! Todas as histórias exclusivas estão liberadas${
            validUntil ? ` (válido até ${validUntil})` : ''
          }.`,
        });
        window.setTimeout(() => {
          onClose();
        }, 900);
      } else if (result.status === 'expired') {
        setFeedback({
          type: 'error',
          message: `Seu passe venceu em ${result.expiredDateBR}. Renove pelo Pix para continuar lendo!`,
          showPassCta: true,
          passCtaLabel: 'Renovar pelo Passe Pix',
        });
      } else if (result.status === 'no_pass') {
        setFeedback({
          type: 'error',
          message:
            'Encontramos seu e-mail, mas o Passe Shino Stories ainda não está ativo. Ative o Passe Pix para liberar todas as histórias!',
          showPassCta: true,
          passCtaLabel: 'Ativar Passe Pix',
        });
      } else if (result.status === 'not_found') {
        setFeedback({
          type: 'error',
          message:
            'E-mail não encontrado na lista de alunos. Confira se digitou corretamente ou ative o Passe Pix.',
          showPassCta: true,
          passCtaLabel: 'Ativar Passe Pix',
        });
      } else {
        setFeedback({
          type: 'error',
          message: result.message,
        });
      }
    } catch {
      setFeedback({
        type: 'error',
        message: 'Erro ao verificar seu e-mail. Tente novamente em instantes.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#040B1A]/80 backdrop-blur-md pt-safe-modal pb-safe px-0 sm:px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
    >
      <div className="w-full sm:max-w-md max-h-full overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] shadow-2xl">
        <div className="w-10 h-1.5 rounded-full bg-[#022359]/20 dark:bg-[#94A3B8]/35 mx-auto mt-3 sm:hidden" />

        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                  hasValidSession
                    ? 'bg-[#FBD705] text-[#08142B]'
                    : 'bg-[#005EB2]/15 dark:bg-[#1D6FD6]/25 text-[#005EB2] dark:text-[#60A5FA]'
                }`}
              >
                {hasValidSession ? (
                  <UserCheck className="w-6 h-6" />
                ) : (
                  <LogIn className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <h2
                  id="account-modal-title"
                  className="font-display text-xl font-bold text-[#022359] dark:text-[#F1F5F9] leading-tight"
                >
                  {hasValidSession ? 'Minha Conta' : 'Entrar no Shino Stories'}
                </h2>
                <p className="text-xs font-semibold text-[#022359]/70 dark:text-[#94A3B8] mt-0.5">
                  {hasValidSession
                    ? 'Sessão de aluno Shino School ativa'
                    : 'Use o e-mail cadastrado para liberar os livros exclusivos'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar janela de conta"
              className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 rounded-xl flex items-center justify-center text-[#022359]/70 dark:text-[#94A3B8] hover:bg-[#E7F1F9] dark:hover:bg-[#0B1A33] transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {hasValidSession && studentSession ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] p-4 space-y-2.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FBD705] text-[#08142B] text-xs font-extrabold">
                  <Crown className="w-3.5 h-3.5" />
                  PASSE ATIVO • ACESSO TOTAL
                </div>
                {studentSession.name && (
                  <p className="font-display text-lg font-bold text-[#022359] dark:text-[#F1F5F9]">
                    {studentSession.name}
                  </p>
                )}
                <p className="text-sm font-semibold text-[#022359]/80 dark:text-[#E2E8F0] break-all">
                  {studentSession.email}
                </p>
                {sessionExpiresBR && (
                  <p className="text-xs font-extrabold text-[#15803D] dark:text-[#4ADE80] tabular-nums">
                    Passe Ativo (válido até {sessionExpiresBR})
                  </p>
                )}
                <p className="text-xs font-semibold text-[#022359]/60 dark:text-[#94A3B8] tabular-nums">
                  Conectado em {formatDateBR(studentSession.loggedInAt)}
                </p>
              </div>

              <p className="text-xs font-semibold text-[#022359]/75 dark:text-[#94A3B8] leading-relaxed">
                Todos os gibis e historinhas marcados como{' '}
                <strong className="text-[#022359] dark:text-[#FBD705]">
                  EXCLUSIVO
                </strong>{' '}
                estão liberados para leitura neste dispositivo.
              </p>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full min-h-[46px] rounded-2xl bg-[#005EB2] dark:bg-[#1D6FD6] hover:bg-[#004c91] dark:hover:bg-[#257BE6] text-white font-display font-bold text-sm transition-colors"
                >
                  Continuar Lendo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLogout();
                    onClose();
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-[#C4DCF2] dark:border-[#243B61] text-xs sm:text-sm font-bold text-[#C50606] dark:text-[#FC2E5E] hover:bg-[#FC2E5E]/10 inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  Sair da Conta
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="student-login-email"
                  className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8] mb-1.5"
                >
                  E-mail do Aluno ou Responsável
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#005EB2] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="student-login-email"
                    type="email"
                    autoComplete="email"
                    autoFocus
                    placeholder="seuemail@exemplo.com.br"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (feedback) setFeedback(null);
                    }}
                    className="w-full min-h-[48px] rounded-2xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[#243B61] pl-10 pr-4 text-sm font-semibold text-[#022359] dark:text-[#F1F5F9] placeholder:text-[#022359]/45 dark:placeholder:text-[#94A3B8]/65 focus:outline-none focus:ring-2 focus:ring-[#1D6FD6] dark:focus:ring-[#FBD705]"
                  />
                </div>
              </div>

              {feedback && (
                <div
                  role="alert"
                  className={`rounded-xl p-3 text-xs font-bold space-y-2 ${
                    feedback.type === 'success'
                      ? 'bg-[#16A34A]/15 text-[#15803D] dark:text-[#4ADE80]'
                      : 'bg-[#FC2E5E]/15 text-[#C50606] dark:text-[#FC2E5E]'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {feedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{feedback.message}</span>
                  </div>
                  {feedback.showPassCta && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onGoToPass();
                      }}
                      className="w-full min-h-[38px] rounded-xl bg-[#FBD705] text-[#08142B] font-display font-bold text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      {feedback.passCtaLabel || 'Ativar Passe Pix'}
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] disabled:opacity-60 text-[#08142B] font-display font-bold text-base inline-flex items-center justify-center gap-2 shadow-md transition-all"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Verificando acesso...
                  </>
                ) : (
                  <>
                    <LogIn className="w-5 h-5" />
                    Entrar e Liberar Acesso
                  </>
                )}
              </button>

              <div className="pt-2 border-t border-[#D5E6F6] dark:border-[rgba(148,163,184,0.16)] text-center">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToPass();
                  }}
                  className="min-h-[40px] px-3 rounded-xl text-xs font-bold text-[#005EB2] dark:text-[#FBD705] hover:underline inline-flex items-center gap-1.5"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  Ainda não tem passe? Ativar Passe Pix
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
