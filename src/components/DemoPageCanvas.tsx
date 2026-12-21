import React from 'react';
import type { DemoStoryPage } from '../types/story';

interface DemoPageCanvasProps {
  storyTitle: string;
  page: DemoStoryPage;
  totalPages: number;
  fullscreen?: boolean;
}

const SceneIllustration: React.FC<{ sceneKey: string }> = ({ sceneKey }) => {
  const prefix = sceneKey.split('-')[0];
  const step = Number(sceneKey.split('-')[1] || 1);

  if (prefix === 'papelaria') {
    return (
      <svg viewBox="0 0 420 230" className="w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id="papBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={step === 3 ? '#FFE7A3' : '#7AD5FF'} />
            <stop offset="100%" stopColor="#FFFDF5" />
          </linearGradient>
        </defs>
        <rect width="420" height="230" fill="url(#papBg)" />
        {/* Colorful shelf stripes */}
        <rect x="24" y="28" width="372" height="16" rx="8" fill="#FC2E5E" />
        <rect x="24" y="182" width="372" height="28" rx="8" fill="#005EB2" opacity="0.16" />

        {step === 1 && (
          <>
            {/* Pencils & crayons display */}
            {['#FC2E5E', '#FBD705', '#005EB2', '#10B981', '#C50606'].map((col, idx) => (
              <g key={col} transform={`translate(${54 + idx * 34}, 72)`}>
                <rect x="0" y="16" width="18" height="86" rx="4" fill={col} />
                <polygon points="0,16 9,0 18,16" fill="#FFE0B2" />
                <polygon points="6,5 9,0 12,5" fill="#022359" />
              </g>
            ))}
            {/* Star notebook */}
            <rect x="268" y="64" width="96" height="112" rx="12" fill="#022359" stroke="#FBD705" strokeWidth="4" />
            <polygon
              points="316,88 324,106 344,108 329,120 334,140 316,129 298,140 303,120 288,108 308,106"
              fill="#FBD705"
            />
          </>
        )}

        {step === 2 && (
          <>
            {/* Rocket eraser & stickers */}
            <g transform="translate(174, 56)">
              <path d="M36 6 C54 28 54 78 36 108 C18 78 18 28 36 6 Z" fill="#005EB2" stroke="#022359" strokeWidth="3" />
              <circle cx="36" cy="48" r="11" fill="#FBD705" stroke="#022359" strokeWidth="2.5" />
              <polygon points="18,84 4,104 24,98" fill="#FC2E5E" />
              <polygon points="54,84 68,104 48,98" fill="#FC2E5E" />
            </g>
            {/* Smiling friends badges */}
            <circle cx="92" cy="120" r="32" fill="#FFD6B0" stroke="#022359" strokeWidth="3" />
            <circle cx="82" cy="116" r="3.5" fill="#022359" />
            <circle cx="102" cy="116" r="3.5" fill="#022359" />
            <path d="M82 128 Q92 138 102 128" fill="none" stroke="#022359" strokeWidth="3" strokeLinecap="round" />

            <circle cx="328" cy="120" r="32" fill="#F2B88D" stroke="#022359" strokeWidth="3" />
            <circle cx="318" cy="116" r="3.5" fill="#022359" />
            <circle cx="338" cy="116" r="3.5" fill="#022359" />
            <path d="M318 128 Q328 138 338 128" fill="none" stroke="#022359" strokeWidth="3" strokeLinecap="round" />
          </>
        )}

        {step === 3 && (
          <>
            {/* Open sketchbook with comic panels */}
            <rect x="64" y="56" width="292" height="132" rx="14" fill="#FFFFFF" stroke="#022359" strokeWidth="4" />
            <line x1="210" y1="56" x2="210" y2="188" stroke="#022359" strokeWidth="3" />
            <rect x="82" y="74" width="110" height="92" rx="8" fill="#E7F1F9" stroke="#005EB2" strokeWidth="2.5" />
            <circle cx="137" cy="116" r="24" fill="#FBD705" />
            <rect x="228" y="74" width="110" height="42" rx="8" fill="#FFE4EC" stroke="#FC2E5E" strokeWidth="2.5" />
            <rect x="228" y="124" width="110" height="42" rx="8" fill="#FFF7CC" stroke="#022359" strokeWidth="2.5" />
            <text x="283" y="100" textAnchor="middle" fill="#C50606" fontSize="14" fontWeight="700" fontFamily="Fredoka, sans-serif">
              SHINO STORIES!
            </text>
            <text x="283" y="150" textAnchor="middle" fill="#022359" fontSize="12" fontWeight="700" fontFamily="Nunito, sans-serif">
              Meu 1º Gibi ★
            </text>
          </>
        )}
      </svg>
    );
  }

  if (prefix === 'japao') {
    return (
      <svg viewBox="0 0 420 230" className="w-full h-full" aria-hidden="true">
        <rect width="420" height="230" fill={step === 2 ? '#022359' : '#FFE3EC'} />
        {step === 1 && (
          <>
            <circle cx="210" cy="84" r="44" fill="#FC2E5E" />
            <polygon points="74,210 210,76 346,210" fill="#005EB2" />
            <polygon points="210,76 180,112 200,118 210,108 222,118 240,112" fill="#FFFFFF" />
            <polygon points="282,66 352,44 318,92 266,86" fill="#FBD705" stroke="#022359" strokeWidth="3" />
          </>
        )}
        {step === 2 && (
          <>
            {[46, 112, 198, 286, 362].map((x, idx) => (
              <circle key={x} cx={x} cy={38 + (idx % 3) * 24} r="3" fill="#FBD705" />
            ))}
            <path d="M24 166 Q210 76 396 146" stroke="#FBD705" strokeWidth="3" strokeDasharray="8 6" fill="none" />
            {/* Cute airplane */}
            <g transform="translate(186, 86)">
              <rect x="0" y="14" width="66" height="20" rx="10" fill="#FFFFFF" />
              <polygon points="24,14 40,-6 48,14" fill="#FC2E5E" />
              <polygon points="22,34 38,52 46,34" fill="#FC2E5E" />
              <circle cx="50" cy="24" r="4" fill="#005EB2" />
            </g>
            <text x="210" y="198" textAnchor="middle" fill="#E7F1F9" fontSize="14" fontWeight="700" fontFamily="Fredoka, sans-serif">
              Japão ✈ Brasil
            </text>
          </>
        )}
        {step === 3 && (
          <>
            <rect x="128" y="88" width="164" height="106" rx="16" fill="#005EB2" stroke="#022359" strokeWidth="4" />
            <rect x="196" y="88" width="28" height="106" fill="#FBD705" />
            <rect x="128" y="128" width="164" height="24" fill="#FBD705" />
            <polygon points="210,36 254,68 210,86 166,68" fill="#FC2E5E" stroke="#FFFFFF" strokeWidth="3" />
          </>
        )}
      </svg>
    );
  }

  if (prefix === 'encontro') {
    return (
      <svg viewBox="0 0 420 230" className="w-full h-full" aria-hidden="true">
        <rect width="420" height="230" fill="#011536" />
        {[40, 108, 174, 248, 316, 378].map((x, idx) => (
          <circle key={x} cx={x} cy={28 + (idx % 3) * 20} r="3" fill="#FBD705" />
        ))}
        {[106, 210, 314].map((x, idx) => (
          <g key={x} transform={`translate(${x}, ${step === 3 ? 68 + idx * 12 : 104})`}>
            <circle r="30" fill="#FBD705" opacity="0.2" />
            <rect x="-16" y="-22" width="32" height="44" rx="12" fill="#FBD705" stroke="#FFFFFF" strokeWidth="2.5" />
            <rect x="-10" y="-26" width="20" height="5" rx="2" fill="#FC2E5E" />
            <rect x="-10" y="21" width="20" height="5" rx="2" fill="#FC2E5E" />
          </g>
        ))}
        <ellipse cx="210" cy="222" rx="220" ry="44" fill="#005EB2" />
      </svg>
    );
  }

  // Professora / Inglês
  return (
    <svg viewBox="0 0 420 230" className="w-full h-full" aria-hidden="true">
      <rect width="420" height="230" fill="#E7F1F9" />
      <rect x="34" y="24" width="352" height="176" rx="16" fill="#0E5A46" stroke="#C97A36" strokeWidth="8" />
      <text
        x="210"
        y="86"
        textAnchor="middle"
        fill="#FBD705"
        fontSize="28"
        fontWeight="700"
        fontFamily="Fredoka, sans-serif"
      >
        {step === 1 ? 'GOOD MORNING!' : step === 2 ? 'APPLE • BOOK • HAPPY' : 'THANK YOU! ★'}
      </text>
      <text
        x="210"
        y="126"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="16"
        fontWeight="700"
        fontFamily="Nunito, sans-serif"
      >
        {step === 1
          ? 'Yellow • Blue • Red'
          : step === 2
          ? '★★★★★ 5 Estrelinhas!'
          : 'Shino School • Improve your life!'}
      </text>
      <rect x="130" y="148" width="160" height="28" rx="14" fill="#FC2E5E" />
      <text x="210" y="167" textAnchor="middle" fill="#FFFFFF" fontSize="13" fontWeight="700" fontFamily="Fredoka, sans-serif">
        ENGLISH IS FUN!
      </text>
    </svg>
  );
};

