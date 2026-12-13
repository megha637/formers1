import { useState } from 'react';
import { Sprout } from 'lucide-react';

interface CropImageProps {
  src: string | null | undefined;
  alt: string;
  cropName: string;
  className?: string;
}

export function CropImage({ src, alt, cropName, className = '' }: CropImageProps) {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#EFEDE6] via-[#E5E3D8] to-[#D6DEC9] text-[#1A4D2E] p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Sprout className="h-8 w-8 mb-2 opacity-75" aria-hidden="true" />
        <span className="text-xs font-medium text-[#3A4A3D] line-clamp-1 max-w-[90%]">
          {cropName}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`object-cover ${className}`}
    />
  );
}
