/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { User } from 'lucide-react';
import { createOptimizedThumbnail, getCachedThumbnailSync } from '../utils/imageOptimizer';
import { useLanguage } from '../utils/i18n';

interface LazyAvatarProps {
  src?: string;
  alt?: string;
  className?: string;
  size?: number; // target dimension in pixels (default: 96)
  initials?: string;
  fallbackIcon?: React.ReactNode;
  bgGradient?: string;
  containerClassName?: string;
}

// Shared singleton IntersectionObserver so dozens of avatar cards do not allocate separate observers on mobile
const observerCallbacks = new WeakMap<Element, () => void>();
let sharedAvatarObserver: IntersectionObserver | null = null;

function getSharedAvatarObserver(): IntersectionObserver | null {
  if (typeof IntersectionObserver === 'undefined') return null;
  if (!sharedAvatarObserver) {
    sharedAvatarObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const cb = observerCallbacks.get(entry.target);
            if (cb) {
              observerCallbacks.delete(entry.target);
              sharedAvatarObserver?.unobserve(entry.target);
              cb();
            }
          }
        });
      },
      { rootMargin: '120px' }
    );
  }
  return sharedAvatarObserver;
}

export default function LazyAvatar({
  src,
  alt,
  className = 'w-full h-full object-cover',
  size = 88,
  initials,
  fallbackIcon,
  bgGradient,
  containerClassName = '',
}: LazyAvatarProps) {
  const { tr } = useLanguage();
  const effectiveAlt = alt || tr('تصویر عضو', 'صورة العضو', 'Member photo');
  const [optimizedSrc, setOptimizedSrc] = useState<string | null>(() => {
    if (!src) return null;
    return getCachedThumbnailSync(src, size) || (src.length < 9500 ? src : null);
  });
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [hasError, setHasError] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Generate thumbnail and observe visibility via shared observer
  useEffect(() => {
    if (!src) {
      setOptimizedSrc(null);
      setIsLoaded(false);
      setHasError(false);
      return;
    }

    let isMounted = true;
    setHasError(false);

    // Check sync cache / compact WebP-JPEG fast-path first
    const cached = getCachedThumbnailSync(src, size);
    if (cached) {
      setOptimizedSrc(cached);
      return;
    }

    const generateThumbnail = () => {
      createOptimizedThumbnail(src, size)
        .then((thumb) => {
          if (isMounted) {
            setOptimizedSrc(thumb);
          }
        })
        .catch(() => {
          if (isMounted) {
            setOptimizedSrc(src);
          }
        });
    };

    const el = containerRef.current;
    const observer = getSharedAvatarObserver();
    if (observer && el) {
      observerCallbacks.set(el, generateThumbnail);
      observer.observe(el);
      return () => {
        isMounted = false;
        observerCallbacks.delete(el);
        observer.unobserve(el);
      };
    } else {
      generateThumbnail();
    }

    return () => {
      isMounted = false;
    };
  }, [src, size]);

  const showImage = Boolean(optimizedSrc && !hasError);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden flex items-center justify-center select-none ${containerClassName}`}
      style={bgGradient ? { background: bgGradient } : undefined}
    >
      {/* Fallback Initials or Icon */}
      {(!showImage || !isLoaded) && (
        <div className="absolute inset-0 flex items-center justify-center text-xs font-black text-natural-dark dark:text-slate-200">
          {initials ? (
            <span className="font-mono tracking-tighter text-[11px]">{initials}</span>
          ) : fallbackIcon ? (
            fallbackIcon
          ) : (
            <User className="w-1/2 h-1/2 opacity-70" />
          )}
        </div>
      )}

      {/* Image with Lazy & Async attributes */}
      {showImage && (
        <img
          src={optimizedSrc!}
          alt={effectiveAlt}
          loading="lazy"
          decoding="async"
          onLoad={() => setIsLoaded(true)}
          onError={() => setHasError(true)}
          className={`${className} transition-opacity duration-200 ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}
