import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 select-none">
      {/* Stylized Speech Bubble with Red/White Play Icon */}
      <div className="relative flex items-center justify-center shrink-0">
        <svg
          viewBox="0 0 48 48"
          fill="none"
          aria-hidden="true"
          className={`drop-shadow-sm ${
            compact ? 'w-8 h-8' : 'w-8 h-8 sm:w-10 sm:h-10'
          }`}
        >
          <defs>
            <linearGradient id="shinoBubbleGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FC2E5E" />
              <stop offset="100%" stopColor="#C50606" />
            </linearGradient>
          </defs>
          <path
            d="M8 12.5C8 8.35786 11.3579 5 15.5 5H33.5C37.6421 5 41 8.35786 41 12.5V28.5C41 32.6421 37.6421 36 33.5 36H20.5L11.5 42.5C10.5 43.2 9.1 42.4 9.3 41.2L10.3 35.6C8.85 34.1 8 31.5 8 28.5V12.5Z"
            fill="url(#shinoBubbleGrad)"
            stroke="#FFFFFF"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M21 15.2L31.2 20.8C31.9 21.2 31.9 22.2 31.2 22.6L21 28.2C20.3 28.6 19.5 28.1 19.5 27.3V16.1C19.5 15.3 20.3 14.8 21 15.2Z"
            fill="#FFFFFF"
          />
          <circle cx="40.5" cy="7.5" r="3.5" fill="#FBD705" />
        </svg>
      </div>

      <div className="flex flex-col leading-none min-w-0">
        <div className="flex items-baseline gap-1 font-display font-bold tracking-tight whitespace-nowrap">
          <span
            className={`${
              compact ? 'text-base sm:text-lg' : 'text-base sm:text-xl'
            } text-[#005EB2] dark:text-[#4EA8FF]`}
          >
            SHINO
          </span>
          <span
            className={`${
              compact ? 'text-base sm:text-lg' : 'text-base sm:text-xl'
            } px-1 sm:px-1.5 py-0.5 rounded-md bg-[#C50606] text-white shadow-xs`}
          >
            STORIES
          </span>
        </div>
        {!compact && (
          <span className="mt-0.5 text-[10px] sm:text-[11px] font-semibold tracking-tight text-[#022359]/75 dark:text-[#E7F1F9]/75 truncate">
            Shino School • Improve your life!
          </span>
        )}
      </div>
    </div>
  );
};
