"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Body } from "planck";
import aboutData from "@/content/about.json";
import { GROUPS, workPath } from "@/data/groups";
import styles from "./HomeHang.module.css";

/*
 * The home page as one scene of bodies, the whole window, with the footer's top edge as the ground. It does not scroll.
 * The letters of the name come in like a Newton's cradle: the two Fs fall from above and are caught by their strings,
 * and the others are let go with their strings pulled out to either side and swing down into the middle (each string
 * is a chain of short links the pointer can pluck). Three sentences stand beside the name, one under another. They take turns being lit,
 * and the first time a sentence is lit its block (Designer, Engineer, Artist) falls from above onto the text, each one
 * partly on top of the one before. The lit block and its sentence are red, and the rest step back.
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
// How each letter comes in. The two Fs in the middle are dropped from above and caught. The others start with
// their strings pulled out straight, like the end balls of a Newton's cradle let go: the hour on a clock face their
// string points to from where it is tied at the top (9 is straight out to the left, 3 to the right, 10 and 2 up and out).
// They swing down from both sides and strike the middle.
const START_HOUR: Record<string, number> = { L: 10, E: 9, I: 3, N: 2 };
// Each string is a chain of this many short links
const STRING_LINKS = 10;
// Collision groups: a string is only touched by the cursor
const CAT_CURSOR = 0x0002;
const CAT_STRING = 0x0004;
// The three sentences together are a ledge that only the blocks land on (the letters swing past it)
const CAT_BLOCK = 0x0100;
const CAT_LEDGE = 0x0010;

// The three blocks, in the order Work has its groups, with the sentence each one brings up
const SAYS: Record<string, string> = { Design: aboutData.summaryDesign, Engineering: aboutData.summaryCorp, Art: aboutData.summaryArt };
const BLOCKS = GROUPS.map((g) => ({ tag: g.tag, id: `b_${g.tag}`, word: g.word, says: SAYS[g.tag] }));
const FALLING = BLOCKS.map((b) => b.id);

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
const BLOCK_PX = 20;
/** where the middle of the hanging name is, as a share of the height: a little above the middle of the window */
const NAME_MIDDLE = 0.46;

// Whether the scene has been made before since the site was loaded. The first time, the name comes in (the Fs
// dropped, the others swinging down). After that (coming back from Work or the CV, or after the window changes
// size) the name is already hanging, and only sways from the page's sideways move.
let madeBefore = false;

