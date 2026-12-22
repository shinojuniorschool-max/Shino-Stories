import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Crown,
  ExternalLink,
  LogIn,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import type { PassSettings, StudentSession } from '../types/story';
import {
  DEFAULT_PASS_SETTINGS,
  formatCurrencyBRL,
  formatDurationLabel,
  formatMonthlyBreakdownText,
  formatPlanFrequencyLabel,
  validateAsaasUrl,
} from '../utils/passSettings';
import { formatExpiresAtBR, isStudentPassValid } from '../utils/studentPass';

interface PassViewProps {
  studentSession: StudentSession | null;
  passSettings?: PassSettings;
  onOpenLogin: () => void;
  onGoToShelf: () => void;
}

export const PassView: React.FC<PassViewProps> = ({
  studentSession,
  passSettings = DEFAULT_PASS_SETTINGS,
  onOpenLogin,
  onGoToShelf,
}) => {
  const [showUnavailableNotice, setShowUnavailableNotice] = useState(false);

  // Active pass badge is shown ONLY when a real Supabase student is logged in with has_pass = true and non-expired expires_at
  const hasValidStudentPass = isStudentPassValid(studentSession);
  const expiresAtFormatted = hasValidStudentPass
    ? formatExpiresAtBR(studentSession?.expiresAt)
    : null;

  const formattedPrice = formatCurrencyBRL(passSettings.price);
  const durationLabel = formatDurationLabel(passSettings.durationMonths);
  const frequencyLabel = formatPlanFrequencyLabel(passSettings.durationMonths);
  const monthlyBreakdown = formatMonthlyBreakdownText(
    passSettings.price,
    passSettings.durationMonths
  );
  const asaasCheck = validateAsaasUrl(passSettings.asaasUrl);
  const safeAsaasUrl = asaasCheck.valid ? asaasCheck.normalized : null;

  const passBenefits = useMemo(
    () => [
      'Todas as histórias e gibis liberados imediatamente na estante',
      'Coleções completas: Gibis da Luísa, Inglês, Bíblicas e Matemática',
      'Novas histórias educativas adicionadas todo mês pela Shino School',
      `Sem cobrança recorrente: renovação 100% opcional após ${
        passSettings.durationMonths === 1 ? 'o mês' : `os ${durationLabel}`
      }`,
    ],
    [durationLabel, passSettings.durationMonths]
  );

  return (
    <div className="space-y-6 pb-8 max-w-2xl mx-auto">
      {/* Main Pass Hero Card */}
      <section className="rounded-3xl overflow-hidden bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] shadow-lg">
        {/* Top Brand Highlight Header */}
        <div className="bg-gradient-to-br from-[#005EB2] via-[#0B2A5B] to-[#08142B] dark:from-[#162C52] dark:via-[#112240] dark:to-[#0B1A33] p-6 sm:p-8 text-white dark:border-b dark:border-[rgba(148,163,184,0.14)]">
          <div
            data-testid="pass-promo-badge"
            className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#FBD705]"
          >
            <Crown className="w-4 h-4 shrink-0" />
            <span>{passSettings.promoBadge}</span>
          </div>
          <h1
            data-testid="pass-hero-title"
            className="mt-2 font-display text-2xl sm:text-4xl font-bold leading-tight text-white [text-wrap:balance]"
          >
            Acesso Completo por {durationLabel}!
          </h1>
          <p
            data-testid="pass-hero-subtitle"
            className="mt-2 text-sm sm:text-base font-bold text-[#FBD705]"
          >
            Apenas {formattedPrice} no Pix • Sem mensalidade e sem cartão preso!
          </p>

          {hasValidStudentPass && studentSession && (
            <div
              data-testid="pass-active-banner"
              className="mt-4 rounded-2xl bg-[#16A34A]/20 border border-[#4ADE80]/50 px-4 py-3 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <CheckCircle2 className="w-5 h-5 text-[#4ADE80] shrink-0" />
                <span>
                  {expiresAtFormatted ? (
                    <>
                      Passe Ativo (válido até{' '}
                      <strong className="tabular-nums text-[#FBD705]">
                        {expiresAtFormatted}
                      </strong>
                      )
                    </>
                  ) : (
                    'Passe Ativo • Acesso completo liberado'
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={onGoToShelf}
                className="text-xs font-extrabold underline text-[#FBD705] hover:text-white"
              >
                Ir para a Estante →
              </button>
            </div>
          )}
        </div>

        {/* Benefits + CTA */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-[#022359] dark:text-[#F1F5F9]">
              O que está incluído no Passe Shino Stories:
            </h2>
            <ul className="space-y-3">
              {passBenefits.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 text-sm sm:text-base font-semibold text-[#022359]/90 dark:text-[#E2E8F0]"
                >
                  <CheckCircle2 className="w-5 h-5 text-[#005EB2] dark:text-[#FBD705] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Pricing highlight strip */}
          <div className="rounded-2xl bg-[#E7F1F9] dark:bg-[#0B1A33] p-4 flex items-center justify-between gap-4 border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)]">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wide text-[#005EB2] dark:text-[#FBD705]">
                {frequencyLabel}
              </p>
              <p
                data-testid="pass-monthly-breakdown"
                className="text-xs font-semibold text-[#022359]/75 dark:text-[#94A3B8] mt-0.5"
              >
                {monthlyBreakdown} para toda a família ler
              </p>
            </div>
            <div className="text-right shrink-0">
              <p
                data-testid="pass-big-price"
                className="font-display text-2xl sm:text-3xl font-bold text-[#022359] dark:text-[#FBD705] tabular-nums leading-none"
              >
                {formattedPrice}
              </p>
              <p className="text-[11px] font-bold text-[#022359]/65 dark:text-[#94A3B8] mt-0.5">
                por {durationLabel}
              </p>
            </div>
          </div>

          {/* Primary Action Button: opens real Asaas link in new tab (no local simulation) */}
          <div className="space-y-3">
            {safeAsaasUrl ? (
              <a
                href={safeAsaasUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="pass-generate-pix-link"
                className="w-full min-h-[54px] px-6 py-3 rounded-2xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] text-[#08142B] font-display font-bold text-base sm:text-lg flex items-center justify-center gap-2.5 shadow-md transition-all no-underline"
              >
                <QrCode className="w-5 h-5 text-[#005EB2] shrink-0" />
                <span>GERAR PIX • {formattedPrice}</span>
                <ExternalLink className="w-4 h-4 text-[#08142B]/70 shrink-0" />
              </a>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="pass-generate-pix-button"
                  onClick={() => setShowUnavailableNotice(true)}
                  className="w-full min-h-[54px] px-6 py-3 rounded-2xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] text-[#08142B] font-display font-bold text-base sm:text-lg flex items-center justify-center gap-2.5 shadow-md transition-all"
                >
                  <QrCode className="w-5 h-5 text-[#005EB2] shrink-0" />
                  <span>GERAR PIX • {formattedPrice}</span>
                </button>
                {showUnavailableNotice && (
                  <div
                    role="status"
                    className="rounded-2xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[#243B61] p-3.5 text-xs font-bold text-[#022359] dark:text-[#E2E8F0] flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 text-[#005EB2] dark:text-[#FBD705] shrink-0 mt-0.5" />
                    <span>
                      O link de pagamento Pix está sendo atualizado pela equipe
                      da Shino School. Em instantes estará disponível por aqui.
                    </span>
                  </div>
                )}
              </>
            )}

            <p className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#022359]/70 dark:text-[#94A3B8] text-center">
              <ShieldCheck className="w-4 h-4 text-[#005EB2] dark:text-[#FBD705] shrink-0" />
              Pagamento via Asaas • Após a confirmação, acesse com seu e-mail
            </p>

            {!hasValidStudentPass && (
              <div className="pt-2 border-t border-[#D5E6F6] dark:border-[rgba(148,163,184,0.16)] flex justify-center">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-[#005EB2] dark:text-[#FBD705] hover:bg-[#E7F1F9] dark:hover:bg-[#0B1A33] inline-flex items-center gap-1.5 transition-colors"
                >
                  <LogIn className="w-4 h-4" />
                  Já pagou ou é aluno? Entrar com seu e-mail
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
