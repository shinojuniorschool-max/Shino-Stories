import React from 'react';
import type { Story } from '../types/story';

interface StoryCoverArtProps {
  story: Story;
  className?: string;
}

export const StoryCoverArt: React.FC<StoryCoverArtProps> = ({
  story,
  className = '',
}) => {
  // Uploaded PDF Page 1 thumbnail
  if (story.coverDataUrl) {
    return (
      <div
        className={`relative w-full h-full overflow-hidden bg-[#011536] ${className}`}
      >
        <img
          src={story.coverDataUrl}
          alt={`Capa do gibi ${story.title}`}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-top"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
      </div>
    );
  }

  switch (story.coverSceneKey) {
    case 'papelaria':
      return (
        <div
          className={`relative w-full h-full overflow-hidden bg-gradient-to-b from-[#39B8FF] via-[#7AD5FF] to-[#FFF2B2] ${className}`}
        >
          <svg
            viewBox="0 0 300 400"
            className="w-full h-full"
            aria-hidden="true"
            preserveAspectRatio="xMidYMid slice"
          >
            {/* Soft clouds & sun */}
            <circle cx="248" cy="54" r="30" fill="#FBD705" />
            <circle cx="248" cy="54" r="38" fill="#FBD705" opacity="0.28" />
            <g fill="#FFFFFF" opacity="0.9">
              <ellipse cx="64" cy="58" rx="34" ry="15" />
              <ellipse cx="86" cy="50" rx="22" ry="13" />
              <ellipse cx="184" cy="86" rx="24" ry="10" />
            </g>

            {/* Awning of Papelaria Arco-Íris */}
            <path d="M22 142 H278 L266 176 H34 Z" fill="#FC2E5E" />
            <rect x="64" y="142" width="34" height="34" fill="#FFFFFF" />
            <rect x="132" y="142" width="36" height="34" fill="#FBD705" />
            <rect x="202" y="142" width="34" height="34" fill="#FFFFFF" />
            <rect
              x="44"
              y="112"
              width="212"
              height="32"
              rx="10"
              fill="#022359"
              stroke="#FBD705"
              strokeWidth="3"
            />
            <text
              x="150"
              y="133"
              textAnchor="middle"
              fill="#FBD705"
              fontSize="13"
              fontWeight="700"
              fontFamily="Fredoka, sans-serif"
            >
              PAPELARIA ARCO-ÍRIS
            </text>

            {/* Shop window with notebooks & crayons */}
            <rect
              x="36"
              y="176"
              width="228"
              height="118"
              fill="#FFFDF5"
              stroke="#005EB2"
              strokeWidth="4"
            />
            {/* Giant pencils inside shop */}
            <g transform="translate(56, 198)">
              <rect x="0" y="14" width="16" height="62" rx="3" fill="#FC2E5E" />
              <polygon points="0,14 8,0 16,14" fill="#FFE0B2" />
              <polygon points="5,5 8,0 11,5" fill="#022359" />
            </g>
            <g transform="translate(80, 190)">
              <rect x="0" y="14" width="16" height="70" rx="3" fill="#FBD705" />
              <polygon points="0,14 8,0 16,14" fill="#FFE0B2" />
              <polygon points="5,5 8,0 11,5" fill="#022359" />
            </g>
            <g transform="translate(104, 202)">
              <rect x="0" y="14" width="16" height="58" rx="3" fill="#005EB2" />
              <polygon points="0,14 8,0 16,14" fill="#FFE0B2" />
              <polygon points="5,5 8,0 11,5" fill="#022359" />
            </g>

            {/* Star notebook */}
            <rect
              x="188"
              y="196"
              width="56"
              height="74"
              rx="8"
              fill="#005EB2"
              stroke="#022359"
              strokeWidth="3"
            />
            <polygon
              points="216,214 221,226 234,227 224,235 227,248 216,241 205,248 208,235 198,227 211,226"
              fill="#FBD705"
            />

            {/* Luísa character in foreground */}
            <g transform="translate(115, 224)">
              {/* Hair back */}
              <circle cx="35" cy="30" r="28" fill="#4A2511" />
              <circle cx="10" cy="36" r="11" fill="#4A2511" />
              <circle cx="60" cy="36" r="11" fill="#4A2511" />
              {/* Hair bows */}
              <circle cx="12" cy="24" r="5" fill="#FC2E5E" />
              <circle cx="58" cy="24" r="5" fill="#FC2E5E" />
              {/* Dress */}
              <path
                d="M14 58 L56 58 L64 112 L6 112 Z"
                fill="#FC2E5E"
                stroke="#022359"
                strokeWidth="3"
              />
              {/* Yellow backpack straps */}
              <rect x="19" y="60" width="7" height="32" rx="3" fill="#FBD705" />
              <rect x="44" y="60" width="7" height="32" rx="3" fill="#FBD705" />
              {/* Face */}
              <circle
                cx="35"
                cy="34"
                r="22"
                fill="#FFD6B0"
                stroke="#022359"
                strokeWidth="2.5"
              />
              {/* Bangs */}
              <path d="M14 28 C20 12, 50 12, 56 28 C46 22, 24 22, 14 28 Z" fill="#4A2511" />
              {/* Eyes & smile */}
              <circle cx="27" cy="34" r="3" fill="#022359" />
              <circle cx="43" cy="34" r="3" fill="#022359" />
              <circle cx="21" cy="40" r="3.5" fill="#FC2E5E" opacity="0.35" />
              <circle cx="49" cy="40" r="3.5" fill="#FC2E5E" opacity="0.35" />
              <path
                d="M28 42 Q35 49 42 42"
                fill="none"
                stroke="#022359"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </g>

            {/* Bottom title plate */}
            <rect x="0" y="314" width="300" height="86" fill="#022359" />
            <rect x="0" y="314" width="300" height="5" fill="#FBD705" />
            <text
              x="150"
              y="345"
              textAnchor="middle"
              fill="#FBD705"
              fontSize="11"
              fontWeight="700"
              fontFamily="Nunito, sans-serif"
            >
              GIBIS DA LUÍSA
            </text>
            <text
              x="150"
              y="368"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="17"
              fontWeight="700"
              fontFamily="Fredoka, sans-serif"
            >
              Um Sábado na Papelaria
            </text>
          </svg>
        </div>
      );

    case 'japao':
      return (
        <div
          className={`relative w-full h-full overflow-hidden bg-gradient-to-b from-[#FFB4C8] via-[#FFE1EA] to-[#D4EEFF] ${className}`}
        >
          <svg
            viewBox="0 0 300 400"
            className="w-full h-full"
            aria-hidden="true"
            preserveAspectRatio="xMidYMid slice"
          >
            {/* Red rising sun */}
            <circle cx="150" cy="116" r="56" fill="#FC2E5E" opacity="0.9" />
            <circle cx="150" cy="116" r="68" fill="#FC2E5E" opacity="0.18" />

            {/* Mount Fuji */}
            <polygon points="24,282 150,118 276,282" fill="#005EB2" />
            <polygon
              points="150,118 118,160 132,166 150,154 166,166 182,160"
              fill="#FFFFFF"
            />

            {/* Ocean waves */}
            <path
              d="M0 264 Q50 248 100 264 T200 264 T300 264 V320 H0 Z"
              fill="#022359"
              opacity="0.88"
            />
            <path
              d="M0 282 Q60 268 120 282 T240 282 T300 282 V320 H0 Z"
              fill="#005EB2"
            />

            {/* Golden Origami Tsuru flying */}
            <g transform="translate(154, 158) rotate(-10)">
              <polygon
                points="0,34 42,18 96,2 56,42"
                fill="#FBD705"
                stroke="#022359"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <polygon
                points="28,36 74,48 52,66"
                fill="#FFE95C"
                stroke="#022359"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <polygon
                points="22,30 -18,12 10,44"
                fill="#FBD705"
                stroke="#022359"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
            </g>

            {/* Sakura branch & petals */}
            <path
              d="M-5 56 Q72 78 112 62"
              stroke="#5A2A27"
              strokeWidth="6"
              fill="none"
              strokeLinecap="round"
            />
            {[
              [42, 66],
              [78, 62],
              [106, 58],
              [240, 88],
              [262, 134],
              [46, 174],
            ].map(([cx, cy], idx) => (
              <g key={idx} transform={`translate(${cx}, ${cy})`}>
                <circle r="8" fill="#FFFFFF" />
                <circle r="4.5" fill="#FC2E5E" opacity="0.65" />
              </g>
            ))}

            {/* Dotted flight path heart */}
            <path
              d="M64 236 C78 196, 128 194, 152 184"
              stroke="#FFFFFF"
              strokeWidth="3"
              strokeDasharray="6 6"
              fill="none"
            />
            <path
              d="M54 242 C46 232 34 240 42 252 L54 264 L66 252 C74 240 62 232 54 242 Z"
              fill="#FC2E5E"
              stroke="#FFFFFF"
              strokeWidth="2"
            />

            {/* Bottom title plate */}
            <rect x="0" y="314" width="300" height="86" fill="#011536" />
            <rect x="0" y="314" width="300" height="5" fill="#FC2E5E" />
            <text
              x="150"
              y="343"
              textAnchor="middle"
              fill="#FBD705"
              fontSize="11"
              fontWeight="700"
              fontFamily="Nunito, sans-serif"
            >
              GIBIS DA LUÍSA
            </text>
            <text
              x="150"
              y="364"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="15.5"
              fontWeight="700"
              fontFamily="Fredoka, sans-serif"
            >
              Do Japão para o
            </text>
            <text
              x="150"
              y="384"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="15.5"
              fontWeight="700"
              fontFamily="Fredoka, sans-serif"
            >
              Nosso Abraço!
            </text>
          </svg>
        </div>
      );

    case 'encontro':
      return (
        <div
          className={`relative w-full h-full overflow-hidden bg-gradient-to-b from-[#011536] via-[#022359] to-[#005EB2] ${className}`}
        >
          <svg
            viewBox="0 0 300 400"
            className="w-full h-full"
            aria-hidden="true"
            preserveAspectRatio="xMidYMid slice"
          >
            {/* Crescent moon & starry night */}
            <circle cx="242" cy="64" r="24" fill="#FBD705" />
            <circle cx="252" cy="58" r="20" fill="#011536" />
            {[
              [42, 48, 3],
              [94, 34, 2.5],
              [162, 52, 3.5],
              [194, 96, 2.5],
              [62, 112, 2],
              [266, 134, 3],
            ].map(([cx, cy, r], i) => (
              <circle key={i} cx={cx} cy={cy} r={r} fill="#FBD705" />
            ))}

            {/* Floating glowing lanterns */}
            {[
              [78, 126, 0.9],
              [150, 92, 1.15],
              [218, 146, 0.85],
            ].map(([x, y, s], i) => (
              <g key={i} transform={`translate(${x}, ${y}) scale(${s})`}>
                <circle cx="0" cy="0" r="28" fill="#FBD705" opacity="0.22" />
                <rect
                  x="-15"
                  y="-19"
                  width="30"
                  height="38"
                  rx="11"
                  fill="#FBD705"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <rect x="-9" y="-23" width="18" height="5" rx="2" fill="#C50606" />
                <rect x="-9" y="18" width="18" height="5" rx="2" fill="#C50606" />
                <circle cx="0" cy="0" r="6" fill="#FFFFFF" opacity="0.85" />
              </g>
            ))}

            {/* Park hill & two smiling friends waving */}
            <ellipse cx="150" cy="306" rx="185" ry="74" fill="#0B3B8C" />

            {/* Friend 1 */}
            <g transform="translate(88, 212)">
              <circle cx="26" cy="24" r="19" fill="#FFD6B0" stroke="#011536" strokeWidth="2.5" />
              <path d="M8 20 C12 4, 40 4, 44 20 Z" fill="#4A2511" />
              <circle cx="20" cy="24" r="2.5" fill="#011536" />
              <circle cx="32" cy="24" r="2.5" fill="#011536" />
              <path d="M21 31 Q26 36 31 31" fill="none" stroke="#011536" strokeWidth="2.2" strokeLinecap="round" />
              <rect x="11" y="43" width="30" height="44" rx="10" fill="#FC2E5E" />
            </g>

            {/* Friend 2 */}
            <g transform="translate(158, 214)">
              <circle cx="26" cy="24" r="19" fill="#F2B88D" stroke="#011536" strokeWidth="2.5" />
              <path d="M8 22 C10 5, 42 5, 44 22 Z" fill="#1E1B24" />
              <circle cx="20" cy="24" r="2.5" fill="#011536" />
              <circle cx="32" cy="24" r="2.5" fill="#011536" />
              <path d="M21 31 Q26 36 31 31" fill="none" stroke="#011536" strokeWidth="2.2" strokeLinecap="round" />
              <rect x="11" y="43" width="30" height="44" rx="10" fill="#FBD705" />
            </g>

            {/* Bottom title plate */}
            <rect x="0" y="314" width="300" height="86" fill="#011536" />
            <rect x="0" y="314" width="300" height="5" fill="#FBD705" />
            <text
              x="150"
              y="343"
              textAnchor="middle"
              fill="#FBD705"
              fontSize="11"
              fontWeight="700"
              fontFamily="Nunito, sans-serif"
            >
              GIBIS DA LUÍSA
            </text>
            <text
              x="150"
              y="366"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="16.5"
              fontWeight="700"
              fontFamily="Fredoka, sans-serif"
            >
              Até o Próximo Encontro!
            </text>
          </svg>
        </div>
      );

    case 'professora':
    default:
      return (
        <div
          className={`relative w-full h-full overflow-hidden bg-gradient-to-b from-[#005EB2] via-[#2A8CE8] to-[#E7F1F9] ${className}`}
        >
          <svg
            viewBox="0 0 300 400"
            className="w-full h-full"
            aria-hidden="true"
            preserveAspectRatio="xMidYMid slice"
          >
            {/* Classroom chalkboard */}
            <rect
              x="24"
              y="34"
              width="252"
              height="156"
              rx="14"
              fill="#0E5A46"
              stroke="#C97A36"
              strokeWidth="8"
            />
            <text
              x="150"
              y="84"
              textAnchor="middle"
              fill="#FBD705"
              fontSize="24"
              fontWeight="700"
              fontFamily="Fredoka, sans-serif"
            >
              HELLO!
            </text>
            <text
              x="150"
              y="114"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="14"
              fontWeight="700"
              fontFamily="Nunito, sans-serif"
            >
              A • B • C • STARS
            </text>
            {/* Chalk stars */}
            <polygon
              points="70,136 74,145 84,146 76,152 78,162 70,157 62,162 64,152 56,146 66,145"
              fill="#FBD705"
            />
            <polygon
              points="230,136 234,145 244,146 236,152 238,162 230,157 222,162 224,152 216,146 226,145"
              fill="#FC2E5E"
            />
            <text
              x="150"
              y="156"
              textAnchor="middle"
              fill="#B9F3E4"
              fontSize="13"
              fontWeight="700"
              fontFamily="Nunito, sans-serif"
            >
              Shino School
            </text>

            {/* Teacher Ana smiling with glasses & book */}
            <g transform="translate(106, 178)">
              {/* Hair */}
              <circle cx="44" cy="36" r="32" fill="#6E351B" />
              <ellipse cx="44" cy="54" rx="34" ry="20" fill="#6E351B" />
              {/* Shoulders / sweater */}
              <path
                d="M10 82 C10 66, 78 66, 78 82 L84 132 H4 Z"
                fill="#FC2E5E"
                stroke="#022359"
                strokeWidth="3"
              />
              {/* Face */}
              <circle
                cx="44"
                cy="42"
                r="24"
                fill="#FFD6B0"
                stroke="#022359"
                strokeWidth="2.5"
              />
              {/* Cute glasses */}
              <circle
                cx="35"
                cy="41"
                r="7.5"
                fill="#FFFFFF"
                fillOpacity="0.45"
                stroke="#022359"
                strokeWidth="2.5"
              />
              <circle
                cx="53"
                cy="41"
                r="7.5"
                fill="#FFFFFF"
                fillOpacity="0.45"
                stroke="#022359"
                strokeWidth="2.5"
              />
              <line x1="42.5" y1="41" x2="45.5" y2="41" stroke="#022359" strokeWidth="2.5" />
              <circle cx="35" cy="41" r="2.2" fill="#022359" />
              <circle cx="53" cy="41" r="2.2" fill="#022359" />
              <path
                d="M36 53 Q44 60 52 53"
                fill="none"
                stroke="#022359"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              {/* Yellow textbook */}
              <rect
                x="56"
                y="84"
                width="36"
                height="44"
                rx="6"
                fill="#FBD705"
                stroke="#022359"
                strokeWidth="3"
              />
              <text
                x="74"
                y="110"
                textAnchor="middle"
                fill="#022359"
                fontSize="11"
                fontWeight="800"
                fontFamily="Fredoka, sans-serif"
              >
                ABC
              </text>
            </g>

            {/* Bottom title plate */}
            <rect x="0" y="314" width="300" height="86" fill="#022359" />
            <rect x="0" y="314" width="300" height="5" fill="#FBD705" />
            <text
              x="150"
              y="341"
              textAnchor="middle"
              fill="#FBD705"
              fontSize="11"
              fontWeight="700"
              fontFamily="Nunito, sans-serif"
            >
              INGLÊS • SHINO SCHOOL
            </text>
            <text
              x="150"
              y="362"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="15"
              fontWeight="700"
              fontFamily="Fredoka, sans-serif"
            >
              A Professora Mais
            </text>
            <text
              x="150"
              y="382"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="15"
              fontWeight="700"
              fontFamily="Fredoka, sans-serif"
            >
              Legal do Mundo!
            </text>
          </svg>
        </div>
      );
  }
};
