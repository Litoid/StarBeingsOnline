// made by alienGraphs | client/src/input/InputMode.ts

// ===== DESKTOP VS MOBILE INPUT MODE DETECTION =====
let cachedIsMobile = false;

export function detectMobileMode(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const touchSmall = typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0 && window.innerWidth <= 900;
  return coarse || touchSmall || window.innerWidth <= 720 || (window.innerHeight <= 500 && window.innerWidth <= 1024);
}

export function isMobileMode(): boolean {
  return cachedIsMobile;
}

export function syncInputModeClass(): boolean {
  cachedIsMobile = detectMobileMode();
  if (typeof document !== 'undefined' && document.body) {
    document.body.classList.toggle('mode-mobile', cachedIsMobile);
    document.body.classList.toggle('mode-desktop', !cachedIsMobile);
  }
  return cachedIsMobile;
}

export function initInputModeTracking(onChange?: (mobile: boolean) => void): () => void {
  syncInputModeClass();
  if (typeof window === 'undefined') return () => {};
  let prev = cachedIsMobile;
  const handler = (): void => {
    const next = syncInputModeClass();
    if (next !== prev) {
      prev = next;
      onChange?.(next);
    }
  };
  window.addEventListener('resize', handler);
  const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null;
  mq?.addEventListener?.('change', handler);
  return () => {
    window.removeEventListener('resize', handler);
    mq?.removeEventListener?.('change', handler);
  };
}
