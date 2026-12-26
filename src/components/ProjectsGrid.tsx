"use client";

import { useEffect, useState, useMemo, useCallback, useRef, useLayoutEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import type { Project } from "@/data/projects";
import { useVideoVisibility, useVideoRetry } from "./hooks";
import { loadedMedia, requestLoad, cancelLoad, signalLoaded } from "./mediaLoadStore";
import styles from "./ProjectsGrid.module.css";
import cardStyles from "./Card.module.css";
import CardName from "./CardName";
import { GROUPS, HIDDEN_TAGS, TAG_ORDER } from "@/data/groups";
import { transitionState, openFromStage } from "./PageTransitions";

const FLIP_DURATION = 450; // ms — matches --duration-slow
const EXIT_DURATION = 620; // a card leaving after a filter change: it shrinks and fades first
const TRAVEL_MS = 780;    // the text travelling between a card and its project page, as globals.css times it
const LIFT_MS = 340;       // the picture lifting, as Card.module.css times it
const LIFT_PAD = 14;       // the room kept around a card's text when it sits inside the square
const TAG_DURATION = 320;   // a filter tag coming in or going out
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


// "All" plus the groups. A group is kept in the address as ?group=, the tags under it as ?tags=
const PRESETS: { label: string; group: string | null }[] = [
  { label: "All", group: null },
  ...GROUPS.map((g) => ({ label: g.label, group: g.tag })),
];

function GridCard({
  project,
  onTagClick,
  activeTags,
  cardRef,
}: {
  project: Project;
  onTagClick: (tag: string) => void;
  activeTags: Set<string>;
  cardRef?: (el: HTMLDivElement | null) => void;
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
    window.umami?.track("project-click", { project: project.slug });
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (opening) return;
    const go = () => router.push(`/projects/${project.slug}`);
    if (!shouldAnimate()) { go(); return; }
    measure();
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
  // Coming back from a project, the films hold still until the way back has finished: playing them all
  // while the page is moving costs frames
  const [calm, setCalm] = useState(() => !transitionState.returnSlug);
  useEffect(() => {
    if (calm) return;
    const timer = setTimeout(() => setCalm(true), TRAVEL_MS + LIFT_MS + 150);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useVideoVisibility(videoRef, isVideo && canLoadMedia && calm);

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
    src: project.thumbnail,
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
            src={project.thumbnail}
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
        <span className={cardStyles.cardYear} data-vt-year>{project.year}</span>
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
        {project.tags.filter((tag) => !HIDDEN_TAGS.has(tag)).map((tag) => (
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

export default function ProjectsGrid({
  projects,
  basePath = "/projects",
  presets = true,
  intro,
}: {
  projects: Project[];
  /** the page this grid is on: a tag filter is written into its address */
  basePath?: string;
  /** the row of All and the groups */
  presets?: boolean;
  /** one line saying what the section holds */
  intro?: string;
}) {
  const searchParams = useSearchParams();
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

  // The group and the tags under it, from the URL. An old link with a group in ?tags= still opens that group
  const { activeGroup, activeTags } = useMemo(() => {
    const tags = new Set((searchParams.get("tags") ?? "").split(",").filter(Boolean));
    let group = searchParams.get("group");
    if (!group || !GROUPS.some((g) => g.tag === group)) group = [...tags].find((t) => GROUPS.some((g) => g.tag === t)) ?? null;
    HIDDEN_TAGS.forEach((t) => tags.delete(t));
    return { activeGroup: group, activeTags: tags };
  }, [searchParams]);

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

  const activePreset = PRESETS.find((p) => p.group === activeGroup)?.label ?? "All";

  // Snapshot card positions + clone DOM nodes before a filter change
  const snapshot = useCallback(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const gridRect = grid.getBoundingClientRect();
    const positions = new Map<string, DOMRect>();
    const clones = new Map<string, HTMLElement>();
    cardRefs.current.forEach((el, slug) => {
      positions.set(slug, el.getBoundingClientRect());
      const clone = el.cloneNode(true) as HTMLElement;

      // Capture current video frame as a static canvas so the clone
      // shows the last visible frame instead of a blank video element
      const origVideo = el.querySelector("video");
      const cloneVideo = clone.querySelector("video");
      if (origVideo && cloneVideo && origVideo.readyState >= 2) {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = origVideo.videoWidth;
          canvas.height = origVideo.videoHeight;
          canvas.getContext("2d")?.drawImage(origVideo, 0, 0);
          canvas.className = cloneVideo.className;
          cloneVideo.replaceWith(canvas);
        } catch { /* cross-origin or other error — keep the clone video as-is */ }
      }

      clones.set(slug, clone);
    });
    snapshotRef.current = { positions, clones, gridRect };
  }, []);

  const updateFilter = useCallback(
    (group: string | null, newTags: Set<string>) => {
      const params = new URLSearchParams(searchParams.toString());
      if (group) params.set("group", group);
      else params.delete("group");
      if (newTags.size === 0) {
        params.delete("tags");
      } else {
        params.set("tags", [...newTags].join(","));
      }
      const qs = params.toString();
      router.replace(`${basePath}${qs ? `?${qs}` : ""}`, { scroll: false });
    },
    [searchParams, router, basePath]
  );

  // A tag filters inside the open group
  const toggleTag = useCallback(
    (tag: string) => {
      snapshot();
      window.umami?.track("tag-click", { tag });
      if (activeTags.has(tag) && activeTags.size === 1) {
        updateFilter(activeGroup, new Set());
      } else {
        updateFilter(activeGroup, new Set([tag]));
      }
    },
    [activeGroup, activeTags, updateFilter, snapshot]
  );

  const applyPreset = useCallback(
    (preset: (typeof PRESETS)[number]) => {
      snapshot();
      window.umami?.track("preset-click", { preset: preset.label });
      updateFilter(preset.group, new Set());
    },
    [updateFilter, snapshot]
  );

  // The open group's projects that carry the active tag
  const filtered = useMemo(() => {
    if (activeTags.size === 0) return inGroup;
    return inGroup.filter((p) => p.tags.some((t) => activeTags.has(t)));
  }, [inGroup, activeTags]);

  // Initial page-load entrance: staggered fade-in for all cards
  const hasAnimatedInitial = useRef(false);
  useLayoutEffect(() => {
    if (hasAnimatedInitial.current) return;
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
  }, []);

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
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        // Start where it was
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
  const visibleTags = showAllTags ? allTags : allTags.slice(0, 12);

  // The tags on show, with the ones just dropped kept in their old places while they shrink away
  const visibleKey = visibleTags.join("|");
  const [tagList, setTagList] = useState(() => visibleTags.map((tag) => ({ tag, leaving: false, wait: 0 })));
  useEffect(() => {
    const now = visibleKey ? visibleKey.split("|") : [];
    setTagList((prev) => {
      // First the dropped ones shrink away and the row closes up. Only then do the new ones grow in, pushing the rest along
      const going = prev.some((it) => !it.leaving && !now.includes(it.tag));
      const out = now.map((tag) => {
        const was = prev.find((it) => it.tag === tag && !it.leaving);
        return { tag, leaving: false, wait: was ? was.wait : going ? TAG_DURATION : 0 };
      });
      prev.forEach((it, i) => { if (!now.includes(it.tag)) out.splice(Math.min(i, out.length), 0, { tag: it.tag, leaving: true, wait: 0 }); });
      return out;
    });
    const timer = setTimeout(() => setTagList((list) => list.filter((it) => !it.leaving)), TAG_DURATION + 30);
    return () => clearTimeout(timer);
  }, [visibleKey]);

  return (
    <div className={styles.container}>
      {intro && <p className={styles.intro}>{intro}</p>}
      <div className={styles.filterBar}>
        {presets && (
          <div className={styles.presetsRow}>
            <div className={styles.presets}>
              {PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  className={`${styles.presetBtn} ${activePreset === preset.label ? styles.presetActive : ""}`}
                  onClick={() => applyPreset(preset)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className={styles.tagsRow}>
          {tagList.map(({ tag, leaving, wait }) => (
            <button
              key={tag}
              className={`${styles.tagBtn} ${styles.tagIn} ${leaving ? styles.tagOut : ""} ${activeTags.has(tag) ? styles.tagActive : ""}`}
              style={wait && !leaving ? { animationDelay: `${wait}ms` } : undefined}
              onClick={() => toggleTag(tag)}
              disabled={leaving}
            >
              {tag}
            </button>
          ))}
          {allTags.length > 12 && (
            <button
              className={styles.tagBtn}
              onClick={() => setShowAllTags(!showAllTags)}
            >
              {showAllTags ? "Less" : `+${allTags.length - 12} more`}
            </button>
          )}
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
    </div>
  );
}