export default function HomeHang() {
  const underRef = useRef<HTMLDivElement>(null);
  // For looking at the layout: with ?boxes in the address the box of the hanging name (where it comes to rest) and
  // the box of the three sentences (the ledge the blocks land on) are drawn
  const nameBoxRef = useRef<HTMLDivElement>(null);
  const textBoxRef = useRef<HTMLDivElement>(null);
  // the block that is lit (null until they have landed), and whether the pointer is holding one lit
  const [lit, setLit] = useState<number | null>(null);
  const [held, setHeld] = useState(false);
  const landed = useRef(false);
  // the name was already hanging when this page was opened, so there is no entrance to wait for
  const hanging = useRef(madeBefore);
  useEffect(() => {
    if (held) return;
    // a rest with none lit, then each block in turn, then the rest again
    const timer = setTimeout(() => setLit((n) => (n === null ? 0 : n + 1 < BLOCKS.length ? n + 1 : null)), lit === null ? (landed.current ? REST_MS : hanging.current ? 1100 : LANDED_MS) : TURN_MS);
    landed.current = true;
    return () => clearTimeout(timer);
  }, [lit, held]);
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
  const cursorElRef = useRef<HTMLDivElement>(null);
  const elRefs = useRef<Record<string, HTMLElement | null>>({});
  const stringElRefs = useRef<Record<string, SVGPathElement | null>>({});
  const cleanupRef = useRef<(() => void) | null>(null);
  const mousePos = useRef<{ x: number; y: number } | null>(null);
  const [containerSize, setContainerSize] = useState({ w: 0, h: 0 });

  // The scene fills the window down to the footer, so the page does not scroll
  useEffect(() => {
    const el = containerRef.current, footer = document.querySelector("footer");
    if (!el || !footer) return;
    const fit = () => { el.style.height = `${Math.max(320, window.innerHeight - footer.offsetHeight)}px`; };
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

      const { World, Vec2, Box, RevoluteJoint, RopeJoint } = planck;
      const cw = containerSize.w;
      const ch = containerSize.h;

      // One wordmark unit in pixels: letters are 90px tall on desktop, about 30px on a phone
      // On a wide window the name hangs left of the middle and the three sentences stand to its right. On a narrow
      // one (a phone) the name is in the middle, drawn larger for the window's width, and the sentences are under it.
      const beside = cw >= 760;
      const unit = beside ? Math.max(2, Math.min(cw * 0.0056, 6)) : Math.min(6, cw * 0.0105);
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
      wall("ground", -THICK, floorY, cw + THICK, floorY + THICK);
      wall("left", -THICK, -ch, 0, floorY);
      wall("right", cw, -ch, cw + THICK, floorY);
      wall("top", -THICK, -THICK, cw + THICK, 0);
      world.on("pre-solve", (contact) => {
        const a = contact.getFixtureA(), b = contact.getFixtureB();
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
      // higher, and the text stays where it would be under the name on full-length strings)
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
        under.style.width = beside ? "" : `${Math.min(cw * 0.88, 440)}px`;
        const underW = under.offsetWidth;
        if (beside) startX = (cw - nameW - between - underW) / 2;
        under.style.left = `${beside ? startX + nameW + between : (cw - underW) / 2}px`;
        under.style.top = `${beside ? hangPx + (WORDMARK_H * unit - under.offsetHeight) / 2 : fullHangPx + WORDMARK_H * unit + blockH + Math.max(18, ch * 0.04)}px`;
      }

      // The text is what the blocks land on: one ledge, a body that does not move, from the top of the first line to
      // the foot of the last, and exactly as wide as the words. (A sentence's own box is wider than its two lines,
      // which left the blocks lying on nothing past the end of the text, so the lines themselves are measured.)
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
        world.createBody({ type: "static", position: Vec2(toM((left + right) / 2), toM((top + bottom) / 2)) })
          .createFixture(Box(toM((right - left) / 2), toM((bottom - top) / 2)), { friction: 0.8, filterCategoryBits: CAT_LEDGE, filterMaskBits: CAT_BLOCK });
      }
      const textLeft = lines.length ? Math.min(...lines.map((l) => l.x)) : cw / 2;
      const textRight = lines.length ? Math.max(...lines.map((l) => l.x + l.w)) : cw / 2 + 300;

      // The name is already hanging if the scene has been made before. Arriving by the page's sideways slide, the
      // letters are carried on by it and sway: to the right when the page came in from the left (back from Work or
      // the CV), to the left otherwise. With no slide (the window changed size) they hang still.
      const settled = madeBefore;
      madeBefore = true;
      const html = document.documentElement.dataset;
      const sway = !settled || html.vt !== "page" ? 0 : html.vtDir === "back" ? 1 : -1;

      const bodies: Record<string, Body> = {};
      // Per string: the ceiling point and its body, the links from top to bottom (none until the string has caught its
      // letter), the string's length and its links', and the tie (local to the letter)
      const strings: Record<string, { topX: number; anchor: Body; links: Body[]; lengthPx: number; linkPx: number; body: Body; tie: ReturnType<typeof Vec2> }> = {};

      for (const letter of LETTERS) {
        const size = elSizes[letter.id];
        const centreX = (letter.left + letter.right) / 2;

        // Letter body, one box per bar.
        const hour = START_HOUR[letter.id];
        const tieLocal = (t: [number, number]) => [(t[0] - centreX) * unit, (t[1] - WORDMARK_H / 2) * unit];
        let place;
        if (settled) {
          // already hanging, where it comes to rest
          place = { position: Vec2(toM(startX + centreX * unit), toM(hangPx + size.h / 2)), angle: 0, angularVelocity: 0 };
        } else if (hour === undefined) {
          // dropped from above: its own height over the window, its own lean and its own spin, until its string
          // goes taut and catches it
          place = {
            position: Vec2(toM(startX + centreX * unit + (Math.random() - 0.5) * unit * 3), toM(-size.h * 0.6 - Math.random() * hangPx * 0.55)),
            angle: (Math.random() - 0.5) * 1.3,
            angularVelocity: (Math.random() - 0.5) * 3.5,
          };
        } else {
          // let go with its string pulled out straight towards that hour. The far end is kept inside the window.
          const [tx, ty] = letter.ties[0];
          const anchorX = startX + tx * unit, length = hangPx + ty * unit;
          let ux = Math.sin((hour * Math.PI) / 6), uy = -Math.cos((hour * Math.PI) / 6);
          const reach = Math.max(30 - anchorX, Math.min(cw - 30 - anchorX, ux * length)) / length;
          if (reach !== ux) { ux = reach; uy = -Math.sqrt(Math.max(0, 1 - ux * ux)); }
          // a letter on one string hangs along its string. One on two strings (the N) keeps upright, as on a trapeze
          const turn = letter.ties.length > 1 ? 0 : Math.atan2(-ux, uy);
          const [lx, ly] = tieLocal(letter.ties[0]);
          const cos = Math.cos(turn), sin = Math.sin(turn);
          place = {
            position: Vec2(toM(anchorX + ux * length - (lx * cos - ly * sin)), toM(uy * length - (lx * sin + ly * cos))),
            angle: turn,
            angularVelocity: 0,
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
            { density: 0.8, friction: 0.3, restitution: 0.2 }
          );
        }
        // a dropped letter gets a small push sideways and down, so that it is swinging when it is caught
        if (settled) body.setLinearVelocity(Vec2(sway * (3 + Math.random() * 2), 0));
        else if (hour === undefined) body.setLinearVelocity(Vec2((Math.random() - 0.5) * 2.5, Math.random() * 6));
        bodies[letter.id] = body;

        letter.ties.forEach(([tx, ty], n) => {
          const anchorXPx = startX + tx * unit;
          const lengthPx = hangPx + ty * unit;
          const linkPx = lengthPx / STRING_LINKS;
          const tie = Vec2(toM((tx - centreX) * unit), toM((ty - WORDMARK_H / 2) * unit));

          // Static anchor body at ceiling
          const anchorBody = world.createBody({
            type: "static",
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

      // a letter that starts with its string pulled out straight has its chain from the first moment
      for (const id of STRINGS) if (settled || START_HOUR[id.split("-")[0]] !== undefined) catchLetter(strings[id]);

      // --- The three blocks. Each comes down when its sentence is first lit, from above the window onto the text,
      // leaning a little to one side so that it lands on a corner and then settles. Each is let go to the right of
      // the one before (the second a little, the third rather more), so that it comes down partly on top of it.
      // They are plain bodies like any other ---
      const drop = (n: number) => {
        const block = BLOCKS[n];
        if (bodies[block.id]) return;
        const size = elSizes[block.id] || { w: 120, h: 30 };
        const lean = (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.14);
        const body = world.createDynamicBody({
          // from above the window. On a narrow window the name hangs over the sentences, so there the block is let go
          // just under the name, clear of the letters
          // (never so far right that it would come down past the end of the text and miss it)
          position: Vec2(toM(Math.min(textRight - size.w * 0.55, textLeft + size.w / 2 + 2 + [0, 0.62, 2.05][n] * size.w)), toM(beside ? -size.h : hangPx + WORDMARK_H * unit + size.h * 0.2)),
          angle: lean,
          linearDamping: 0.3,
          angularDamping: 0.6,
        });
        body.createFixture(Box(toM(size.w / 2), toM(size.h / 2)), {
          density: 1.2, friction: 0.6, restitution: 0.1,
          filterCategoryBits: CAT_BLOCK, filterMaskBits: 0x0001 | CAT_CURSOR | CAT_LEDGE | CAT_BLOCK,
        });
        bodies[block.id] = body;
        const el = elRefs.current[block.id];
        if (el) el.style.visibility = "visible";
      };
      dropRef.current = drop;
      // after the window changes size the scene is made again: the blocks already down come down again
      dropped.current.forEach(drop);

      // --- Cursor body (visible red box, follows mouse via kinematic) ---
      const cursorSizePx = Math.max(12, Math.min(cw * 0.02, 18));
      const cursorBody = world.createBody({
        type: "kinematic",
        position: Vec2(toM(-100), toM(-100)),
      });
      cursorBody.createFixture(
        Box(toM(cursorSizePx / 2), toM(cursorSizePx / 2)),
        { density: 0, friction: 0, restitution: 0.15, filterCategoryBits: CAT_CURSOR }
      );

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
        const cursorEl = cursorElRef.current;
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
          if (cursorEl) {
            cursorEl.style.transform = `translate(${mousePos.current.x - cursorSizePx / 2}px, ${mousePos.current.y - cursorSizePx / 2}px)`;
            cursorEl.style.opacity = "1";
          }
        } else {
          cursorBody.setLinearVelocity(Vec2(0, 0));
          cursorBody.setPosition(Vec2(toM(-100), toM(-100)));
          cursorWasOffscreen = true;
          if (cursorEl) cursorEl.style.opacity = "0";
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
          const inside = x > 0 && x < cw && y > 0 && y < floorY;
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
          const pts: [number, number][] = [[string.topX, 0]];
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
          if (toPx(body.getPosition().y) > ch + size.w || toPx(body.getPosition().x) < -size.w || toPx(body.getPosition().x) > cw + size.w) {
            body.setPosition(Vec2(toM(Math.max(size.w, Math.min(cw - size.w, toPx(body.getPosition().x)))), toM(-size.h * 2)));
            body.setLinearVelocity(Vec2(0, 0));
            body.setAngularVelocity(0);
          }
          const pos = body.getPosition();
          const angle = body.getAngle();
          el.style.transform = `translate(${toPx(pos.x) - size.w / 2}px, ${toPx(pos.y) - size.h / 2}px) rotate(${angle}rad)`;
        }

        animId = requestAnimationFrame(animate);
      };
      animId = requestAnimationFrame(animate);

      cleanupRef.current = () => {
        cancelAnimationFrame(animId);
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
      {/* Under the hanging name: the three sentences, always there. The one whose block is lit turns red and the
          other two step back. They are not bodies, the letters and blocks pass over them */}
      <div ref={underRef} className={styles.under}>
        {BLOCKS.map((block, i) => (
          <p key={block.tag} ref={(el) => { saysRefs.current[i] = el; }} className={`${styles.says} ${lit === null ? "" : i === lit ? styles.saysLit : styles.dim}`}>{block.says}</p>
        ))}
      </div>
      {/* Strings: one curve each, redrawn from the chain each frame */}
      <svg className={styles.threads} aria-hidden="true">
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
          ref={(el) => { elRefs.current[block.id] = el; }}
          className={`${styles.block} ${lit === null ? "" : i === lit ? styles.blockLit : styles.dim}`}
          onMouseEnter={() => { setLit(i); setHeld(true); }}
          onMouseLeave={() => setHeld(false)}
          onFocus={() => { setLit(i); setHeld(true); }}
          onBlur={() => setHeld(false)}
        >
          {block.word}.
        </Link>
      ))}
      <div ref={nameBoxRef} className={styles.box} />
      <div ref={textBoxRef} className={styles.box} />
      <div ref={cursorElRef} className={styles.cursorDot} />
    </div>
  );
}
