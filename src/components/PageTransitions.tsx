"use client";

import { useEffect, useLayoutEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { quietFilms } from "./hooks";
import { isWorkPath, doorName } from "@/data/groups";

/*
 * Page changes as one surface changing, with the browser's View Transitions.
 *   page   Home, Work and About: the content slides a little towards the page's side of the nav
 *   open   a card to its project: the view zooms into the card and the project is what is inside it
 *   close  a project back to where it was opened: the view pulls back out to the card
 *   stage  a project opened from the Work stage: its square grows into the page, and its name, description,
 *          year and tags travel to their places in the page's header (see WorkStage)
 * A browser without View Transitions, or a visitor who asked for reduced motion, changes pages at once.
 */

type Kind = "page" | "open" | "close" | "stage" | "unstage";

/** Read by components that behave differently once the site is running in the browser. */
export const transitionState = {
  /** true once the first page has hydrated: every later page arrives by client navigation */
  hydrated: false,
  /** the project a "close" is returning to: the grid then shows its cards at once, with no entrance of its own */
  returnSlug: null as string | null,
  /** leaving Work for Home: where the middle of each group's button was in the window. Home lets its blocks go from there. */
  doors: null as Record<string, { x: number; y: number }> | null,
};

// The pages a transition may lead to. Files in public/ (interactives, media) are left to the browser.
const ROUTE = /^\/(work(\/[^/]+)?|projects(\/[^/]+)?|cv|about|art|case-studies)?$/;
const NAV_ORDER = ["/", "/work", "/cv"];
// Work and the pages of its groups are one place in the menu
const section = (pathname: string) => (isWorkPath(pathname) ? "/work" : pathname);

/** Called when the new page is in the document. */
let arrive: (() => void) | null = null;

/** Parts that travel from one page to the next carry a view-transition-name for the length of the transition. */
export function nameEl(el: Element | null | undefined, name: string) {
  if (!(el instanceof HTMLElement)) return;
  el.style.setProperty("view-transition-name", name);
  el.dataset.vtNamed = "";
}

/** A part that travels slowly to its place on the next page (globals.css times everything of this class). */
function travels(el: Element | null | undefined, name: string) {
  nameEl(el, name);
  if (el instanceof HTMLElement) el.style.setProperty("view-transition-class", "vt-travel");
}

/** Calls back once a square's picture, on its way up, has risen half the square's height (or after 400 ms). */
export function whenHalfUp(square: Element | null, curtain: Element | null, then: () => void) {
  const t0 = performance.now();
  const poll = () => {
    const s = square?.getBoundingClientRect(), c = curtain?.getBoundingClientRect();
    if (!s || !c || s.top - c.top >= s.height / 2 || performance.now() - t0 > 400) then();
    else requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);
}

function clearNames() {
  document.querySelectorAll<HTMLElement>("[data-vt-named]").forEach((el) => {
    el.style.removeProperty("view-transition-name");
    el.style.removeProperty("view-transition-class");
    delete el.dataset.vtNamed;
  });
}

/** A tag's name as a view-transition-name: the same on the stage and on the project page. */
export const tagTransitionName = (tag: string) => `vt-tag-${tag.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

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

// A project may stand in several rows of the CV: the row it was opened from is the one it closes back to
function cardOf(slug: string) {
  const sel = `[data-vt-card][data-slug="${CSS.escape(slug)}"]`;
  const row = sessionStorage.getItem("vt-return-row");
  return (row && document.querySelector(`${sel}[data-row="${CSS.escape(row)}"]`)) || document.querySelector(sel);
}

/**
 * What is on more than one page travels between them. The three words (data-door): a word on Home, the group's
 * button on Work, the word again on the CV. And the years (data-year): the year of a card in view on Work goes
 * to that year's place on the CV's line, and back. Called on the old page and again on the new one.
 */
function nameShared() {
  document.querySelectorAll<HTMLElement>("[data-door]").forEach((el) => {
    // a block on Home that has not come down yet is not there to travel
    if (getComputedStyle(el).visibility !== "hidden") travels(el, doorName(el.dataset.door ?? ""));
  });
  const seen = new Set<string>();
  document.querySelectorAll<HTMLElement>("[data-year]").forEach((el) => {
    const year = el.dataset.year ?? "";
    const r = el.getBoundingClientRect();
    if (seen.has(year) || !r.width || r.bottom < 0 || r.top > window.innerHeight) return;
    seen.add(year);
    travels(el, `vt-y-${year}`);
  });
}

type TransitionDocument = Document & {
  startViewTransition?: (update: () => Promise<void>) => { ready: Promise<void>; finished: Promise<void> };
};

/**
 * Change the page inside a view transition.
 * `before` runs on the old page, `arrived` as soon as the new page is in the document (before it is drawn),
 * `ready` once the new page has been drawn and is about to be shown.
 */
export function runTransition(
  go: () => void,
  kind: Kind,
  { before, arrived, ready, dir }: { before?: () => void; arrived?: () => void; ready?: () => void; dir?: "fwd" | "back" } = {},
) {
  const doc = document as TransitionDocument;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!doc.startViewTransition || reduced || arrive) {
    go();
    return;
  }

  const root = document.documentElement;
  clearNames();
  before?.();
  quietFilms(kind === "stage" || kind === "unstage" ? 1300 : 850);
  root.dataset.vt = kind;
  if (dir) root.dataset.vtDir = dir;

  const transition = doc.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(() => arrive?.(), 2000); // a page that never arrives must not freeze the screen
        arrive = () => {
          arrive = null;
          clearTimeout(timer);
          clearNames();
          arrived?.();
          resolve();
        };
        go();
      }),
  );

  transition.ready.then(() => ready?.()).catch(() => {});
  transition.finished
    .catch(() => {})
    .finally(() => {
      clearNames();
      delete root.dataset.vt;
      delete root.dataset.vtDir;
      transitionState.returnSlug = null;
    });
}

/**
 * Open a project from the Work stage. `parts` are the stage's own elements, already in place in the square:
 * each takes the name its counterpart on the project page gets, so the browser carries one to the other.
 */
export function openFromStage(go: () => void, parts: { frame: Element | null; curtain?: Element | null; title: Element | null; desc: Element | null; year: Element | null; tags: [string, Element][] }) {
  const root = document.documentElement;
  runTransition(go, "stage", {
    before: () => {
      const r = parts.frame?.getBoundingClientRect();
      if (r && r.width) root.style.setProperty("--vt-scale", String(1.2 * Math.max(window.innerWidth / r.width, window.innerHeight / r.height)));
      // the picture is still on its way up: it finishes rising by itself, cut off at the square's top edge
      const c = parts.curtain?.getBoundingClientRect();
      if (r && c && c.height) {
        root.style.setProperty("--vt-cut", String(Math.max(0, Math.min(1, (r.top - c.top) / c.height))));
        nameEl(parts.curtain, "vt-curtain");
      }
      nameEl(parts.frame, "vt-frame");
      travels(parts.title, "vt-title");
      travels(parts.desc, "vt-desc");
      travels(parts.year, "vt-year");
      parts.tags.forEach(([tag, el]) => travels(el, tagTransitionName(tag)));
    },
    arrived: () => {
      travels(document.querySelector("[data-vt-title]"), "vt-title");
      travels(document.querySelector("[data-vt-desc]"), "vt-desc");
      travels(document.querySelector("[data-vt-year]"), "vt-year");
      document.querySelectorAll<HTMLElement>("[data-vt-tag]").forEach((el) => travels(el, tagTransitionName(el.dataset.vtTag ?? "")));
      // the rest of the page arrives piece by piece (ProjectPage.module.css reads this)
      root.dataset.arrive = "stage";
      setTimeout(() => { delete root.dataset.arrive; }, 5000);
    },
  });
}

/** Leave a project page for the place it was opened from: the view pulls back out to the project's card. */
export function closeProject(slug: string, go: () => void) {
  // Everything but the header's text goes first (ProjectPage.module.css), then the way in, backwards: the header's text travels back to the top of the project's square on Work while the
  // outline closes in from the edges of the window. The card arrives open (ProjectsGrid reads returnSlug) and
  // lets its picture down afterwards.
  const page = document.querySelector<HTMLElement>("[data-reveal-root]");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (page && !still) page.dataset.leaving = "";
  quietFilms(1700);
  setTimeout(() => runTransition(go, "unstage", {
    before: () => {
      transitionState.returnSlug = slug;
      travels(document.querySelector("[data-vt-title]"), "vt-title");
      travels(document.querySelector("[data-vt-desc]"), "vt-desc");
      travels(document.querySelector("[data-vt-year]"), "vt-year");
      document.querySelectorAll<HTMLElement>("[data-vt-tag]").forEach((el) => travels(el, tagTransitionName(el.dataset.vtTag ?? "")));
    },
    arrived: () => {
      const card = cardOf(slug);
      if (!card || !card.hasAttribute("data-lift")) return;
      nameEl(card.querySelector("[data-vt-thumb]"), "vt-frame");
      travels(card.querySelector("[data-vt-title]"), "vt-title");
      travels(card.querySelector("[data-vt-desc]"), "vt-desc");
      travels(card.querySelector("[data-vt-year]"), "vt-year");
      card.querySelectorAll<HTMLElement>("[data-vt-tag]").forEach((el) => travels(el, tagTransitionName(el.dataset.vtTag ?? "")));
    },
  }), page && !still ? 240 : 0);
}

/**
 * From Work back to Home the three group buttons become Home's three blocks, where they are: Home is told where each
 * button was, puts its blocks there and lets them go at once (HomeHang). The buttons themselves are gone from the
 * first moment of the change (vt-gone), and each block is shown by itself, where it really is at every moment
 * (vt-live), while the pages slide under it.
 */
function leaveForHome() {
  const doors: Record<string, { x: number; y: number }> = {};
  document.querySelectorAll<HTMLElement>("[data-door]").forEach((el, i) => {
    const r = el.getBoundingClientRect();
    if (!r.width || r.bottom < 0 || r.top > window.innerHeight) return;
    doors[el.dataset.door ?? ""] = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    nameEl(el, `vt-gone-${i}`);
    el.style.setProperty("view-transition-class", "vt-gone");
  });
  transitionState.doors = Object.keys(doors).length ? doors : null;
}

function arriveHome() {
  document.querySelectorAll<HTMLElement>("[data-door]").forEach((el, i) => {
    if (getComputedStyle(el).visibility === "hidden") return;
    nameEl(el, `vt-live-${i}`);
    el.style.setProperty("view-transition-class", "vt-live");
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
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download") || a.hasAttribute("data-vt-own")) return;
      const url = new URL(a.href, window.location.href);
      const from = window.location.pathname;
      if (url.origin !== window.location.origin || url.pathname === from || !ROUTE.test(url.pathname)) return;
      // Between Work and the page of a group the grid stays and rearranges its cards itself
      if (isWorkPath(from) && isWorkPath(url.pathname)) return;

      // Next's Link sees the click as handled and leaves the navigation to us. Its own onClick still runs.
      e.preventDefault();
      const go = () => router.push(url.pathname + url.search + url.hash);

      const opening = url.pathname.match(/^\/projects\/([^/]+)$/);
      const leaving = from.match(/^\/projects\/([^/]+)$/);
      if (opening) {
        const card = a.closest("[data-vt-card]");
        runTransition(go, "open", { before: () => setOrigin(card) });
      } else if (leaving && isWorkPath(url.pathname)) {
        closeProject(decodeURIComponent(leaving[1]), go);
      } else {
        const a0 = NAV_ORDER.indexOf(section(from));
        const a1 = NAV_ORDER.indexOf(section(url.pathname));
        const toHome = url.pathname === "/" && isWorkPath(from);
        runTransition(go, "page", {
          dir: a0 !== -1 && a1 !== -1 && a1 < a0 ? "back" : "fwd",
          before: toHome ? leaveForHome : nameShared,
          arrived: toHome ? arriveHome : nameShared,
        });
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [router]);

  return null;
}
