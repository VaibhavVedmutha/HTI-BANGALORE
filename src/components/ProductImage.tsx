import { useState } from 'react';
import { Package } from 'lucide-react';

interface ProductImageProps {
  src?: string;
  alt: string;
  title?: string;
  sku?: string;
  className?: string;
  imgClassName?: string;
}

function resolveSafeImageSrc(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/')) {
    return `./${trimmed.slice(1)}`;
  }
  if (
    trimmed.startsWith('./src/assets/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(trimmed)
  ) {
    return trimmed;
  }
  return '';
}

export function ProductImage({
  src,
  alt,
  title,
  sku,
  className = '',
  imgClassName = 'w-full h-full object-cover',
}: ProductImageProps) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = resolveSafeImageSrc(src);

  if (!resolvedSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-500 p-6 text-center select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <Package className="w-8 h-8 text-slate-400 mb-2" strokeWidth={1.5} />
        {title && (
          <span className="text-xs font-medium text-slate-700 line-clamp-2 max-w-[200px]">
            {title}
          </span>
        )}
        {sku && (
          <span className="text-[11px] font-mono text-slate-400 mt-1">{sku}</span>
        )}
      </div>
    );
  }

  return (
    <div className={`overflow-hidden bg-slate-100 ${className}`}>
      <img
        src={resolvedSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={imgClassName}
      />
    </div>
  );
}
