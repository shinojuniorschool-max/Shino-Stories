import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';
import type { Story } from '../types/story';
import { isSafeMediaUrl } from '../utils/accessRules';

interface StoryCoverArtProps {
  story: Story;
  className?: string;
}

export const StoryCoverArt: React.FC<StoryCoverArtProps> = ({
  story,
  className = '',
}) => {
  const [imageError, setImageError] = useState(false);
  const validCoverUrl = isSafeMediaUrl(story.coverUrl) && !imageError;

  if (validCoverUrl) {
    return (
      <div
        className={`relative w-full h-full overflow-hidden bg-[#011536] ${className}`}
      >
        <img
          src={story.coverUrl}
          alt={`Capa do gibi ${story.title}`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImageError(true)}
          className="w-full h-full object-cover object-top"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
      </div>
    );
  }

  return (
    <div
      className={`relative w-full h-full overflow-hidden bg-gradient-to-br from-[#005EB2] via-[#022359] to-[#011536] flex flex-col items-center justify-between p-4 text-center ${className}`}
    >
      <div className="w-full flex justify-end">
        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#FBD705]/90">
          Shino Stories
        </span>
      </div>

      <div className="w-14 h-14 rounded-2xl bg-[#FBD705]/20 border border-[#FBD705]/60 text-[#FBD705] flex items-center justify-center shadow-inner">
        <BookOpen className="w-7 h-7" />
      </div>

      <div className="w-full">
        <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#FBD705] truncate">
          {story.category}
        </p>
        <p className="mt-0.5 font-display font-bold text-sm text-white leading-tight line-clamp-2">
          {story.title}
        </p>
      </div>
    </div>
  );
};