export const DemoPageCanvas: React.FC<DemoPageCanvasProps> = ({
  storyTitle,
  page,
  totalPages,
  fullscreen = false,
}) => {
  return (
    <article
      className={`w-full ${
        fullscreen ? 'max-w-2xl h-full max-h-[88vh]' : 'max-w-xl'
      } mx-auto rounded-3xl overflow-hidden bg-white dark:bg-[#022359] border-2 border-[#C4DCF2] dark:border-[#005EB2]/60 shadow-2xl flex flex-col justify-between select-none`}
    >
      {/* Top comic header strip */}
      <div className="px-4 py-2.5 bg-[#F4F9FE] dark:bg-[#011536] border-b border-[#D5E6F6] dark:border-[#005EB2]/40 flex items-center justify-between gap-2">
        <span className="font-display font-semibold text-sm text-[#005EB2] dark:text-[#FBD705] truncate">
          {storyTitle}
        </span>
        <span className="text-xs font-bold tabular-nums text-[#022359]/70 dark:text-[#E7F1F9]/75 shrink-0">
          {page.pageNumber} / {totalPages}
        </span>
      </div>

      {/* Comic Artwork Panel */}
      <div className="p-3 sm:p-4 flex-1 flex flex-col gap-3.5 justify-center">
        <div className="w-full aspect-[16/9] rounded-2xl overflow-hidden border-2 border-[#022359]/15 dark:border-[#E7F1F9]/15 shadow-inner bg-[#E7F1F9]">
          <SceneIllustration sceneKey={page.sceneKey} />
        </div>

        {/* Story narration box */}
        <p className="text-sm sm:text-base font-bold leading-snug text-[#022359] dark:text-[#E7F1F9] bg-[#E7F1F9]/80 dark:bg-[#011536]/80 rounded-2xl px-4 py-3 border border-[#C4DCF2] dark:border-[#005EB2]/40">
          {page.caption}
        </p>

        {/* Speech Bubbles */}
        <div className="space-y-2.5">
          {page.dialogue.map((line, index) => {
            const isRight = index % 2 === 1;
            return (
              <div
                key={`${line.speaker}-${index}`}
                className={`flex ${isRight ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-4 py-2.5 shadow-xs border ${
                    isRight
                      ? 'bg-[#005EB2] text-white border-[#005EB2] rounded-br-sm'
                      : 'bg-[#FFFBE0] dark:bg-[#0B3578] text-[#022359] dark:text-[#E7F1F9] border-[#FBD705] dark:border-[#FBD705]/60 rounded-bl-sm'
                  }`}
                >
                  <p
                    className={`text-[11px] font-extrabold uppercase tracking-wide mb-0.5 ${
                      isRight
                        ? 'text-[#FBD705]'
                        : 'text-[#C50606] dark:text-[#FBD705]'
                    }`}
                  >
                    {line.speaker}
                  </p>
                  <p className="text-sm sm:text-[15px] font-semibold leading-snug">
                    “{line.text}”
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Educational tip footer */}
      {page.highlightTip && (
        <div className="px-4 py-2.5 bg-[#FBD705]/20 dark:bg-[#011536] border-t border-[#FBD705]/40 dark:border-[#005EB2]/40 text-xs sm:text-sm font-bold text-[#022359] dark:text-[#FBD705] text-center">
          {page.highlightTip}
        </div>
      )}
    </article>
  );
};
