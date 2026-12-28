"use client";

import { useEffect, useLayoutEffect, useRef, useState, Fragment } from "react";
import Link from "next/link";
import type { Body } from "planck";
import aboutData from "@/content/about.json";
import { GROUPS, workPath } from "@/data/groups";
import { transitionState } from "@/components/PageTransitions";
import styles from "./HomeHang.module.css";

/*
 * The home page as one scene of bodies, the whole window, with the footer's top edge as the ground. It does not scroll.
 * The letters of the name hang on their strings from the start, each a little out of place, and settle with a small
 * swing (each string is a chain of short links the pointer can pluck). Three sentences stand beside the name, one under another. They take turns being lit,
 * and the first time a sentence is lit its block (Artist, Engineer, Designer) falls from above onto the top of the
 * name and lies on the letters. The lit block and its sentence are red, and the rest step back.
 * Each block is a door into Work, to the group of that name (data-door: PageTransitions carries it across to the
 * group's button). A body pushed through the ground comes back from the top.
 * The letters and strings come from the earlier physics playground (commit 1b89cef).
 */

// The wordmark as the brand book draws it: 17 bars on a unit of 3. Each bar is [x, y, width, height, degrees?]
// in units, and a letter is one body made of its bars.
type Bar = [number, number, number, number, number?];
const stem = (x: number): Bar => [x, 0, 3, 15];
const arm = (x: number, y: number): Bar => [x, y, 9, 3];
// ties: where a string holds the letter, on the ink of its top edge. One string sits above the letter's
// centre of mass so the letter hangs straight. The N is held by two, where its slope begins at the top left and
// at its top right, so that it hangs level.
const LETTERS: { id: string; left: number; right: number; bars: Bar[]; ties: [number, number][] }[] = [
  { id: "L", left: 0, right: 9, bars: [stem(0), arm(0, 12)], ties: [[2.625, 0]] },
  { id: "E", left: 11, right: 20, bars: [stem(11), arm(11, 0), arm(11, 6), arm(11, 12)], ties: [[14.43, 0]] },
  { id: "F1", left: 22, right: 31, bars: [stem(22), arm(22, 0), arm(22, 6)], ties: [[25.14, 0]] },
  { id: "F2", left: 33, right: 42, bars: [stem(33), arm(33, 0), arm(33, 6)], ties: [[36.14, 0]] },
  { id: "I", left: 44, right: 47, bars: [stem(44)], ties: [[45.5, 0]] },
  { id: "N", left: 49, right: 61, bars: [stem(49), stem(58), [47.1, 6, 15.84, 3, 57.55]], ties: [[51, 0], [60.5, 0]] },
];
const STRINGS = LETTERS.flatMap((l) => l.ties.map((_, i) => `${l.id}-${i}`));
const WORDMARK_W = 61;
const WORDMARK_H = 15;
// How far out each letter starts, as a share of the outermost one's. The first F is moved a third as far as the L.
// The second F starts to the left too, a little, so that it never passes over the dot of the name (see DOT).
const OUT: Record<string, number> = { L: -1, E: -2 / 3, F1: -1 / 3, F2: -1 / 6, I: 2 / 3, N: 1 };
/** the angle of the outermost letters' strings from straight down at the start, in radians */
const OUT_ANGLE = 0.3;
/** how far above its string's reach the outermost letters start, as a share of the string's length */
const LIFT = 0.14;
// Each string is a chain of this many short links
const STRING_LINKS = 10;
/** the middle of the name's dot, in the wordmark's units: between the second F's stem and the I, on the foot line */
const DOT: [number, number] = [40.75, 13.5];
/** half the width of the opening in the ground, in pixels */
const GAP = 58;
/** the most speed a string's link takes from the hand passing over it, in meters a second */
const BRUSH = 2.5;
// Collision groups: a string is only touched by the cursor
const CAT_CURSOR = 0x0002;
const CAT_STRING = 0x0004;
const CAT_BLOCK = 0x0100;
/** where along the name each block comes down, as a share of the name's width */
const ON_NAME = [17.5, 31.3, 51];
/** the same on a narrow window, where the blocks are wider beside the name */
const ON_NAME_NARROW = [17.5, 34.2, 53.6];

// The three blocks, in the order Work has its groups, with the sentence each one brings up
const SAYS: Record<string, string> = { Design: aboutData.summaryDesign, Engineering: aboutData.summaryCorp, Art: aboutData.summaryArt };
const BLOCKS = GROUPS.map((g) => ({ tag: g.tag, id: `b_${g.tag}`, word: g.word, says: SAYS[g.tag] }));
const FALLING = BLOCKS.map((b) => b.id);

/** what the red block says the first time a visitor has dropped it through the opening in the ground */
const WARNING = "Hey, I'm Leffin. Don't you drop me down the hole again. If you do, no kidding, I will tell you my whole life story.";
/** what it says the second time, as the name is drawn up out of the way */
const STORY_TIME = "Okay, that's it. Story time.";
/** how fast the name is drawn up, in pixels a second, and how long after one letter the next one starts */
const RAISE_SPEED = 150;
const RAISE_STEP_MS = 320;
// What the story can tell, in the order it happened: one block for each letter of the name, and the size of a
// letter (the L, the E and the Fs are 9 units by 15). Once a letter has been drawn up, its block drops from under
// it, standing as the letter stands, and comes to lie on the ground. Each is two short lines, which read level
// once the block is lying down. (What each one tells is still to come.)
const TOPICS: [string, string][] = [
  ["IIT Bombay", "life"],
  ["Engineering", "to design"],
  ["Parsons", "life"],
  ["Art about", "identity"],
  ["Work at", "Citibank"],
  ["Next art", "project"],
];
const ASKED = TOPICS.map((_, i) => `q_${i}`);

// A story: what the red block says, a line at a time, with what happens on the stage as each line is said.
// `ants` sets a colony going (walking routes between two points, or round in a circle), and `card` lets a project's
// card fall, which is a link to that project. A topic's block dropped through the opening tells its story.
// (A first draft, for Leffin to put into his own words.)
type Line = { say: string; ants?: "routes" | "circle"; card?: boolean };
const STORIES: (Line[] | null)[] = [
  [
    { say: "IIT Bombay, 2013. I went in to study aerospace engineering." },
    { say: "I added a minor in industrial design, and took philosophy and literature out of curiosity." },
    { say: "Mostly I wrote programs that search for the best answer by themselves." },
    { say: "One of them sent out a colony of ants to find good bus routes across the campus.", ants: "routes" },
    { say: "One day the ants stopped finding routes. They walked round in a circle until the program crashed.", ants: "circle" },
    { say: "I have been thinking about that circle ever since.", ants: "circle" },
    { say: "The project is here if you want to see it.", ants: "circle", card: true },
  ],
  null, null, null, null, null,
];
/** the project whose card the first story lets fall */
const CARD = { href: "/projects/transitRoute", name: "Transit Route Optimization", picture: "/media/transitRoute/thumbnail.webp" };
const ANTS = 44;
/** how long a line stays up: a moment, and longer for a longer line */
const lineMs = (say: string) => 2200 + say.length * 48;
/** how long it stays said */
const SAID_MS = 9000;
/** how long one block stays lit */
const TURN_MS = 3600;
/** the rest between two rounds of turns, with none lit */
const REST_MS = 2400;
/** the letters have been caught by then, and the turns begin: each block comes down on its first turn */
const LANDED_MS = 2600;

// Pixels per meter for Box2D coordinate conversion
const PPM = 30;
const toM = (px: number) => px / PPM;
const toPx = (m: number) => m * PPM;
// the ground is the bottom edge of the scene, which is the top edge of the footer
const FLOOR_INSET = 0;

