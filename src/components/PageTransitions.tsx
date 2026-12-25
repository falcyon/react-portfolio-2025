"use client";

import { useEffect, useLayoutEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

/*
 * Page changes as one surface changing, with the browser's View Transitions.
 *   page   Home, Work and About: the content slides a little towards the page's side of the nav
 *   open   a card to its project: the view zooms into the card and the project is what is inside it
 *   close  a project back to where it was opened: the view pulls back out to the card
 * A browser without View Transitions, or a visitor who asked for reduced motion, changes pages at once.
 */

type Kind = "page" | "open" | "close";

/** Read by components that behave differently once the site is running in the browser. */
export const transitionState = {
  /** true once the first page has hydrated: every later page arrives by client navigation */
  hydrated: false,
  /** the project a "close" is returning to: the grid then shows its cards at once, with no entrance of its own */
  returnSlug: null as string | null,
};

// The pages a transition may lead to. Files in public/ (interactives, media) are left to the browser.
const ROUTE = /^\/(projects(\/[^/]+)?|about|art|case-studies)?$/;
const NAV_ORDER = ["/", "/projects", "/about"];

/** Called when the new page is in the document. */
let arrive: (() => void) | null = null;

/** The point the page zooms into or out of: the middle of a card's picture, or of the screen. */
function setOrigin(card: Element | null) {
  const thumb = card?.querySelector("[data-vt-thumb]") ?? card;
  const r = thumb?.getBoundingClientRect();
  const x = r && r.width ? r.left + r.width / 2 : window.innerWidth / 2;
  const y = r && r.height ? r.top + r.height / 2 : window.innerHeight / 2;
  const root = document.documentElement;
  root.style.setProperty("--vt-x", `${Math.round(x)}px`);
  root.style.setProperty("--vt-y", `${Math.round(y)}px`);
}

function cardOf(slug: string) {
  return document.querySelector(`[data-vt-card][data-slug="${CSS.escape(slug)}"]`);
}

type TransitionDocument = Document & {
  startViewTransition?: (update: () => Promise<void>) => { ready: Promise<void>; finished: Promise<void> };
};

/**
 * Change the page inside a view transition.
 * `before` runs on the old page, `ready` once the new page has been drawn and is about to be shown.
 */
export function runTransition(
  go: () => void,
  kind: Kind,
  { before, ready, dir }: { before?: () => void; ready?: () => void; dir?: "fwd" | "back" } = {},
) {
  const doc = document as TransitionDocument;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!doc.startViewTransition || reduced || arrive) {
    go();
    return;
  }

  const root = document.documentElement;
  before?.();
  root.dataset.vt = kind;
  if (dir) root.dataset.vtDir = dir;

  const transition = doc.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(() => arrive?.(), 2000); // a page that never arrives must not freeze the screen
        arrive = () => {
          arrive = null;
          clearTimeout(timer);
          resolve();
        };
        go();
      }),
  );

  transition.ready.then(() => ready?.()).catch(() => {});
  transition.finished
    .catch(() => {})
    .finally(() => {
      delete root.dataset.vt;
      delete root.dataset.vtDir;
      transitionState.returnSlug = null;
    });
}

/** Leave a project page for the place it was opened from: the view pulls back out to the project's card. */
export function closeProject(slug: string, go: () => void) {
  runTransition(go, "close", {
    before: () => {
      transitionState.returnSlug = slug;
    },
    // By now the browser has put the scroll position back, so the card is where it will be seen
    ready: () => setOrigin(cardOf(slug)),
  });
}

export default function PageTransitions() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    transitionState.hydrated = true;
  }, []);

  // This component sits after the page in the layout, so its layout effect runs once the new page
  // (and the scroll position Next gives it) is in place.
  useLayoutEffect(() => {
    arrive?.();
  }, [pathname]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      const from = window.location.pathname;
      if (url.origin !== window.location.origin || url.pathname === from || !ROUTE.test(url.pathname)) return;

      // Next's Link sees the click as handled and leaves the navigation to us. Its own onClick still runs.
      e.preventDefault();
      const go = () => router.push(url.pathname + url.search + url.hash);

      const opening = url.pathname.match(/^\/projects\/([^/]+)$/);
      const leaving = from.match(/^\/projects\/([^/]+)$/);
      if (opening) {
        const card = a.closest("[data-vt-card]");
        runTransition(go, "open", { before: () => setOrigin(card) });
      } else if (leaving && url.pathname === "/projects") {
        closeProject(decodeURIComponent(leaving[1]), go);
      } else {
        const a0 = NAV_ORDER.indexOf(from);
        const a1 = NAV_ORDER.indexOf(url.pathname);
        runTransition(go, "page", { dir: a0 !== -1 && a1 !== -1 && a1 < a0 ? "back" : "fwd" });
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [router]);

  return null;
}
