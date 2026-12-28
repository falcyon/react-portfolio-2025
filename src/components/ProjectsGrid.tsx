"use client";

import { Suspense, useEffect, useState, useMemo, useCallback, useRef, useLayoutEffect } from "react";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import type { Project } from "@/data/projects";
import { thumbSrc } from "./thumbSrc";
import { useVideoVisibility, useVideoRetry, quietFilms } from "./hooks";
import { loadedMedia, requestLoad, cancelLoad, signalLoaded } from "./mediaLoadStore";
import styles from "./ProjectsGrid.module.css";
import cardStyles from "./Card.module.css";
import CardName from "./CardName";
import { GROUPS, HIDDEN_TAGS, TAG_ORDER, shownTags, TAG_ALIASES, workPath, groupFromPath, isWorkPath } from "@/data/groups";
import { transitionState, openFromStage } from "./PageTransitions";

const FLIP_DURATION = 450; // ms — matches --duration-slow
const EXIT_DURATION = 620; // a card leaving after a filter change: it shrinks and fades first
const TRAVEL_MS = 780;    // the text travelling between a card and its project page, as globals.css times it
const LIFT_MS = 340;       // the picture lifting, as Card.module.css times it
const LIFT_PAD = 14;       // the room kept around a card's text when it sits inside the square
const TAG_FADE = 200;     // a filter tag fading out or in
const TAG_MOVE = 240;     // the other tags sliding to their new places
const TAGS_SHOWN = 14;      // the tags offered before "more"
const MOVE_DURATION = 680; // then the cards that stay slide to their new places

/* ── Animation helpers ── */