/** the size of the type on the three blocks, in pixels (the sentences' size is in the stylesheet) */
const BLOCK_PX = 16.5;
/** where the middle of the hanging name is, as a share of the height: a little above the middle of the window */
const NAME_MIDDLE = 0.46;

// What is said, for a reader who cannot see the scene, before and after each block's name (the name is a link),
// just ahead of the sentence that block lights
const TOLD: [string, string][] = [
  ["A block marked ", " falls from the top of the window and lands on top of the name, on the E and the first F, and the first sentence turns red."],
  ["Then a block marked ", " falls onto the two Fs, touching the first block as it lands, and the second sentence turns red."],
  ["Then a block marked ", " falls onto the I and the N, and the third sentence turns red."],
];

// Whether the scene has been made before since the site was loaded. The first time, the letters start a little out
// of place and settle. After that (coming back from Work or the CV, or after the window changes
// size) the name is already hanging, and only sways from the page's sideways move.
let madeBefore = false;
// Where the red block was last, across the window (a share of its width), so that it is found there again
let hopperAt: number | null = null;

export default function HomeHang() {
  const underRef = useRef<HTMLDivElement>(null);
  // For looking at the layout: with ?boxes in the address the box of the hanging name (where it comes to rest) and
  // the box of the three sentences (the ledge the blocks land on) are drawn
  const nameBoxRef = useRef<HTMLDivElement>(null);
  const textBoxRef = useRef<HTMLDivElement>(null);
  // the block that is lit (null until they have landed), and whether the pointer is holding one lit
  const [lit, setLit] = useState<number | null>(null);
  const [held, setHeld] = useState(false);
  // Once the story has begun (the red block has been dropped through the ground a second time) the sentences stop
  // taking turns: all three are grey, and one is lit only while the pointer is on it or on its block
  const [story, setStory] = useState(false);
  useEffect(() => { if (story && !held) setLit(null); }, [story, held]);
  const landed = useRef(false);
  // the name was already hanging when this page was opened, so there is no entrance to wait for
  const hanging = useRef(madeBefore);
  useEffect(() => {
    if (held || story) return;
    // a rest with none lit, then each block in turn, then the rest again
    const timer = setTimeout(() => setLit((n) => (n === null ? 0 : n + 1 < BLOCKS.length ? n + 1 : null)), lit === null ? (landed.current ? REST_MS : hanging.current ? 1100 : LANDED_MS) : TURN_MS);
    landed.current = true;
    return () => clearTimeout(timer);
  }, [lit, held, story]);
  // A block comes down the first time its sentence is lit
  const saysRefs = useRef<(HTMLParagraphElement | null)[]>([]);
  const dropped = useRef<Set<number>>(new Set());
  const dropRef = useRef<((i: number) => void) | null>(null);
  useEffect(() => {
    if (lit === null) return;
    dropped.current.add(lit);
    dropRef.current?.(lit);
  }, [lit]);
  const containerRef = useRef<HTMLDivElement>(null);
  // Coming from Work, the three blocks are Work's three buttons: each is put where its button was in the window
  // before the page is drawn, and is let go from there as soon as the scene is made (see "From Work" below).
  const fromWork = useRef<Record<string, { x: number; y: number }> | null>(null);
  useLayoutEffect(() => {
    const doors = transitionState.doors;
    transitionState.doors = null;
    if (!doors) return;
    fromWork.current = doors;
    for (const block of BLOCKS) {
      const el = elRefs.current[block.id], at = doors[block.tag];
      if (!el || !at) continue;
      // (a block and a button are the same size, so one takes the other's place exactly)
      el.style.fontSize = `${window.innerWidth >= 760 ? BLOCK_PX : 16}px`;
      el.style.transform = `translate(${at.x - el.offsetWidth / 2}px, ${at.y - el.offsetHeight / 2}px)`;
      el.style.visibility = "visible";
    }
  }, []);
  const hopperElRef = useRef<HTMLDivElement>(null);
  const bubbleElRef = useRef<HTMLDivElement>(null);
  const shaftElRef = useRef<SVGPathElement>(null);
  const antsElRef = useRef<SVGGElement>(null);
  const cardElRef = useRef<HTMLAnchorElement>(null);
  const elRefs = useRef<Record<string, HTMLElement | null>>({});
  const stringElRefs = useRef<Record<string, SVGPathElement | null>>({});
  const cleanupRef = useRef<(() => void) | null>(null);
  const mousePos = useRef<{ x: number; y: number } | null>(null);
  const [containerSize, setContainerSize] = useState({ w: 0, h: 0 });

  // The scene fills the window down to the footer, so the page does not scroll
  useEffect(() => {
    const el = containerRef.current, footer = document.querySelector("footer");
    if (!el || !footer) return;
    // (The scene is the whole window, and the footer lies over the foot of it: the ground is the footer's top
    // edge, and what falls through the opening in it goes down behind the footer.)
    const fit = () => {
      el.style.height = `${Math.max(320 + footer.offsetHeight, window.innerHeight)}px`;
      el.style.marginBottom = `${-footer.offsetHeight}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(footer);
    window.addEventListener("resize", fit);
    return () => { observer.disconnect(); window.removeEventListener("resize", fit); };
  }, []);

  // Observe container size
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect;
      setContainerSize({ w: width, h: height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Track mouse/touch position
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onMouse = (e: MouseEvent) => {
      const rect = el.getBoundingClientRect();
      mousePos.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    const onTouch = (e: TouchEvent) => {
      const rect = el.getBoundingClientRect();
      const t = e.touches[0];
      if (t) mousePos.current = { x: t.clientX - rect.left, y: t.clientY - rect.top };
    };
    const onLeave = () => { mousePos.current = null; };

    el.addEventListener("mousemove", onMouse);
    el.addEventListener("touchmove", onTouch, { passive: true });
    el.addEventListener("mouseleave", onLeave);
    el.addEventListener("touchend", onLeave);
    return () => {
      el.removeEventListener("mousemove", onMouse);
      el.removeEventListener("touchmove", onTouch);
      el.removeEventListener("mouseleave", onLeave);
      el.removeEventListener("touchend", onLeave);
    };
  }, []);

  // Physics setup
  useEffect(() => {
    if (containerSize.w === 0 || !containerRef.current) return;

    let cancelled = false;
    let animId = 0;

    import("planck").then((planck) => {
      if (cancelled || !containerRef.current) return;

      const { World, Vec2, Box, RevoluteJoint, RopeJoint, MouseJoint } = planck;
      const cw = containerSize.w;
      // the height of the scene down to the ground, which is the top of the footer
      const footerEl = document.querySelector("footer");
      const footerH = footerEl?.offsetHeight ?? 0;
      const ch = containerSize.h - footerH;

      // One wordmark unit in pixels: letters are 90px tall on desktop, about 30px on a phone
      // On a wide window the name hangs left of the middle and the three sentences stand to its right. On a narrow
      // one (a phone) the name is in the middle, drawn larger for the window's width, and the sentences are under it.
      const beside = cw >= 760;
      const unit = beside ? Math.max(2, Math.min(cw * 0.0056, 6)) : Math.min(6, cw * 0.011);
      // one size on every window that has the name and the text side by side. Only a narrow window gets a smaller one
      const blockFontSize = beside ? BLOCK_PX : 16;

      for (const block of BLOCKS) {
        const el = elRefs.current[block.id];
        if (el) el.style.fontSize = `${blockFontSize}px`;
      }

      // Measure text elements
      const elSizes: Record<string, { w: number; h: number }> = {};
      for (const letter of LETTERS) {
        elSizes[letter.id] = { w: (letter.right - letter.left) * unit, h: WORDMARK_H * unit };
        const el = elRefs.current[letter.id];
        if (el) {
          el.style.width = `${elSizes[letter.id].w}px`;
          el.style.height = `${elSizes[letter.id].h}px`;
        }
      }
      for (const id of FALLING) {
        const el = elRefs.current[id];
        if (el) elSizes[id] = { w: el.offsetWidth, h: el.offsetHeight };
      }
      // (a topic's block is a letter lying down: 15 units by 9)
      for (const id of ASKED) {
        elSizes[id] = { w: WORDMARK_H * unit, h: 9 * unit };
        const el = elRefs.current[id];
        if (el) Object.assign(el.style, { width: `${elSizes[id].w}px`, height: `${elSizes[id].h}px`, fontSize: `${Math.max(9.5, unit * 2.1)}px` });
      }

      // Create world with gravity
      const world = World(Vec2(0, 21));

      // Four walls round the window: the ground, the two sides and the top. Each is thick, so that nothing flung hard
      // goes clean through it, and each lets things in but not out. A body that starts outside (a letter let go from
      // out at the side, a block coming down from above) passes the walls until its middle is inside the window. From
      // then on it has come in, and the walls stop it for good. (See also "kept in" in the loop below.)
      const floorY = ch - FLOOR_INSET;
      const THICK = 400;
      const wall = (side: string, x0: number, y0: number, x1: number, y1: number) => {
        world.createBody().createFixture(
          Box(toM((x1 - x0) / 2), toM((y1 - y0) / 2), Vec2(toM((x0 + x1) / 2), toM((y0 + y1) / 2)), 0),
          { friction: side === "ground" ? 0.6 : 0.3, userData: side }
        );
      };
      // The ground is open in one place, and what falls through it goes down behind the footer (and, for now, comes
      // back in from the top somewhere else). The opening is in the middle of a wide window. On a narrow one the
      // name hangs in the middle, and the dot that falls out of it would go straight down, so there the opening is
      // smaller and well to the right (the dot is knocked out to the left, away from it).
      const funnelX = beside ? cw / 2 : cw * 0.76, mouth = beside ? GAP : 31;
      // (the ground is in two parts, with the opening between them)
      wall("ground", -THICK, floorY, funnelX - mouth, floorY + THICK);
      wall("ground", funnelX + mouth, floorY, cw + THICK, floorY + THICK);
      // two plain lines go straight down from the edges of the opening
      shaftElRef.current?.setAttribute("d", [-1, 1].map((side) => `M${funnelX + side * mouth} ${floorY}V${floorY + footerH}`).join(""));
      // the footer's rule is the ground: it is left open there too (Footer's stylesheet)
      if (footerEl) {
        footerEl.dataset.open = "";
        footerEl.style.setProperty("--hole-x", `${funnelX}px`);
        footerEl.style.setProperty("--hole-w", `${mouth}px`);
      }
      wall("left", -THICK, -ch, 0, floorY);
      wall("right", cw, -ch, cw + THICK, floorY);
      wall("top", -THICK, -THICK, cw + THICK, 0);
      world.on("pre-solve", (contact) => {
        const a = contact.getFixtureA(), b = contact.getFixtureB();
        // The hand passing over a string does not shove it aside as a solid thing would. The link it is passing
        // takes up a little of the hand's speed, and the string swings slightly.
        const passing = a.getFilterCategoryBits() === CAT_CURSOR ? b : b.getFilterCategoryBits() === CAT_CURSOR ? a : null;
        if (passing) {
          contact.setEnabled(false);
          const link = passing.getBody(), v = (passing === a ? b : a).getBody().getLinearVelocity();
          const speed = Math.hypot(v.x, v.y);
          if (speed > 0) link.setLinearVelocity(Vec2((v.x / speed) * Math.min(speed, BRUSH), (v.y / speed) * Math.min(speed, BRUSH)));
          return;
        }
        const side = (typeof a.getUserData() === "string" ? a.getUserData() : b.getUserData()) as string | undefined;
        if (typeof side !== "string") return;
        const body = (a.getUserData() === side ? b : a).getBody();
        if (!cameIn.has(body)) contact.setEnabled(false);
      });
      // the bodies that have come in
      const cameIn = new Set<Body>();

      // --- Hanging letters on their strings ---
      const nameW = WORDMARK_W * unit;
      // The name is one thing and the three sentences together are another: the space between the two is clearly
      // wider than any space inside either, and the two are centred on each other up and down
      const between = Math.max(48, WORDMARK_H * unit * 0.9);
      // (on a narrow window the sentences are under the name. There the strings are half as long, so the name hangs
      // higher, and the text is close under it)
      const fullHangPx = Math.max(60, ch * NAME_MIDDLE - (WORDMARK_H * unit) / 2);
      const hangPx = fullHangPx * (beside ? 1 : 0.5);
      const blockH = elSizes[BLOCKS[0].id]?.h ?? 34;
      let startX = (cw - nameW) / 2;
      const under = underRef.current;
      if (under) {
        // Beside the name the text has one fixed size and its lines break only where the sentences say, so it is the
        // same on every window. (It used to be scaled to the name's width from the width of the text's box, which
        // depended on how much room the window left it: tiny on a wide window, huge on a small one.)
        if (beside) under.dataset.beside = ""; else delete under.dataset.beside;
        under.style.left = "0px";
        // (under the name the text is as wide as its own lines, so that it can be set in the middle of the window)
        under.style.width = beside ? "" : "fit-content";
        under.style.maxWidth = beside ? "" : `${Math.min(cw * 0.88, 440)}px`;
        const underW = under.offsetWidth;
        if (beside) startX = (cw - nameW - between - underW) / 2;
        under.style.left = `${beside ? startX + nameW + between : (cw - underW) / 2}px`;
        under.style.top = `${beside ? hangPx + (WORDMARK_H * unit - under.offsetHeight) / 2 : hangPx + WORDMARK_H * unit + Math.max(28, ch * 0.05)}px`;
      }

      // The box of the text, for ?boxes: from the top of the first line to the foot of the last, and exactly as wide
      // as the words. (The text is not a body. The blocks used to land on it, and now land on the name.)
      const box = containerRef.current!.getBoundingClientRect();
      const lines: { x: number; y: number; w: number; h: number }[] = [];
      for (const p of saysRefs.current) {
        if (!p) continue;
        const range = document.createRange();
        range.selectNodeContents(p);
        for (const r of range.getClientRects()) {
          if (r.width < 2) continue;
          const line = lines.find((l) => Math.abs(l.y - (r.top - box.top)) < 2);
          if (line) { const right = Math.max(line.x + line.w, r.right - box.left); line.x = Math.min(line.x, r.left - box.left); line.w = right - line.x; }
          else lines.push({ x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height });
        }
      }
      const showBoxes = new URLSearchParams(window.location.search).has("boxes");
      const drawBox = (el: HTMLDivElement | null, left: number, top: number, w: number, h: number) => {
        if (!el) return;
        Object.assign(el.style, { display: showBoxes ? "block" : "none", left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` });
      };
      drawBox(nameBoxRef.current, startX, hangPx, nameW, WORDMARK_H * unit);
      if (lines.length) {
        // (a hair wider and taller than the words on every side: fitted exactly, it looked too tight)
        const pad = 3;
        const left = Math.min(...lines.map((l) => l.x)) - pad, right = Math.max(...lines.map((l) => l.x + l.w)) + pad;
        const top = Math.min(...lines.map((l) => l.y)) - pad, bottom = Math.max(...lines.map((l) => l.y + l.h)) + pad;
        drawBox(textBoxRef.current, left, top, right - left, bottom - top);
      }

      // The name is already hanging if the scene has been made before. Arriving by the page's sideways slide, the
      // letters trail behind it, as a hanging thing does when what it hangs from is moved: to the left when the
      // page comes in from the left moving right (back from Work or the CV), to the right otherwise. With no slide (the window changed size) they hang still.
      const settled = madeBefore;
      madeBefore = true;
      const html = document.documentElement.dataset;
      const sway = !settled || html.vt !== "page" ? 0 : html.vtDir === "back" ? -1 : 1;

      const bodies: Record<string, Body> = {};
      // Per string: the ceiling point and its body, the links from top to bottom (none until the string has caught its
      // letter), the string's length and its links', and the tie (local to the letter)
      const strings: Record<string, { topX: number; anchor: Body; links: Body[]; lengthPx: number; linkPx: number; body: Body; tie: ReturnType<typeof Vec2> }> = {};

      for (const letter of LETTERS) {
        const size = elSizes[letter.id];
        const centreX = (letter.left + letter.right) / 2;

        // Letter body, one box per bar.
        const tieLocal = (t: [number, number]) => [(t[0] - centreX) * unit, (t[1] - WORDMARK_H / 2) * unit];
        let place;
        if (settled) {
          // already hanging, where it comes to rest
          place = { position: Vec2(toM(startX + centreX * unit), toM(hangPx + size.h / 2)), angle: 0, angularVelocity: 0 };
        } else {
          // The first time, each letter is already on its string but a little out of place: up and out, the left
          // four to the left and the right two to the right, more the further out the letter is (OUT). Let go,
          // they swing in together and settle. (The letters used to
          // fall and swing in from outside the window. On a phone that came out as a jump, and the I and the N could
          // end up in each other's places.)
          const [tx, ty] = letter.ties[0];
          // (on a narrow window the L and the E start nearer their places: at their full swing they came in too wide)
          const out = OUT[letter.id] * (!beside && (letter.id === "L" || letter.id === "E") ? 0.7 : 1);
          // (a little higher than its string reaches too, so that it drops onto the string before it swings)
          const anchorX = startX + tx * unit, length = (hangPx + ty * unit) * (1 - LIFT * (0.4 + 0.6 * Math.abs(out)));
          const off = out * OUT_ANGLE;
          const ux = Math.sin(off), uy = Math.cos(off);
          // a letter on one string hangs along its string. One on two strings (the N) keeps upright, as on a trapeze
          const turn = letter.ties.length > 1 ? 0 : Math.atan2(-ux, uy);
          const [lx, ly] = tieLocal(letter.ties[0]);
          const cos = Math.cos(turn), sin = Math.sin(turn);
          place = {
            position: Vec2(toM(anchorX + ux * length - (lx * cos - ly * sin)), toM(uy * length - (lx * sin + ly * cos))),
            angle: turn,
            angularVelocity: (Math.random() - 0.5) * 0.6,
          };
        }
        const body = world.createDynamicBody({ ...place, linearDamping: 0.5, angularDamping: 0.3 });
        for (const [x, y, bw, bh, deg] of letter.bars) {
          const centre = Vec2(
            toM((x + bw / 2 - centreX) * unit),
            toM((y + bh / 2 - WORDMARK_H / 2) * unit)
          );
          body.createFixture(
            Box(toM((bw * unit) / 2), toM((bh * unit) / 2), centre, ((deg ?? 0) * Math.PI) / 180),
            { density: 0.88, friction: 0.4, restitution: 0.2 }
          );
        }
        // a dropped letter gets a small push sideways and down, so that it is swinging when it is caught
        if (settled) body.setLinearVelocity(Vec2(sway * (3 + Math.random() * 2), 0));
        bodies[letter.id] = body;

        letter.ties.forEach(([tx, ty], n) => {
          const anchorXPx = startX + tx * unit;
          const lengthPx = hangPx + ty * unit;
          const linkPx = lengthPx / STRING_LINKS;
          const tie = Vec2(toM((tx - centreX) * unit), toM((ty - WORDMARK_H / 2) * unit));

          // Static anchor body at ceiling
          // (it does not move, until the name is drawn up: see "Curtains up")
          const anchorBody = world.createBody({
            type: "kinematic",
            position: Vec2(toM(anchorXPx), 0),
          });

          // While the letter falls the string is slack: only its length holds, and the chain of links is made at
          // the moment it goes taut (see catchLetter below).
          // The string's length: it catches the falling letter, and later keeps the chain from stretching under its weight
          world.createJoint(RopeJoint({
            maxLength: toM(lengthPx),
            localAnchorA: Vec2(0, 0),
            localAnchorB: tie,
            bodyA: anchorBody,
            bodyB: body,
          }));
          strings[`${letter.id}-${n}`] = { topX: anchorXPx, anchor: anchorBody, links: [], lengthPx, linkPx, body, tie };
        });
      }

      // The string catches its letter: from now it is a chain of short links hinged end to end, laid along the line
      // from the ceiling to the tie, which the pointer can pluck
      const catchLetter = (string: (typeof strings)[string]) => {
        const end = string.body.getWorldPoint(string.tie);
        const dx = toPx(end.x) - string.topX, dy = toPx(end.y);
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;
        const turn = Math.atan2(-ux, uy);
        let above: Body = string.anchor;
        for (let i = 0; i < STRING_LINKS; i++) {
          const link = world.createDynamicBody({
            position: Vec2(toM(string.topX + ux * (i + 0.5) * string.linkPx), toM(uy * (i + 0.5) * string.linkPx)),
            angle: turn,
            linearDamping: 0.4,
            angularDamping: 0.6,
          });
          link.createFixture(
            Box(toM(1.5), toM(string.linkPx / 2)),
            { density: 1, friction: 0, filterCategoryBits: CAT_STRING, filterMaskBits: CAT_CURSOR }
          );
          world.createJoint(RevoluteJoint({}, above, link, Vec2(toM(string.topX + ux * i * string.linkPx), toM(uy * i * string.linkPx))));
          string.links.push(link);
          above = link;
        }
        // The last link is hinged to the letter where the chain ends, which is the string's full length from the
        // ceiling. (It used to be hinged at the tie as it stood when the string was caught, a little short of that,
        // which left a dropped letter hanging a few pixels higher than the others.)
        world.createJoint(RevoluteJoint({}, above, string.body, Vec2(toM(string.topX + ux * string.lengthPx), toM(uy * string.lengthPx))));
      };

      // a name that is already hanging has its chains from the first moment. Otherwise each string is slack until
      // its letter has dropped onto it
      if (settled) for (const id of STRINGS) catchLetter(strings[id]);

      // --- The three blocks. Each comes down when its sentence is first lit, from above the window onto the top of
      // the name, leaning a little to one side so that it lands on a corner and then settles on the letters.
      // They are plain bodies like any other ---
      // (on a narrow window the blocks are wide for the name, and have places of their own there)
      const onName = (beside ? ON_NAME : ON_NAME_NARROW).map((at) => at * unit);
      // From Work: the blocks are let go at once from where Work's buttons were, while the pages are still changing,
      // moving the way the page moves but at about a quarter of its speed, so that they come down somewhere in the middle of the
      // window (on the ground, or on the name if it is in the way).
      const waiting = fromWork.current;
      fromWork.current = null;
      const letGo = () => {
        BLOCKS.forEach((block, n) => {
          const at = waiting?.[block.tag];
          if (!at || bodies[block.id]) return;
          const size = elSizes[block.id] || { w: 120, h: 30 };
          const body = world.createDynamicBody({ position: Vec2(toM(at.x), toM(at.y)), linearDamping: 0.3, angularDamping: 0.6 });
          body.createFixture(Box(toM(size.w / 2), toM(size.h / 2)), {
            density: 1.2, friction: 0.7, restitution: 0.1,
            filterCategoryBits: CAT_BLOCK, filterMaskBits: 0x0001 | CAT_BLOCK,
          });
          body.setLinearVelocity(Vec2(toM(cw / 1.5) * 0.28 * (0.8 + Math.random() * 0.4), 0));
          body.setAngularVelocity((Math.random() - 0.5) * 3);
          bodies[block.id] = body;
          dropped.current.add(n);
        });
      };
      letGo();
      const drop = (n: number) => {
        const block = BLOCKS[n];
        if (bodies[block.id]) return;
        const size = elSizes[block.id] || { w: 120, h: 30 };
        // (in the tight row on a narrow window they lean much less, so that one does not come down on the next)
        const lean = (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.14) * (beside ? 1 : 0.15);
        const body = world.createDynamicBody({
          // from above the window, over the letters it is to lie on: the first (Artist) on the E and the first F,
          // the second over the two Fs (far enough left to catch the end of the first as it lands), the third over
          // the I and the N
          position: Vec2(toM(startX + onName[n]), toM(-size.h)),
          angle: lean,
          linearDamping: 0.3,
          angularDamping: 0.6,
        });
        body.createFixture(Box(toM(size.w / 2), toM(size.h / 2)), {
          density: 1.2, friction: 0.7, restitution: 0.1,
          filterCategoryBits: CAT_BLOCK, filterMaskBits: 0x0001 | CAT_BLOCK,
        });
        bodies[block.id] = body;
        const el = elRefs.current[block.id];
        if (el) el.style.visibility = "visible";
      };
      dropRef.current = drop;
      // after the window changes size the scene is made again: the blocks already down come down again
      dropped.current.forEach(drop);

      // --- The red block: a small square of its own that falls to the ground and stays there. It gets about by
      // hopping, a very small jump to the left or to the right, when it is told to (the event "home-hop" with -1 or
      // 1, which the left and right arrow keys send). It only hops off something it is standing on. It is a body like the blocks, free to
      // tilt and tumble, and no side of it is its top: a hop is up and across the window, whichever way it lies ---
      // It begins as the dot of the name: a square as thick as the letters' bars, on the line the letters stand on,
      // between the second F and the I. It stays there, in the air, until the letters swinging in knock it, and then
      // it is let go and falls. (Once it has been on the ground it is found there again, where it was.)
      const hopPx = 3 * unit;
      const asDot = hopperAt === null;
      const hopper = world.createDynamicBody({
        position: asDot
          ? Vec2(toM(startX + DOT[0] * unit), toM(hangPx + DOT[1] * unit))
          : Vec2(toM(Math.max(hopPx, Math.min(cw - hopPx, hopperAt! * cw))), toM(floorY - hopPx / 2)),
        gravityScale: asDot ? 0 : 1,
        linearDamping: 0.3,
        angularDamping: 0.6,
      });
      hopper.createFixture(Box(toM(hopPx / 2), toM(hopPx / 2)), { density: 2.4, friction: 0.6, restitution: 0.1 });
      bodies.hopper = hopper;
      const dislodge = () => hopper.setGravityScale(1);
      // the first letter to reach it (the I, swinging in from the right) knocks it out
      if (asDot) world.on("begin-contact", (contact) => {
        if (contact.getFixtureA().getBody() === hopper || contact.getFixtureB().getBody() === hopper) dislodge();
      });
      const dotMade = performance.now();
      // For looking at a story: with ?story in the address the scene goes straight to "Story time" (the name is
      // drawn up, the six blocks come down) and then tells the first story by itself
      let autoTell = new URLSearchParams(window.location.search).has("story");
      const hopperEl = hopperElRef.current;
      if (hopperEl) { hopperEl.style.width = `${hopPx}px`; hopperEl.style.height = `${hopPx}px`; }
      // The red block speaks once a visitor has had a hand in it: when it has been picked up or made to hop at least
      // once and then goes down through the opening, it comes back, lands, and says its warning.
      const bubbleEl = bubbleElRef.current;
      let touched = false, wentDown = 0, toSay = false, saidUntil = 0;
      // The story being told: which one, which line, and when that line was put up
      let telling: { story: number; line: number; at: number } | null = null;
      const heard = new Set<number>();
      const antsEl = antsElRef.current, antEls = antsEl ? [...antsEl.querySelectorAll("circle")] : [];
      const antAt = antEls.map(() => ({ x: 0, y: 0, set: false }));
      let antsMode: "routes" | "circle" | null = null, antsSince = 0;
      const say = (now: number) => {
        if (!telling) return;
        const line = STORIES[telling.story]![telling.line];
        telling.at = now;
        if (bubbleEl) bubbleEl.textContent = line.say;
        saidUntil = now + lineMs(line.say) + 400;
        if ((line.ants ?? null) !== antsMode) { antsMode = line.ants ?? null; antsSince = now; }
        if (line.card) dropCard();
      };
      const tell = (story: number, now: number) => {
        if (!STORIES[story]) return false;
        telling = { story, line: 0, at: now };
        say(now);
        return true;
      };
      const stopTelling = () => { telling = null; antsMode = null; saidUntil = 0; };
      // a click on what is being said moves on to the next line
      const onBubble = () => { if (telling) telling.at = -1e9; };
      bubbleEl?.addEventListener("click", onBubble);
      // the stage for the colony: the clear band above the ground, under the name (and under the text on a phone)
      const midY = floorY - (beside ? 190 : 118), x0 = beside ? startX : cw * 0.14, x1 = beside ? startX + nameW : cw * 0.86;
      const cx = (x0 + x1) / 2, radius = beside ? 52 : 34;
      const cardEl = cardElRef.current;
      const dropCard = () => {
        if (!cardEl || bodies.card) return;
        const w = cardEl.offsetWidth, h = cardEl.offsetHeight;
        elSizes.card = { w, h };
        const body = world.createDynamicBody({
          // (from under the raised name, as the six blocks came, over the middle of the colony's circle)
          position: Vec2(toM(cx), toM(hangPx - (raisedAt === null ? 0 : raiseBy) + WORDMARK_H * unit + h / 2 + 8)),
          angle: (Math.random() - 0.5) * 0.5, linearDamping: 0.3, angularDamping: 0.6,
        });
        body.createFixture(Box(toM(w / 2), toM(h / 2)), { density: 0.9, friction: 0.6, restitution: 0.1 });
        bodies.card = body;
        cardEl.style.visibility = "visible";
      };
      // Curtains up: the second time, the strings are drawn up through the ceiling, one letter after another from
      // the L, until the name hangs just under the top of the window. (Going up one at a time, the letters tip the
      // blocks off their tops.)
      let raisedAt: number | null = null;
      const raiseBy = Math.max(0, hangPx - (beside ? 70 : 62));
      // Each letter's block drops from under it a moment after the letter has come to the top
      const askAt = (n: number) => n * RAISE_STEP_MS + (raiseBy / RAISE_SPEED) * 1000 + 250;
      const ask = (n: number) => {
        const id = ASKED[n], size = elSizes[id], letter = LETTERS[n];
        const at = Vec2(toM(startX + ((letter.left + letter.right) / 2) * unit), toM(hangPx - raiseBy + WORDMARK_H * unit + size.w / 2 + 6));
        // (standing on end, as the letter above it stands)
        const turn = (n % 2 ? 1 : -1) * Math.PI / 2;
        if (bodies[id]) {
          // (one that went down through the opening comes back the same way)
          bodies[id].setTransform(at, turn);
          bodies[id].setLinearVelocity(Vec2(0, 0));
          bodies[id].setAngularVelocity(0);
          return;
        }
        const body = world.createDynamicBody({ position: at, angle: turn, linearDamping: 0.3, angularDamping: 0.6 });
        body.createFixture(Box(toM(size.w / 2), toM(size.h / 2)), { density: 1, friction: 0.6, restitution: 0.1 });
        body.setAngularVelocity((Math.random() - 0.5) * 1.5);
        bodies[id] = body;
        cameIn.add(body);
        const el = elRefs.current[id];
        if (el) el.style.visibility = "visible";
      };
      // where the red block comes back in: above the left margin of the page, where the logo and the footer begin
      const marginX = (document.querySelector("[data-site-nav] a")?.getBoundingClientRect().left ?? 24) + hopPx / 2;
      const onHop = (e: Event) => {
        let standing = false;
        for (let c = hopper.getContactList(); c; c = c.next) if (c.contact.isTouching()) standing = true;
        if (!standing) return;
        touched = true;
        hopper.setLinearVelocity(Vec2((e as CustomEvent<number>).detail * 3.2, -3.6));
      };
      window.addEventListener("home-hop", onHop);
      // the left and right arrow keys are what say it
      const onKey = (e: KeyboardEvent) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        window.dispatchEvent(new CustomEvent("home-hop", { detail: e.key === "ArrowLeft" ? -1 : 1 }));
      };
      window.addEventListener("keydown", onKey);

      // --- The pointer. It is a hand (the cursor itself, see the stylesheet): open, closed while the button or a
      // finger is down, and pointing over a link. Passing by, it touches only the strings, which swing. Held down on
      // a letter, a block or the red block, it has hold of it and carries it until it lets go ---
      const cursorSizePx = 12;
      const cursorBody = world.createBody({
        type: "kinematic",
        position: Vec2(toM(-100), toM(-100)),
      });
      cursorBody.createFixture(
        Box(toM(cursorSizePx / 2), toM(cursorSizePx / 2)),
        { density: 0, friction: 0, restitution: 0.15, filterCategoryBits: CAT_CURSOR, filterMaskBits: CAT_STRING }
      );

      const scene = containerRef.current!;
      const hand = world.createBody();
      let hold: InstanceType<typeof MouseJoint> | null = null;
      // where the hold began and whether the hand has moved since (a hold that moved is not a click on a link)
      let heldFrom: { x: number; y: number } | null = null;
      let carried = false;
      const place = (e: PointerEvent) => {
        const rect = scene.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
      };
      const bodyAt = (x: number, y: number) => {
        // the body under the hand, or failing that one within a few pixels of it
        for (const [dx, dy] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]]) {
          const point = Vec2(toM(x + dx), toM(y + dy));
          for (const id in bodies) for (let f = bodies[id].getFixtureList(); f; f = f.getNext()) if (f.testPoint(point)) return bodies[id];
        }
        return null;
      };
      const onDown = (e: PointerEvent) => {
        if (e.button !== 0 || !(e.target instanceof Node) || !scene.contains(e.target)) return;
        const at = place(e);
        heldFrom = at;
        carried = false;
        document.documentElement.dataset.holding = "";
        const body = bodyAt(at.x, at.y);
        if (!body) return;
        if (body === hopper) { dislodge(); touched = true; }
        body.setAwake(true);
        hold = world.createJoint(MouseJoint({ maxForce: 600 * body.getMass(), frequencyHz: 6, dampingRatio: 0.9 }, hand, body, Vec2(toM(at.x), toM(at.y))));
      };
      const onMove = (e: PointerEvent) => {
        if (!heldFrom) return;
        const at = place(e);
        if (Math.hypot(at.x - heldFrom.x, at.y - heldFrom.y) > 6) carried = true;
        hold?.setTarget(Vec2(toM(at.x), toM(at.y)));
      };
      const onUp = () => {
        if (hold) world.destroyJoint(hold);
        hold = null;
        heldFrom = null;
        delete document.documentElement.dataset.holding;
      };
      // with a body in the hand, the press does not also start a selection of the text or a drag of the link
      const onPress = (e: MouseEvent) => { if (hold) e.preventDefault(); };
      // a block that was carried is not also opened when it is let go
      const onClick = (e: MouseEvent) => {
        if (!carried) return;
        carried = false;
        e.preventDefault();
        e.stopPropagation();
      };
      window.addEventListener("pointerdown", onDown);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
      window.addEventListener("mousedown", onPress);
      window.addEventListener("click", onClick, true);

      // Animation loop
      const timeStep = 1 / 60;
      let lastTime = performance.now();
      let accumulator = 0;
      let cursorWasOffscreen = true;

      const animate = (now: number) => {
        const frameDelta = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;
        accumulator += frameDelta;

        // Move cursor body
        if (mousePos.current) {
          const targetPos = Vec2(toM(mousePos.current.x), toM(mousePos.current.y));
          if (cursorWasOffscreen) {
            cursorBody.setPosition(targetPos);
            cursorBody.setLinearVelocity(Vec2(0, 0));
            cursorWasOffscreen = false;
          } else {
            const curPos = cursorBody.getPosition();
            cursorBody.setLinearVelocity(Vec2(
              (targetPos.x - curPos.x) / timeStep,
              (targetPos.y - curPos.y) / timeStep,
            ));
          }
        } else {
          cursorBody.setLinearVelocity(Vec2(0, 0));
          cursorBody.setPosition(Vec2(toM(-100), toM(-100)));
          cursorWasOffscreen = true;
        }

        // Fixed timestep physics
        while (accumulator >= timeStep) {
          world.step(timeStep, 12, 10);
          accumulator -= timeStep;
        }

        // Kept in: the pointer can press a body into a wall with any force, which a wall alone does not withstand.
        // So a letter or block that has come in is never left with its middle outside the window: it is put back on
        // the edge it was forced over, and loses the speed that was carrying it out.
        for (const id in bodies) {
          const body = bodies[id];
          const at = body.getPosition();
          const x = toPx(at.x), y = toPx(at.y);
          // (the opening is the one way down through the ground)
          const inside = x > 0 && x < cw && y > 0 && (y < floorY || Math.abs(x - funnelX) < mouth);
          if (!cameIn.has(body)) { if (inside) cameIn.add(body); continue; }
          if (inside) continue;
          const v = body.getLinearVelocity();
          body.setPosition(Vec2(toM(Math.max(1, Math.min(cw - 1, x))), toM(Math.max(1, Math.min(floorY - 1, y)))));
          body.setLinearVelocity(Vec2(x <= 0 ? Math.max(0, v.x) : x >= cw ? Math.min(0, v.x) : v.x, y <= 0 ? Math.max(0, v.y) : y >= floorY ? Math.min(0, v.y) : v.y));
        }

        // Sync letters
        for (const letter of LETTERS) {
          const el = elRefs.current[letter.id];
          const body = bodies[letter.id];
          if (!el || !body) continue;

          const size = elSizes[letter.id];
          const pos = body.getPosition();
          const angle = body.getAngle();
          el.style.transform = `translate(${toPx(pos.x) - size.w / 2}px, ${toPx(pos.y) - size.h / 2}px) rotate(${angle}rad)`;
        }

        // Draw each string: one curve from the ceiling through every hinge to its tie on the letter
        for (const id of STRINGS) {
          const string = strings[id];
          const stringEl = stringElRefs.current[id];
          if (!string || !stringEl) continue;

          const end = string.body.getWorldPoint(string.tie);
          const ex = toPx(end.x), ey = toPx(end.y);
          if (!string.links.length) {
            // still falling: the string is slack, and hangs in a loose bow from the ceiling to the letter
            const reach = Math.hypot(ex - string.topX, ey);
            if (reach >= string.lengthPx * 0.996) catchLetter(string);
            else {
              const slack = Math.sqrt(Math.max(0, string.lengthPx ** 2 - reach ** 2)) * 0.55;
              stringEl.setAttribute("d", `M${string.topX.toFixed(1)} 0Q${((string.topX + ex) / 2 + slack * 0.25).toFixed(1)} ${((ey / 2) + slack).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`);
              continue;
            }
          }
          // (from where the string is held, which is the ceiling until the name is drawn up)
          const held = string.anchor.getPosition();
          const pts: [number, number][] = [[toPx(held.x), toPx(held.y)]];
          for (let i = 0; i < string.links.length - 1; i++) {
            const p = string.links[i].getWorldPoint(Vec2(0, toM(string.linkPx / 2)));
            pts.push([toPx(p.x), toPx(p.y)]);
          }
          pts.push([ex, ey]);

          let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
          for (let i = 1; i < pts.length - 1; i++) {
            const mx = (pts[i][0] + pts[i + 1][0]) / 2;
            const my = (pts[i][1] + pts[i + 1][1]) / 2;
            d += `Q${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
          }
          const last = pts[pts.length - 1];
          d += `L${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
          stringEl.setAttribute("d", d);
        }

        // The blocks and the tags
        for (const id of FALLING) {
          const el = elRefs.current[id];
          const body = bodies[id];
          if (!el || !body) continue;

          const size = elSizes[id] || { w: 120, h: 30 };
          // one that has been pushed through the ground, or out past a wall, comes back down from the top
          if (toPx(body.getPosition().y) > ch + footerH + size.w || toPx(body.getPosition().x) < -size.w || toPx(body.getPosition().x) > cw + size.w) {
            // (from where it was first let go: over its place on the name)
            body.setPosition(Vec2(toM(startX + onName[FALLING.indexOf(id)]), toM(-size.h)));
            body.setAngle(0);
            body.setLinearVelocity(Vec2(0, 0));
            body.setAngularVelocity(0);
          }
          const pos = body.getPosition();
          const angle = body.getAngle();
          el.style.transform = `translate(${toPx(pos.x) - size.w / 2}px, ${toPx(pos.y) - size.h / 2}px) rotate(${angle}rad)`;
        }

        // the red block that went down through the opening comes back in from the top as well
        if (toPx(hopper.getPosition().y) > ch + footerH + hopPx) {
          hopper.setPosition(Vec2(toM(marginX), toM(-hopPx)));
          hopper.setLinearVelocity(Vec2(0, 0));
          // (what it was saying is taken down the moment it has gone, and a story being told stops there)
          stopTelling();
          if (touched && ++wentDown <= 2) toSay = true;
        }
        if (toSay && toPx(hopper.getPosition().y) > 0) {
          // (it speaks when it has come down onto something)
          // (the top of the window, which it comes in through, does not count)
          for (let c = hopper.getContactList(); c; c = c.next) {
            const top = c.contact.getFixtureA().getUserData() === "top" || c.contact.getFixtureB().getUserData() === "top";
            if (c.contact.isTouching() && !top && toSay) {
              toSay = false;
              saidUntil = now + SAID_MS;
              if (bubbleEl) bubbleEl.textContent = wentDown === 1 ? WARNING : STORY_TIME;
              if (wentDown === 2) { raisedAt = now; setStory(true); }
            }
          }
        }
        if (autoTell && raisedAt === null && now - dotMade > 3200) { raisedAt = now; setStory(true); }
        if (raisedAt !== null) {
          ASKED.forEach((id, n) => {
            const body = bodies[id];
            if (!body) { if (now - raisedAt! > askAt(n)) ask(n); return; }
            const size = elSizes[id];
            if (toPx(body.getPosition().y) > ch + footerH + size.w) {
              // through the opening: its story is told (if it has one), and it comes back from under its letter, grey
              if (!telling && tell(n, now)) { heard.add(n); elRefs.current[id]?.classList.add(styles.heard); }
              ask(n);
            }
            const el = elRefs.current[id], pos = body.getPosition();
            if (el) el.style.transform = `translate(${toPx(pos.x) - size.w / 2}px, ${toPx(pos.y) - size.h / 2}px) rotate(${body.getAngle()}rad)`;
          });
          LETTERS.forEach((letter, i) => {
            const going = now - raisedAt! > i * RAISE_STEP_MS;
            letter.ties.forEach((_, n) => {
              const anchor = strings[`${letter.id}-${n}`].anchor;
              const up = going && toPx(anchor.getPosition().y) > -raiseBy;
              anchor.setLinearVelocity(Vec2(0, up ? -toM(RAISE_SPEED) : 0));
              if (up) bodies[letter.id].setAwake(true);
            });
          });
        }
        if (telling && now - telling.at > lineMs(STORIES[telling.story]![telling.line].say)) {
          if (++telling.line < STORIES[telling.story]!.length) say(now);
          else { telling = null; antsMode = null; }
        }
        // With ?story in the address the first story is told by itself, once its block has come down
        if (autoTell && raisedAt !== null && now - raisedAt > askAt(ASKED.length - 1) + 2200) {
          autoTell = false;
          if (tell(0, now)) { heard.add(0); elRefs.current[ASKED[0]]?.classList.add(styles.heard); }
        }
        if (antsEl) {
          antsEl.style.opacity = antsMode ? "1" : "0";
          if (antsMode) {
            const age = (now - antsSince) / 1000;
            antEls.forEach((el, k) => {
              const seed = (k * 0.618034) % 1;
              let tx: number, ty: number;
              if (antsMode === "routes") {
                // to and fro between two stops, on routes that start out all over the place and draw together
                const u = Math.abs(((now * (0.00009 + seed * 0.00006) + seed * 2) % 2) - 1);
                const spread = 0.18 + 0.82 * Math.exp(-age / 2.6);
                tx = x0 + (x1 - x0) * u;
                ty = midY + Math.sin(u * Math.PI * (2 + (k % 3)) + k) * (beside ? 62 : 40) * spread * (0.4 + seed);
              } else {
                // round and round, each close behind the next
                const turn = seed * Math.PI * 2 + now * 0.0021;
                tx = cx + Math.cos(turn) * (radius + ((k % 5) - 2) * 1.6);
                ty = midY + Math.sin(turn) * (radius + ((k % 5) - 2) * 1.6);
              }
              const at = antAt[k];
              if (!at.set) { at.x = tx; at.y = ty; at.set = true; }
              at.x += (tx - at.x) * 0.07; at.y += (ty - at.y) * 0.07;
              el.setAttribute("cx", at.x.toFixed(1)); el.setAttribute("cy", at.y.toFixed(1));
            });
          } else antAt.forEach((at) => { at.set = false; });
        }
        if (cardEl && bodies.card) {
          const body = bodies.card, size = elSizes.card, pos = body.getPosition();
          if (toPx(pos.y) > ch + footerH + size.h) { body.setTransform(Vec2(toM(cx), toM(hangPx - raiseBy + WORDMARK_H * unit + size.h / 2 + 8)), 0); body.setLinearVelocity(Vec2(0, 0)); }
          cardEl.style.transform = `translate(${toPx(pos.x) - size.w / 2}px, ${toPx(pos.y) - size.h / 2}px) rotate(${body.getAngle()}rad)`;
        }
        if (bubbleEl) {
          // (while a story is told, what is said answers a click: it moves on)
          bubbleEl.style.pointerEvents = telling ? "auto" : "none";
          const saying = now < saidUntil;
          bubbleEl.style.opacity = saying ? "1" : "0";
          if (saying) {
            // over the block, kept inside the window, with its tail pointing down at the block
            const at = hopper.getPosition(), bw = bubbleEl.offsetWidth, bh = bubbleEl.offsetHeight;
            const left = Math.max(8, Math.min(cw - bw - 8, toPx(at.x) - bw / 2));
            bubbleEl.style.transform = `translate(${left}px, ${toPx(at.y) - hopPx * 0.75 - 12 - bh}px)`;
            bubbleEl.style.setProperty("--tail", `${Math.max(12, Math.min(bw - 12, toPx(at.x) - left))}px`);
          }
        }
        const hopAt = hopper.getPosition();
        // (if no letter has reached it in a while, it lets go by itself)
        if (hopper.getGravityScale() === 0 && now - dotMade > 2600) { hopper.setAwake(true); dislodge(); }
        // (remembered only once it has been knocked out of the name)
        if (hopper.getGravityScale() > 0) hopperAt = toPx(hopAt.x) / cw;
        if (hopperEl) hopperEl.style.transform = `translate(${toPx(hopAt.x) - hopPx / 2}px, ${toPx(hopAt.y) - hopPx / 2}px) rotate(${hopper.getAngle()}rad)`;

        animId = requestAnimationFrame(animate);
      };
      animId = requestAnimationFrame(animate);

      cleanupRef.current = () => {
        cancelAnimationFrame(animId);
        window.removeEventListener("home-hop", onHop);
        window.removeEventListener("keydown", onKey);
        bubbleEl?.removeEventListener("click", onBubble);
        if (footerEl) delete footerEl.dataset.open;
        window.removeEventListener("pointerdown", onDown);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        window.removeEventListener("mousedown", onPress);
        window.removeEventListener("click", onClick, true);
        delete document.documentElement.dataset.holding;
      };
    });

    return () => {
      cancelled = true;
      if (cleanupRef.current) {
        cleanupRef.current();
        cleanupRef.current = null;
      }
    };
  }, [containerSize]);

  return (
    <div ref={containerRef} className={styles.container} data-home-scene>
      {/* The scene told in words, in the order it happens, for a reader who cannot see it (a screen reader, or a
          program reading the page). It is all here at once: nothing in it waits for the scene. The telling runs on
          between the three sentences below, and its links are the ones such a reader uses (the falling blocks are
          the same links for the eye and the pointer). */}
      <h1 className="sr-only">Leffin</h1>
      <p className="sr-only">
        The page is one scene that fills the window and does not scroll. The name Leffin hangs in the middle of it on
        thin strings, one letter to a string. The letters start a little up and out to the sides, drop onto their
        strings, swing in together and settle. Beside the name are three sentences about him.
      </p>
      {/* Under the hanging name: the three sentences, always there. The one whose block is lit turns red and the
          other two step back. They are not bodies, the letters and blocks pass over them */}
      <div ref={underRef} className={styles.under}>
        {BLOCKS.map((block, i) => (
          <Fragment key={block.tag}>
            <p className="sr-only">
              {TOLD[i][0]}
              <Link
                href={workPath(block.tag)}
                onFocus={() => { setLit(i); setHeld(true); }}
                onBlur={() => setHeld(false)}
              >
                {block.word}
              </Link>
              {TOLD[i][1]}
            </p>
            {/* pointing at a sentence lights it and its block, and holds it for as long as the pointer stays */}
            <p
              ref={(el) => { saysRefs.current[i] = el; }}
              className={`${styles.says} ${lit === null ? (story ? styles.dim : "") : i === lit ? styles.saysLit : styles.dim}`}
              onMouseEnter={() => { setLit(i); setHeld(true); }}
              onMouseLeave={() => setHeld(false)}
            >
              {block.says}
            </p>
          </Fragment>
        ))}
        <p className="sr-only">
          After that the three sentences take turns in red, each with its block. Pointing at a block holds its
          sentence in red. A click on a block opens that part of his work, and the block travels to the top of the
          Work page and becomes its button there. The letters and the blocks are solid. The pointer is an open hand. Held
          down, it closes, and a letter or a block under it is picked up and carried until it is let go. Passing over
          a string, the hand sets it swinging. Over a link the hand points. The letters and blocks knock into each
          other and stay inside the window. A small red square begins as a dot in the name,
          between the second F and the I. The letters knock it out as they swing in, and it falls to the ground.
          The left and right arrow keys make it hop that way. The ground is open in one place. A block, or the red
          square, that falls through the opening comes back in from the top. The first time a visitor drops the red
          square through the opening, it comes back down and says &ldquo;{WARNING}&rdquo; The second time
          it says &ldquo;{STORY_TIME}&rdquo; and the letters of the name are drawn up on their strings, one after
          another from the L, to hang near the top of the window. Then six blocks, each the size of a letter, drop
          from under the six letters and come to lie on the ground ({TOPICS.map((t) => t.join(" ")).join(", ")}).
          Dropping one of those blocks through the opening makes the red square tell that part of his story, a line
          at a time. The first, IIT Bombay life, goes &ldquo;{STORIES[0]!.map((line) => line.say).join(" ")}&rdquo;
          As it is told, small dots walk routes across the window and then go round in a circle, and a card for the
          project falls in, which is a link to it. From then on the three sentences are grey
          and no longer take turns. One turns red only while the pointer is on it or on its block. Coming here from the Work page, the
          three blocks are let go from where Work's three buttons were, and come down in the middle of the window. Coming back to this
          page, the name is already hanging and sways with the move.
        </p>
      </div>
      {/* Strings: one curve each, redrawn from the chain each frame */}
      <svg className={styles.threads} aria-hidden="true">
        <path ref={shaftElRef} className={styles.shaft} />
        {/* the colony of the first story: small dots, moved each frame */}
        <g ref={antsElRef} className={styles.ants}>
          {Array.from({ length: ANTS }, (_, i) => <circle key={i} r="1.7" />)}
        </g>
        {STRINGS.map((id) => (
          <path
            key={`string-${id}`}
            ref={(el) => { stringElRefs.current[id] = el; }}
            className={styles.thread}
          />
        ))}
      </svg>
      {LETTERS.map((letter) => (
        <div
          key={letter.id}
          ref={(el) => { elRefs.current[letter.id] = el; }}
          className={styles.letter}
        >
          <svg
            viewBox={`${letter.left} 0 ${letter.right - letter.left} ${WORDMARK_H}`}
            width="100%"
            height="100%"
            aria-hidden="true"
          >
            {letter.bars.map(([x, y, bw, bh, deg], i) => (
              <rect
                key={i}
                x={x}
                y={y}
                width={bw}
                height={bh}
                transform={deg ? `rotate(${deg} ${x + bw / 2} ${y + bh / 2})` : undefined}
              />
            ))}
          </svg>
        </div>
      ))}
      {BLOCKS.map((block, i) => (
        <Link
          key={block.id}
          href={workPath(block.tag)}
          data-door={block.tag}
          draggable={false}
          ref={(el) => { elRefs.current[block.id] = el; }}
          className={`${styles.block} ${lit === null ? "" : i === lit ? styles.blockLit : styles.dim}`}
          onMouseEnter={() => { setLit(i); setHeld(true); }}
          onMouseLeave={() => setHeld(false)}
          // the keyboard and screen readers use the same link in the telling above, which lights this block
          aria-hidden="true"
          tabIndex={-1}
        >
          {block.word}.
        </Link>
      ))}
      <div ref={nameBoxRef} className={styles.box} />
      <div ref={textBoxRef} className={styles.box} />
      {/* the project card a story lets fall: a link to the project, and a body like the rest */}
      <Link ref={cardElRef} href={CARD.href} className={styles.card} draggable={false} aria-hidden="true" tabIndex={-1}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={CARD.picture} alt="" draggable={false} />
        <span>{CARD.name}</span>
      </Link>
      {TOPICS.map(([first, second], i) => (
        <div key={ASKED[i]} ref={(el) => { elRefs.current[ASKED[i]] = el; }} className={styles.question} aria-hidden="true">
          {first}<br />{second}
        </div>
      ))}
      <div ref={hopperElRef} className={styles.hopper} />
      {/* what the red block says (its place is set from the block each frame) */}
      <div ref={bubbleElRef} className={styles.bubble} aria-hidden="true">{WARNING}</div>
    </div>
  );
}
