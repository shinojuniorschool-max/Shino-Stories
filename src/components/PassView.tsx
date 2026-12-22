import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Check,
  Crown,
  QrCode,
  ShieldCheck,
  Sparkles,
  X,
  RotateCcw,
  ExternalLink,
} from 'lucide-react';
import type { PassSettings, PassState } from '../types/story';
import {
  formatDateBR,
  generateDemoPixCopyPaste,
  isPassCurrentlyActive,
} from '../utils/accessRules';
import {
  DEFAULT_PASS_SETTINGS,
  formatCurrencyBRL,
  formatDurationLabel,
  formatMonthlyBreakdownText,
  formatPlanFrequencyLabel,
  validateAsaasUrl,
} from '../utils/passSettings';

interface PassViewProps {
  passState: PassState;
  passSettings?: PassSettings;
  onActivatePass: () => void;
  onResetToFreeMode: () => void;
  onGoToShelf: () => void;
}

export const PassView: React.FC<PassViewProps> = ({
  passState,
  passSettings = DEFAULT_PASS_SETTINGS,
  onActivatePass,
  onResetToFreeMode,
  onGoToShelf,
}) => {
  const [showPixModal, setShowPixModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [justActivated, setJustActivated] = useState(false);

  const passActive = isPassCurrentlyActive(passState);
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

  const pixCode = useMemo(
    () =>
      generateDemoPixCopyPaste(`${passSettings.durationMonths}MESES2026`),
    [passSettings.durationMonths]
  );

  const handleCopyPix = async () => {
    try {
      await navigator.clipboard.writeText(pixCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleSimulateApproval = () => {
    onActivatePass();
    setShowPixModal(false);
    setJustActivated(true);
  };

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

          {passActive && (
            <div className="mt-4 rounded-2xl bg-[#16A34A]/20 border border-[#4ADE80]/50 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <CheckCircle2 className="w-5 h-5 text-[#4ADE80] shrink-0" />
                <span>
                  Passe Ativo • {durationLabel} (válido até{' '}
                  <strong className="tabular-nums text-[#FBD705]">
                    {formatDateBR(passState.expiresAt)}
                  </strong>
                  )
                </span>
              </div>
              {justActivated && (
                <button
                  type="button"
                  onClick={onGoToShelf}
                  className="text-xs font-extrabold underline text-[#FBD705] hover:text-white"
                >
                  Ir para a Estante →
                </button>
              )}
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

          {/* Primary Action Button (opens Asaas URL in new tab when configured, otherwise built-in Pix modal) */}
          <div className="space-y-2.5">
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
              <button
                type="button"
                data-testid="pass-generate-pix-button"
                onClick={() => setShowPixModal(true)}
                className="w-full min-h-[54px] px-6 py-3 rounded-2xl bg-[#FBD705] hover:bg-[#ffe135] active:scale-[0.98] text-[#08142B] font-display font-bold text-base sm:text-lg flex items-center justify-center gap-2.5 shadow-md transition-all"
              >
                <QrCode className="w-5 h-5 text-[#005EB2] shrink-0" />
                <span>GERAR PIX • {formattedPrice}</span>
              </button>
            )}
            <p className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#022359]/70 dark:text-[#94A3B8] text-center">
              <ShieldCheck className="w-4 h-4 text-[#005EB2] dark:text-[#FBD705] shrink-0" />
              Pagamento via Asaas • Liberação automática
            </p>
          </div>
        </div>
      </section>

      {/* Discreet Test Control to Return to Free Mode */}
      <div className="flex flex-col items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            onResetToFreeMode();
            setJustActivated(false);
          }}
          className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold text-[#022359]/65 dark:text-[#94A3B8] hover:text-[#FC2E5E] dark:hover:text-[#FC2E5E] hover:bg-white/60 dark:hover:bg-[#112240] inline-flex items-center gap-1.5 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Voltar para Modo Gratuito
        </button>
      </div>

      {/* Asaas-Ready Pix Checkout Modal */}
      {showPixModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#040B1A]/80 backdrop-blur-md p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pix-modal-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#112240] border border-[#C4DCF2] dark:border-[rgba(148,163,184,0.16)] shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
            <div className="w-10 h-1.5 rounded-full bg-[#022359]/20 dark:bg-[#94A3B8]/35 mx-auto mt-3 sm:hidden" />

            <div className="p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#005EB2] dark:text-[#FBD705]">
                    Checkout Pix • Integração Asaas
                  </p>
                  <h3
                    id="pix-modal-title"
                    className="font-display text-xl font-bold text-[#022359] dark:text-[#F1F5F9] mt-0.5"
                  >
                    Pague {formattedPrice} via Pix
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPixModal(false)}
                  aria-label="Fechar modal de pagamento Pix"
                  className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 rounded-xl flex items-center justify-center text-[#022359]/70 dark:text-[#94A3B8] hover:bg-[#E7F1F9] dark:hover:bg-[#0B1A33]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Simulated Crisp QR Code */}
              <div className="flex flex-col items-center">
                <div className="p-3.5 rounded-2xl bg-white border-2 border-[#005EB2] shadow-md">
                  <svg
                    width="176"
                    height="176"
                    viewBox="0 0 21 21"
                    className="block"
                    role="img"
                    aria-label={`QR Code Pix Passe Shino Stories ${formattedPrice}`}
                  >
                    <rect width="21" height="21" fill="#FFFFFF" />
                    {/* Top-left finder */}
                    <rect x="1" y="1" width="5" height="5" fill="#022359" />
                    <rect x="2" y="2" width="3" height="3" fill="#FFFFFF" />
                    <rect x="3" y="3" width="1" height="1" fill="#022359" />
                    {/* Top-right finder */}
                    <rect x="15" y="1" width="5" height="5" fill="#022359" />
                    <rect x="16" y="2" width="3" height="3" fill="#FFFFFF" />
                    <rect x="17" y="3" width="1" height="1" fill="#022359" />
                    {/* Bottom-left finder */}
                    <rect x="1" y="15" width="5" height="5" fill="#022359" />
                    <rect x="2" y="16" width="3" height="3" fill="#FFFFFF" />
                    <rect x="3" y="17" width="1" height="1" fill="#022359" />
                    {/* Data modules */}
                    {[
                      [8, 1], [10, 1], [12, 1], [8, 3], [9, 3], [11, 3], [13, 3],
                      [8, 5], [12, 5], [1, 8], [3, 8], [5, 8], [7, 8], [10, 8], [13, 8], [16, 8], [19, 8],
                      [2, 10], [4, 10], [8, 10], [11, 10], [14, 10], [17, 10], [18, 10],
                      [1, 12], [5, 12], [7, 12], [9, 12], [12, 12], [15, 12], [19, 12],
                      [8, 14], [10, 14], [13, 14], [16, 14], [18, 14],
                      [8, 16], [9, 16], [12, 16], [14, 16], [17, 16], [19, 16],
                      [8, 18], [11, 18], [13, 18], [15, 18], [18, 18],
                      [9, 19], [12, 19], [16, 19], [19, 19],
                    ].map(([x, y], i) => (
                      <rect
                        key={i}
                        x={x}
                        y={y}
                        width="1.05"
                        height="1.05"
                        fill="#022359"
                      />
                    ))}
                    {/* Center Shino accent square */}
                    <rect x="9" y="9" width="3" height="3" rx="0.5" fill="#005EB2" />
                    <circle cx="10.5" cy="10.5" r="0.8" fill="#FBD705" />
                  </svg>
                </div>
                <p className="mt-2.5 text-xs font-bold text-[#022359]/75 dark:text-[#94A3B8] text-center">
                  Escaneie com o app do seu banco ou copie o código Pix abaixo
                </p>
              </div>

              {/* Pix Copia e Cola */}
              <div className="space-y-2">
                <label
                  htmlFor="pix-copy-code"
                  className="block text-xs font-extrabold uppercase tracking-wide text-[#022359]/75 dark:text-[#94A3B8]"
                >
                  Pix Copia e Cola
                </label>
                <div className="flex items-stretch gap-2">
                  <input
                    id="pix-copy-code"
                    type="text"
                    readOnly
                    value={pixCode}
                    className="flex-1 min-w-0 rounded-xl bg-[#E7F1F9] dark:bg-[#0B1A33] border border-[#C4DCF2] dark:border-[#243B61] px-3 py-2.5 font-mono text-xs text-[#022359] dark:text-[#E2E8F0] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopyPix}
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#005EB2] dark:bg-[#1D6FD6] hover:bg-[#004c91] dark:hover:bg-[#257BE6] text-white font-bold text-xs inline-flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4" />
                        Copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        Copiar
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Instant Test Approval Button */}
              <div className="pt-1 border-t border-[#D5E6F6] dark:border-[rgba(148,163,184,0.16)] space-y-2">
                <button
                  type="button"
                  onClick={handleSimulateApproval}
                  className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] active:scale-[0.98] text-white font-display font-bold text-base inline-flex items-center justify-center gap-2 shadow-md transition-all"
                >
                  <Sparkles className="w-5 h-5" />
                  Simular Pagamento Aprovado
                </button>
                <p className="text-[11px] font-semibold text-center text-[#022359]/65 dark:text-[#94A3B8]">
                  Modo de demonstração: libera imediatamente +{durationLabel} de Passe Ativo para teste.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