function shouldAnimate() {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Set elements to hidden state before a staggered reveal. */
function prepareReveal(elements: HTMLElement[]) {
  for (const el of elements) {
    el.style.opacity = "0";
    el.style.transform = "scale(0.97)";
    el.style.transition = "none";
  }
}

/**
 * Start a staggered reveal transition.
 * Call AFTER a forced reflow (void el.offsetHeight) so the browser
 * has committed the initial hidden state from prepareReveal().
 * Returns one cleanup function per element.
 */
function startReveal(
  elements: HTMLElement[],
  duration: number,
  maxStepMs = 20,
  wait = 0,
): (() => void)[] {
  const step = elements.length > 1
    ? Math.min(maxStepMs, duration / elements.length)
    : 0;

  return elements.map((el, i) => {
    const delay = wait + Math.round(i * step);
    el.style.transition = `opacity ${duration}ms ease ${delay}ms, transform ${duration}ms ease ${delay}ms`;
    el.style.opacity = "";
    el.style.transform = "";
    return () => {
      el.style.transition = "";
      el.style.opacity = "";
      el.style.transform = "";
    };
  });
}

/** Total time for a staggered reveal (animation + last card's delay). */
function revealTotalMs(count: number, duration: number, maxStepMs = 20): number {
  const step = count > 1 ? Math.min(maxStepMs, duration / count) : 0;
  return duration + Math.round(count * step);
}


// The groups. A group is a page of its own (/work/<group>), the tags under it are kept as ?tags=.
// With no group chosen every project shows: there is no "All" button, a second click on the chosen group lets it go.
// Each is named with the word Home has on its block (Engineer. Designer. Artist.), full stop and all
const PRESETS: { label: string; group: string }[] = GROUPS.map((g) => ({ label: `${g.word}.`, group: g.tag }));

/** A project's card, on Work and under Selected Work on home: the picture lifts on hover, and a click opens the project out of it. */
export function GridCard({
  project,
  onTagClick,
  activeTags,
  cardRef,
  event = "project-click",
}: {
  project: Project;
  onTagClick: (tag: string) => void;
  activeTags: Set<string>;
  cardRef?: (el: HTMLDivElement | null) => void;
  /** the name the click is counted under */
  event?: string;
}) {
  const isVideo = /\.(mp4|webm|ogg)$/i.test(project.thumbnail);
  const alreadyLoaded = loadedMedia.has(project.thumbnail);
  const [canLoadMedia, setCanLoadMedia] = useState(alreadyLoaded);
  const [mediaLoaded, setMediaLoaded] = useState(alreadyLoaded);
  const [showConfidential, setShowConfidential] = useState(false);
  const lockRef = useRef<HTMLSpanElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement | null>(null);
  // Coming back from this project's page, the card arrives as it left: picture up, text at the top of the square
  const [opening, setOpening] = useState(() => !project.locked && transitionState.returnSlug === project.slug);
  useLayoutEffect(() => {
    if (!opening) return;
    measure();
    const timer = setTimeout(() => setOpening(false), TRAVEL_MS + 60);
    return () => clearTimeout(timer);
    // only on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // How far the name, description and tags have to rise to sit inside the square, a little above its bottom edge
  const measure = () => {
    const card = rootRef.current;
    const wrap = card?.querySelector<HTMLElement>("[data-vt-thumb]");
    const tagsEl = card?.querySelector<HTMLElement>(`.${cardStyles.cardTags}`);
    if (!card || !wrap || !tagsEl) return;
    // measured from the layout, so it is right even while the text is on its way up or down
    card.style.setProperty("--shift", `${tagsEl.offsetTop + tagsEl.offsetHeight - wrap.offsetTop - wrap.offsetHeight + LIFT_PAD}px`);
    // and how far to reach the top of the square, where they go when the card is opened
    const info = card.querySelector<HTMLElement>(`.${cardStyles.cardInfo}`);
    if (info) card.style.setProperty("--rise", `${info.offsetTop - wrap.offsetTop - LIFT_PAD}px`);
  };

  // A click lifts the picture right off while the name, description and tags rise to the top of the square.
  // Once the picture is gone the square grows into the project page and the text travels on to its header
  const open = (e: React.MouseEvent) => {
    sessionStorage.setItem("navigated-from-landing", "true");
    window.umami?.track(event, { project: project.slug });
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (opening) return;
    const go = () => router.push(`/projects/${project.slug}`);
    if (!shouldAnimate()) { go(); return; }
    measure();
    quietFilms(LIFT_MS + TRAVEL_MS + 400);
    setOpening(true);
    const card = rootRef.current;
    const wrap = card?.querySelector("[data-vt-thumb]") ?? null;
    setTimeout(() => {
      openFromStage(go, {
        frame: wrap,
        title: card?.querySelector(`.${cardStyles.cardName}`) ?? null,
        desc: card?.querySelector(`.${cardStyles.cardDescription}`) ?? null,
        year: card?.querySelector(`.${cardStyles.cardYear}`) ?? null,
        tags: [...(card?.querySelectorAll<HTMLElement>("[data-tag]") ?? [])].map((el): [string, Element] => [el.dataset.tag ?? "", el]),
      });
    }, LIFT_MS + 20);
  };
  useVideoVisibility(videoRef, isVideo && canLoadMedia);

  // Staggered loading — join queue, load when slot available
  useEffect(() => {
    if (alreadyLoaded) return;
    const cb = () => setCanLoadMedia(true);
    requestLoad(cb);
    return () => cancelLoad(cb);
  }, [alreadyLoaded]);

  // Video retry on error / stall
  const { handleLoadedData, handleError } = useVideoRetry({
    videoRef,
    src: isVideo ? thumbSrc(project) : project.thumbnail,
    enabled: canLoadMedia && isVideo,
    onSuccess: () => { loadedMedia.add(project.thumbnail); signalLoaded(); setMediaLoaded(true); },
    onGiveUp: () => { signalLoaded(); },
  });

  // Image retry via key remount
  const [imgKey, setImgKey] = useState(0);
  const imgRetries = useRef(0);
  const handleImageLoad = () => { loadedMedia.add(project.thumbnail); signalLoaded(); setMediaLoaded(true); };
  const handleImageError = () => {
    if (imgRetries.current < 2) {
      imgRetries.current++;
      setImgKey(k => k + 1);
    } else {
      signalLoaded();
    }
  };

  const showVideo = canLoadMedia && isVideo;
  const showImage = canLoadMedia && !isVideo;
  const thumbClass = `${cardStyles.thumbnail} ${mediaLoaded ? cardStyles.thumbnailLoaded : ""}`;

  const thumbnailContent = (
    <>
      <div data-vt-thumb className={`${cardStyles.thumbnailWrap} ${mediaLoaded ? cardStyles.thumbnailWrapLoaded : ""} ${project.locked ? cardStyles.thumbnailWrapLocked : ""}`}>
        <div className={cardStyles.curtain} data-curtain>
        {showVideo && (
          <video
            ref={videoRef}
            src={thumbSrc(project)}
            loop
            muted
            playsInline
            preload="metadata"
            tabIndex={-1}
            className={thumbClass}
            onLoadedData={handleLoadedData}
            onError={handleError}
          />
        )}
        {showImage && (
          <Image
            key={imgKey}
            src={project.thumbnail}
            alt={`${project.name} thumbnail`}
            width={project.width}
            height={project.height}
            className={thumbClass}
            onLoad={handleImageLoad}
            onError={handleImageError}
          />
        )}
        </div>
        {project.locked && (
          <div className={cardStyles.lockedOverlay}>
            <span ref={lockRef} className={cardStyles.lockIcon}>&#x1F512;</span>
            {showConfidential && <span className={cardStyles.confidentialText}>Confidential</span>}
          </div>
        )}
      </div>
      <div className={cardStyles.cardInfo}>
        <CardName name={project.name} />
        <span className={cardStyles.cardYear} data-vt-year data-year={project.year}>{project.year}</span>
      </div>
      <p className={cardStyles.cardDescription} data-vt-desc>{project.description}</p>
    </>
  );

  return (
    <div
      ref={(el) => { rootRef.current = el; cardRef?.(el); }}
      className={`${cardStyles.card} ${project.locked ? "" : cardStyles.lift} ${opening ? cardStyles.opening : ""}`}
      data-vt-card
      data-lift={project.locked ? undefined : ""}
      data-slug={project.slug}
      onPointerEnter={measure}
    >
      {project.locked ? (
        <div
          className={`${cardStyles.cardLink} ${cardStyles.cardLocked}`}
          onClick={() => {
            setShowConfidential(true);
            setTimeout(() => setShowConfidential(false), 2000);
            const el = lockRef.current;
            if (el) {
              el.classList.remove(cardStyles.lockWiggle);
              void el.offsetWidth;
              el.classList.add(cardStyles.lockWiggle);
            }
          }}
        >
          {thumbnailContent}
        </div>
      ) : (
        <Link
          href={`/projects/${project.slug}`}
          className={cardStyles.cardLink}
          data-vt-own
          onClick={open}
        >
          {thumbnailContent}
        </Link>
      )}
      <div className={cardStyles.cardTags}>
        {shownTags(project.tags).map((tag) => (
          <button
            key={tag}
            data-tag={tag}
            data-vt-tag={tag}
            className={`${cardStyles.cardTag} ${activeTags.has(tag) ? cardStyles.cardTagActive : ""}`}
            onClick={() => onTagClick(tag)}
          >
            {tag}
          </button>
        ))}
      </div>
    </div>
  );
}

type Filter = { group: string | null; tags: Set<string> };

function tagsFrom(search: string) {
  const tags = new Set((new URLSearchParams(search).get("tags") ?? "").split(",").filter(Boolean).map((t) => TAG_ALIASES[t] ?? t));
  HIDDEN_TAGS.forEach((t) => tags.delete(t));
  return tags;
}

const sameFilter = (a: Filter, b: Filter) => a.group === b.group && a.tags.size === b.tags.size && [...a.tags].every((t) => b.tags.has(t));

// Reads the address and tells the grid. The tags are in the query, which a page built ahead of time cannot
// know, so this part alone is left to the browser (inside Suspense) and the cards are still in the page as sent.
function AddressFilter({ onAddress }: { onAddress: (filter: Filter) => void }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  useLayoutEffect(() => {
    if (isWorkPath(pathname)) onAddress({ group: groupFromPath(pathname), tags: tagsFrom(search) });
  }, [pathname, search, onAddress]);
  return null;
}

export default function ProjectsGrid({
  projects,
  presets = true,
  intro,
}: {
  projects: Project[];
  /** the row of All and the groups */
  presets?: boolean;
  /** one line saying what the section holds */
  intro?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const gridRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const snapshotRef = useRef<{
    positions: Map<string, DOMRect>;
    clones: Map<string, HTMLElement>;
    gridRect: DOMRect;
  } | null>(null);
  const pendingCleanups = useRef<(() => void)[]>([]);
  const cleanupTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /** Cancel any in-progress animation and run all pending cleanups. */
  const flushCleanups = useCallback(() => {
    if (cleanupTimer.current) { clearTimeout(cleanupTimer.current); cleanupTimer.current = undefined; }
    pendingCleanups.current.forEach((fn) => fn());
    pendingCleanups.current = [];
  }, []);

  /** Schedule cleanup after animation finishes. */
  const scheduleCleanup = useCallback((totalMs: number) => {
    cleanupTimer.current = setTimeout(() => {
      pendingCleanups.current.forEach((fn) => fn());
      pendingCleanups.current = [];
    }, totalMs + 50);
  }, []);

  // The group is the page's own address, so the page as sent already holds that group's cards. The tags come
  // from AddressFilter once the browser has the page. Arriving by back or forward the address is already the
  // one being shown, so its tags are read at once.
  const [filter, setFilter] = useState<Filter>(() => ({
    group: groupFromPath(pathname),
    tags: transitionState.hydrated && window.location.pathname === pathname ? tagsFrom(window.location.search) : new Set<string>(),
  }));
  const filterRef = useRef(filter);
  const { group: activeGroup, tags: activeTags } = filter;
  // Arriving from another page of the site, the cards wait for the address before they come in
  const arrivedByNav = useRef(transitionState.hydrated);
  const [addressSeen, setAddressSeen] = useState(false);

  const inGroup = useMemo(
    () => (activeGroup ? projects.filter((p) => p.tags.includes(activeGroup)) : projects),
    [projects, activeGroup]
  );

  // The tags of the open group, in the set order, then the rest by frequency
  const allTags = useMemo(() => {
    const counts: Record<string, number> = {};
    inGroup.forEach((p) => p.tags.forEach((t) => {
      if (!HIDDEN_TAGS.has(t)) counts[t] = (counts[t] || 0) + 1;
    }));
    const rank = (tag: string) => {
      const i = TAG_ORDER.indexOf(tag);
      return i === -1 ? TAG_ORDER.length : i;
    };
    return Object.entries(counts)
      .sort((a, b) => rank(a[0]) - rank(b[0]) || b[1] - a[1])
      .map(([tag]) => tag);
  }, [inGroup]);

  const activePreset = PRESETS.find((p) => p.group === activeGroup)?.label ?? null;

  // Before a filter change: where every card is, and a stand-in for each card that is about to leave.
  // Only a card that leaves and is in view gets one, and its film's frame is copied at the size it is shown
  // (copying every film at full size held the page up at the very moment the animation starts).
  const snapshot = useCallback((next: Set<string>) => {
    const grid = gridRef.current;
    if (!grid) return;
    const gridRect = grid.getBoundingClientRect();
    const positions = new Map<string, DOMRect>();
    const clones = new Map<string, HTMLElement>();
    cardRefs.current.forEach((el, slug) => {
      const rect = el.getBoundingClientRect();
      positions.set(slug, rect);
      if (next.has(slug) || rect.bottom < -100 || rect.top > window.innerHeight + 100) return;
      const clone = el.cloneNode(true) as HTMLElement;

      // Capture current video frame as a static canvas so the clone
      // shows the last visible frame instead of a blank video element
      const origVideo = el.querySelector("video");
      const cloneVideo = clone.querySelector("video");
      if (origVideo && cloneVideo && origVideo.readyState >= 2) {
        try {
          const canvas = document.createElement("canvas");
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          const scale = Math.min(1, Math.max((origVideo.clientWidth * dpr) / origVideo.videoWidth, (origVideo.clientHeight * dpr) / origVideo.videoHeight));
          canvas.width = Math.round(origVideo.videoWidth * scale);
          canvas.height = Math.round(origVideo.videoHeight * scale);
          canvas.getContext("2d")?.drawImage(origVideo, 0, 0, canvas.width, canvas.height);
          canvas.className = cloneVideo.className;
          cloneVideo.replaceWith(canvas);
        } catch { /* cross-origin or other error — keep the clone video as-is */ }
      }

      clones.set(slug, clone);
    });
    snapshotRef.current = { positions, clones, gridRect };
  }, []);

  // A group is another page, so choosing one is a step in the history. A tag only narrows the page it is on.
  const updateFilter = useCallback(
    (group: string | null, newTags: Set<string>) => {
      const qs = newTags.size ? `?${new URLSearchParams({ tags: [...newTags].join(",") })}` : "";
      const url = `${workPath(group)}${qs}`;
      if (group !== filterRef.current.group) router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    },
    [router]
  );

  // The group pages are fetched ahead, so a click on one answers at once
  useEffect(() => {
    router.prefetch(workPath(null));
    PRESETS.forEach((p) => router.prefetch(workPath(p.group)));
  }, [router]);

  // The cards a group and its tags leave on the page
  const slugsFor = useCallback(
    (group: string | null, tags: Set<string>) =>
      new Set(projects.filter((p) => (!group || p.tags.includes(group)) && (tags.size === 0 || p.tags.some((t) => tags.has(t)))).map((p) => p.slug)),
    [projects]
  );

  const change = useCallback(
    (group: string | null, tags: Set<string>) => {
      if (shouldAnimate()) quietFilms(1700);
      updateFilter(group, tags);
    },
    [updateFilter]
  );

  // The address changed (a filter was chosen here, or back, forward or a link led to another Work page): the
  // cards are still where they were, so this is the moment to note their places for the rearrangement.
  const seenAddress = useRef(false);
  const onAddress = useCallback(
    (next: Filter) => {
      const first = !seenAddress.current;
      seenAddress.current = true;
      if (first) setAddressSeen(true);
      if (sameFilter(filterRef.current, next)) return;
      if (!first && shouldAnimate()) {
        quietFilms(1700);
        snapshot(slugsFor(next.group, next.tags));
      }
      filterRef.current = next;
      setFilter(next);
    },
    [snapshot, slugsFor]
  );

  // A tag filters inside the open group
  const toggleTag = useCallback(
    (tag: string) => {
      window.umami?.track("tag-click", { tag });
      change(activeGroup, activeTags.has(tag) && activeTags.size === 1 ? new Set() : new Set([tag]));
    },
    [activeGroup, activeTags, change]
  );

  const applyPreset = useCallback(
    (preset: (typeof PRESETS)[number]) => {
      window.umami?.track("preset-click", { preset: preset.label });
      // the chosen group, clicked again, is let go and every project shows
      change(preset.group === activeGroup ? null : preset.group, new Set());
    },
    [change, activeGroup]
  );

  // The open group's projects that carry the active tag
  const filtered = useMemo(() => {
    if (activeTags.size === 0) return inGroup;
    return inGroup.filter((p) => p.tags.some((t) => activeTags.has(t)));
  }, [inGroup, activeTags]);

  // Initial page-load entrance: staggered fade-in for all cards
  const hasAnimatedInitial = useRef(false);
  useLayoutEffect(() => {
    if (hasAnimatedInitial.current || (arrivedByNav.current && !addressSeen)) return;
    hasAnimatedInitial.current = true;

    if (!shouldAnimate()) return;

    const grid = gridRef.current;
    if (!grid) return;

    // Coming back from a project, the page transition brings the whole grid in: no entrance of its own
    if (transitionState.returnSlug) return;

    const cards: HTMLDivElement[] = [];
    cardRefs.current.forEach((el) => cards.push(el));
    if (cards.length === 0) return;

    prepareReveal(cards);
    void grid.offsetHeight;
    pendingCleanups.current = startReveal(cards, FLIP_DURATION, 80);
    scheduleCleanup(revealTotalMs(cards.length, FLIP_DURATION, 80));

    return flushCleanups;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addressSeen]);

  // Exit/enter animation after filter change
  useLayoutEffect(() => {
    const snap = snapshotRef.current;
    if (!snap) return flushCleanups;
    snapshotRef.current = null;

    if (!shouldAnimate()) return flushCleanups;

    const grid = gridRef.current;
    if (!grid) return flushCleanups;

    // Cancel any in-progress animation (including initial entrance)
    flushCleanups();

    const currentSlugs = new Set(filtered.map((p) => p.slug));

    // Helper to append an exit clone at its old position
    const exitClones: HTMLElement[] = [];
    const addExitClone = (slug: string, oldRect: DOMRect) => {
      const clone = snap.clones.get(slug);
      if (!clone) return;
      Object.assign(clone.style, {
        position: "absolute",
        left: `${oldRect.left - snap.gridRect.left}px`,
        top: `${oldRect.top - snap.gridRect.top}px`,
        width: `${oldRect.width}px`,
        height: `${oldRect.height}px`,
        margin: "0",
        pointerEvents: "none",
        zIndex: "1",
      });
      grid.appendChild(clone);
      exitClones.push(clone);
      pendingCleanups.current.push(() => clone.remove());
    };

    // EXIT: clones for removed cards
    snap.positions.forEach((oldRect, slug) => {
      if (!currentSlugs.has(slug)) addExitClone(slug, oldRect);
    });

    // The cards that stay: new ones fade in, the ones whose place changed slide to it
    const entering: HTMLDivElement[] = [];
    const moving: HTMLDivElement[] = [];
    cardRefs.current.forEach((el, slug) => {
      const oldRect = snap.positions.get(slug);
      if (!oldRect) {
        entering.push(el);
        return;
      }
      const newRect = el.getBoundingClientRect();
      const dx = oldRect.left - newRect.left;
      const dy = oldRect.top - newRect.top;
      // a card that is out of view before and after simply takes its new place
      const seen = (r: DOMRect) => r.bottom > -200 && r.top < window.innerHeight + 200;
      if ((Math.abs(dx) > 1 || Math.abs(dy) > 1) && (seen(oldRect) || seen(newRect))) {
        // Start where it was
        el.style.willChange = "transform";
        el.style.transition = "none";
        el.style.transform = `translate(${dx}px, ${dy}px)`;
        moving.push(el);
      }
    });

    // Set initial states before reflow
    prepareReveal(entering);
    void grid.offsetHeight;

    // The cards that leave go first. Only when they are nearly gone do the others move and the new ones come in
    const exitStep = exitClones.length > 1 ? Math.min(60, 300 / exitClones.length) : 0;
    const wait = exitClones.length ? Math.round(EXIT_DURATION * 0.8 + exitClones.length * exitStep) : 0;

    for (const el of moving) {
      el.style.transition = `transform ${MOVE_DURATION}ms cubic-bezier(0.3, 0, 0.1, 1) ${wait}ms`;
      el.style.transform = "";
      pendingCleanups.current.push(() => {
        el.style.transition = "";
        el.style.transform = "";
        el.style.willChange = "";
      });
    }

    // Start transitions
    exitClones.forEach((clone, i) => {
      const delay = Math.round(i * exitStep);
      clone.style.transition = `opacity ${EXIT_DURATION}ms ease ${delay}ms, transform ${EXIT_DURATION}ms ease ${delay}ms`;
      clone.style.opacity = "0";
      clone.style.transform = "scale(0.8)";
    });

    pendingCleanups.current.push(...startReveal(entering, FLIP_DURATION, 80, wait));

    const exitTotalMs = EXIT_DURATION + Math.round(exitClones.length * exitStep);
    const enterTotalMs = wait + revealTotalMs(entering.length, FLIP_DURATION, 80);
    scheduleCleanup(Math.max(exitTotalMs, enterTotalMs, wait + MOVE_DURATION));

    return flushCleanups;
  }, [filtered, flushCleanups, scheduleCleanup]);

  // Show/hide individual tags
  const [showAllTags, setShowAllTags] = useState(false);
  // On a phone the tags are shown at first, in place under the group buttons, and the first card slides up over
  // them as the page is scrolled. Once it has covered them they are hidden (they would show between the cards
  // after it) and the small arrow button turns. From then on the arrow lets them down over the cards, and they go
  // again when the page has been scrolled a little further. Scrolled back to the top, they are there as the first
  // card comes off them. At the top the arrow folds them away, and the cards move up into their room.
  const [tagsOpen, setTagsOpen] = useState(true);
  const [tagsCovered, setTagsCovered] = useState(false);
  const [tagsFolded, setTagsFolded] = useState(false);
  const tagsFoldRef = useRef<HTMLDivElement>(null);
  const presetsRowRef = useRef<HTMLDivElement>(null);
  const tagsState = useRef({ covered: false, folded: false, openedAt: 0 });
  const setTags = useCallback((open: boolean) => {
    const st = tagsState.current;
    st.openedAt = window.scrollY;
    if (open || !st.covered) { st.folded = !open; setTagsFolded(!open); }
    setTagsOpen(open);
  }, []);
  useEffect(() => {
    const onScroll = () => {
      const fold = tagsFoldRef.current, first = gridRef.current?.querySelector("[data-vt-card]"), st = tagsState.current;
      if (!fold || !first) return;
      const covered = first.getBoundingClientRect().top <= fold.getBoundingClientRect().top + 1;
      if (covered !== st.covered) {
        st.covered = covered;
        st.openedAt = window.scrollY;
        setTagsCovered(covered);
        setTagsOpen(covered ? false : !st.folded);
      } else if (covered && Math.abs(window.scrollY - st.openedAt) > 60) setTagsOpen(false);
    };
    // the tags stay just under the line of group buttons, however tall that line is
    const measure = () => {
      const row = presetsRowRef.current;
      if (row) row.parentElement?.style.setProperty("--presets-h", `${row.offsetHeight}px`);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measure);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", measure); };
  }, []);
  const visibleTags = showAllTags ? allTags : allTags.slice(0, TAGS_SHOWN);

  // The row of tags changes in three steps, each of them only a fade or a slide (nothing that makes the page
  // lay itself out again on every frame): the dropped tags fade away, the rest slide together, and the new ones
  // fade in as the tags to their right slide along.
  const visibleKey = visibleTags.join("|");
  const [tagList, setTagList] = useState(() => visibleTags.map((tag) => ({ tag, phase: "in" as "in" | "out" | "new" })));
  const tagsRowRef = useRef<HTMLDivElement>(null);
  const tagsShown = useRef(visibleTags);
  const tagsBefore = useRef<Map<string, DOMRect> | null>(null);
  useEffect(() => {
    const now = visibleKey ? visibleKey.split("|") : [];
    const cur = tagsShown.current;
    const leaving = cur.filter((t) => !now.includes(t));
    const entering = now.filter((t) => !cur.includes(t));
    const timers: ReturnType<typeof setTimeout>[] = [];
    const where = () => {
      const map = new Map<string, DOMRect>();
      tagsRowRef.current?.querySelectorAll<HTMLElement>("[data-filter-tag]").forEach((el) => map.set(el.dataset.filterTag ?? "", el.getBoundingClientRect()));
      tagsBefore.current = map;
    };
    const show = (list: { tag: string; phase: "in" | "out" | "new" }[]) => {
      tagsShown.current = list.filter((it) => it.phase !== "out").map((it) => it.tag);
      setTagList(list);
    };
    const settle = () => show(now.map((tag) => ({ tag, phase: "in" })));
    const arrive = () => {
      where();
      show(now.map((tag) => ({ tag, phase: entering.includes(tag) ? "new" : "in" })));
      timers.push(setTimeout(settle, TAG_MOVE + 40));
    };
    const close = () => {
      where();
      show(now.filter((t) => !entering.includes(t)).map((tag) => ({ tag, phase: "in" })));
      if (entering.length) timers.push(setTimeout(arrive, leaving.length ? TAG_MOVE : 0));
    };
    if (!shouldAnimate()) settle();
    else if (leaving.length) {
      setTagList(cur.map((tag) => ({ tag, phase: leaving.includes(tag) ? "out" : "in" })));
      timers.push(setTimeout(close, TAG_FADE));
    } else close();
    return () => timers.forEach(clearTimeout);
  }, [visibleKey]);

  // The tags that changed place slide there from where they were
  useLayoutEffect(() => {
    const before = tagsBefore.current;
    tagsBefore.current = null;
    const row = tagsRowRef.current;
    if (!before || !row) return;
    const moved: HTMLElement[] = [];
    row.querySelectorAll<HTMLElement>("[data-filter-tag]").forEach((el) => {
      const was = before.get(el.dataset.filterTag ?? "");
      if (!was) return;
      const is = el.getBoundingClientRect();
      const dx = was.left - is.left, dy = was.top - is.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
      el.style.transition = "none";
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      moved.push(el);
    });
    if (!moved.length) return;
    void row.offsetHeight;
    moved.forEach((el) => {
      el.style.transition = `transform ${TAG_MOVE}ms cubic-bezier(0.3, 0, 0.1, 1)`;
      el.style.transform = "";
    });
    const timer = setTimeout(() => moved.forEach((el) => { el.style.transition = ""; }), TAG_MOVE + 30);
    return () => { clearTimeout(timer); moved.forEach((el) => { el.style.transition = ""; el.style.transform = ""; }); };
  }, [tagList]);

  return (
    <div className={styles.container}>
      <h1 className="sr-only">{activeGroup ? `${GROUPS.find((g) => g.tag === activeGroup)?.label ?? activeGroup} by Leffin` : "Work by Leffin"}</h1>
      <p className="sr-only">
        The page is a grid of projects under two rows of filters. The buttons Artist, Engineer and Designer each show
        one group of projects on a page of its own, the chosen one turns red, and a second press lets it go. The tags
        after them narrow the list further, and only the tags that the projects on show carry are offered. When the
        list changes, the cards and the tags slide to their new places. The filters stay in place while the cards
        scroll up under them, with only the buttons themselves covering a card. On a phone the first card slides up
        over the tags as the page is scrolled, and once it has covered them a small arrow button lets them down again. Pointing at a
        card lifts its picture, and the name, description and tags rise into the square. A click opens the project,
        which grows out of its card. Going back to the home page, the three buttons fall out of the window.
      </p>
      {intro && <p className={styles.intro}>{intro}</p>}
      <div className={styles.filterBar} role="group" aria-label="Filters">
        {presets && (
          <div ref={presetsRowRef} className={styles.presetsRow}>
            <div className={styles.presets}>
              {PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  data-door={preset.group}
                  aria-pressed={activePreset === preset.label}
                  className={`${styles.presetBtn} ${activePreset === preset.label ? styles.presetActive : ""}`}
                  onClick={() => applyPreset(preset)}
                >
                  {preset.label}
                </button>
              ))}
              <button
                className={`${styles.presetBtn} ${styles.moreBtn} ${tagsOpen ? styles.moreOpen : ""}`}
                aria-label={tagsOpen ? "Hide the other filters" : "Show the other filters"}
                aria-expanded={tagsOpen}
                onClick={() => setTags(!tagsOpen)}
              >
                <svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true">
                  <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </button>
            </div>
          </div>
        )}

        <div ref={tagsFoldRef} className={`${styles.tagsFold} ${tagsOpen ? styles.tagsOpen : ""} ${tagsCovered ? styles.tagsOver : ""} ${tagsFolded ? styles.tagsFolded : ""}`}>
        <div ref={tagsRowRef} className={styles.tagsRow}>
          {tagList.map(({ tag, phase }) => (
            <button
              key={tag}
              data-filter-tag={tag}
              aria-pressed={activeTags.has(tag)}
              className={`${styles.tagBtn} ${phase === "out" ? styles.tagOut : ""} ${phase === "new" ? styles.tagNew : ""} ${activeTags.has(tag) ? styles.tagActive : ""}`}
              onClick={() => toggleTag(tag)}
              disabled={phase === "out"}
            >
              {tag}
            </button>
          ))}
          {allTags.length > TAGS_SHOWN && (
            <button
              className={styles.tagBtn}
              onClick={() => setShowAllTags(!showAllTags)}
            >
              {showAllTags ? "Less" : `+${allTags.length - TAGS_SHOWN} more`}
            </button>
          )}
        </div>
        </div>
      </div>

      {/* Grid */}
      <div ref={gridRef} className={styles.grid}>
        {filtered.map((project) => (
          <GridCard
            key={project.slug}
            project={project}
            onTagClick={toggleTag}
            activeTags={activeTags}
            cardRef={(el) => {
              if (el) cardRefs.current.set(project.slug, el);
              else cardRefs.current.delete(project.slug);
            }}
          />
        ))}
      </div>
      {/* After the grid, so that it hears of a new address once the cards above are in place to be measured */}
      <Suspense fallback={null}>
        <AddressFilter onAddress={onAddress} />
      </Suspense>
    </div>
  );
}
