import {useState} from 'react';
import {BookOpen} from 'lucide-react';

interface EditorialImageProps {
  src?: string;
  alt: string;
  className?: string;
}

export function EditorialImage({src, alt, className = ''}: EditorialImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-stone-200 via-stone-100 to-stone-200 text-stone-500 ${className}`}
        aria-label={alt}
      >
        <BookOpen className="w-8 h-8 opacity-40 mb-2" />
        <span className="text-xs px-4 text-center line-clamp-2 opacity-70">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
