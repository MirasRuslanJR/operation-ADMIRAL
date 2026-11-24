import Lenis from 'lenis';

// Плавный скролл (Lenis) + блокировка прокрутки страницы, пока открыты окна.

let lenis: Lenis | null = null;
let locks = 0;
let raf = 0;

export function initSmoothScroll(enabled: boolean) {
  destroySmoothScroll();
  if (!enabled || typeof window === 'undefined') return;
  lenis = new Lenis({
    duration: 1.15,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true,
    allowNestedScroll: true,
  });
  const loop = (time: number) => {
    lenis?.raf(time);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  if (locks > 0) lenis.stop();
}

export function destroySmoothScroll() {
  cancelAnimationFrame(raf);
  lenis?.destroy();
  lenis = null;
}

export function scrollToTop(immediate = true) {
  if (lenis) lenis.scrollTo(0, { immediate, force: true });
  else window.scrollTo({ top: 0, behavior: immediate ? ('instant' as ScrollBehavior) : 'smooth' });
}

export function scrollToElement(el: HTMLElement, offset = -120) {
  if (lenis) lenis.scrollTo(el, { offset, duration: 1.2 });
  else el.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

export function lockScroll() {
  locks++;
  if (locks === 1) {
    lenis?.stop();
    document.documentElement.style.overflow = 'hidden';
  }
}

export function unlockScroll() {
  locks = Math.max(0, locks - 1);
  if (locks === 0) {
    lenis?.start();
    document.documentElement.style.overflow = '';
  }
}
