import { useEffect, useRef, useCallback } from "react";

const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_STALL_TIMEOUT = 8000;

interface UseVideoRetryOptions {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  src: string;
  enabled: boolean;
  maxRetries?: number;
  stallTimeoutMs?: number;
  onSuccess: () => void;
  onGiveUp: () => void;
}

// Hook to retry video loads on error or stall
export function useVideoRetry({
  videoRef,
  src,
  enabled,
  maxRetries = DEFAULT_MAX_RETRIES,
  stallTimeoutMs = DEFAULT_STALL_TIMEOUT,
  onSuccess,
  onGiveUp,
}: UseVideoRetryOptions) {
  const retryCount = useRef(0);
  const settled = useRef(false); // true once success or give-up called
  const stallTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (stallTimer.current) { clearTimeout(stallTimer.current); stallTimer.current = null; }
    if (retryTimer.current) { clearTimeout(retryTimer.current); retryTimer.current = null; }
  }, []);

  const doRetry = useCallback(() => {
    const video = videoRef.current;
    if (!video || settled.current) return;

    retryCount.current++;
    // Clear src and re-set after backoff to force a fresh request
    video.removeAttribute("src");
    video.load();

    const delay = 1000 * Math.pow(2, retryCount.current - 1); // 1s, 2s, 4s
    retryTimer.current = setTimeout(() => {
      const v = videoRef.current;
      if (!v || settled.current) return;
      v.src = src;
      v.load();
      // Reset stall timer for this new attempt
      if (stallTimer.current) clearTimeout(stallTimer.current);
      stallTimer.current = setTimeout(() => {
        const el = videoRef.current;
        if (!el || settled.current) return;
        if (el.readyState < 2) handleError();
      }, stallTimeoutMs);
    }, delay);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoRef, src, stallTimeoutMs]);

  const handleLoadedData = useCallback(() => {
    if (settled.current) return;
    settled.current = true;
    clearTimers();
    onSuccess();
  }, [clearTimers, onSuccess]);

  const handleError = useCallback(() => {
    if (settled.current) return;
    clearTimers();
    if (retryCount.current < maxRetries) {
      doRetry();
    } else {
      settled.current = true;
      onGiveUp();
    }
  }, [clearTimers, maxRetries, doRetry, onGiveUp]);

  // Start stall detection when enabled
  useEffect(() => {
    if (!enabled) return;
    settled.current = false;
    retryCount.current = 0;

    stallTimer.current = setTimeout(() => {
      const video = videoRef.current;
      if (!video || settled.current) return;
      if (video.readyState < 2) handleError();
    }, stallTimeoutMs);

    return () => {
      clearTimers();
      // Free queue slot on unmount if not yet settled
      if (!settled.current) {
        settled.current = true;
        onGiveUp();
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  return { handleLoadedData, handleError };
}

// ── Quiet ──────────────────────────────────────────────
// Decoding several films at once takes most of a frame's time, so while the page is animating (a page
// transition, the Work filters) the films hold still and the motion gets the whole frame.
let quietUntil = 0;
let quietTimer: ReturnType<typeof setTimeout> | undefined;
const held = new Set<HTMLVideoElement>();

/** Pause the films that play by themselves for the next `ms`. They carry on afterwards if they are still in view. */
export function quietFilms(ms: number) {
  if (typeof document === "undefined") return;
  document.querySelectorAll<HTMLVideoElement>("video:not([controls])").forEach((v) => {
    if (!v.paused) { v.pause(); held.add(v); }
  });
  quietUntil = Math.max(quietUntil, performance.now() + ms);
  clearTimeout(quietTimer);
  quietTimer = setTimeout(() => {
    held.forEach((v) => {
      const r = v.getBoundingClientRect();
      if (v.isConnected && r.bottom > 0 && r.top < window.innerHeight) v.play().catch(() => {});
    });
    held.clear();
  }, quietUntil - performance.now());
}

/** How long the films still have to hold still, in ms (0 when they are free to play). */
const quietLeft = () => Math.max(0, quietUntil - performance.now());

// Hook to play/pause video based on visibility
export function useVideoVisibility(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  isActive: boolean
): void {
  useEffect(() => {
    if (!isActive) return;
    const video = videoRef.current;
    if (!video) return;

    let isVisible = false;

    let later: ReturnType<typeof setTimeout> | undefined;
    const tryPlay = () => {
      // not while the page is animating: wait for it to finish
      const wait = quietLeft();
      if (wait > 0) {
        // A film that has not drawn anything yet would leave its square empty meanwhile:
        // let it start, and stop it on its first frame
        if (video.readyState < 2 || video.currentTime === 0) {
          video.play().then(() => { if (quietLeft() > 0) video.pause(); }).catch(() => {});
        }
        clearTimeout(later);
        later = setTimeout(() => { if (isVisible) tryPlay(); }, wait + 30);
        return;
      }
      video.play().catch(() => {
        // Video not ready yet — retry once it can play
        video.addEventListener("canplay", () => {
          if (isVisible) video.play().catch(() => {});
        }, { once: true });
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        isVisible = entry.isIntersecting;
        if (isVisible) {
          tryPlay();
        } else {
          video.pause();
        }
      },
      { threshold: 0.25 }
    );

    observer.observe(video);
    return () => { observer.disconnect(); clearTimeout(later); };
  }, [videoRef, isActive]);
}
