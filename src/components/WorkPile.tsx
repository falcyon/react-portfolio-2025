"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import type { Body, Joint } from "planck";
import type { Project } from "@/data/projects";
import { GROUPS, HIDDEN_TAGS, TAG_ORDER } from "@/data/groups";
import CardName from "./CardName";
import ProjectThumb from "./ProjectThumb";
import { openFromStage, whenHalfUp } from "./PageTransitions";
import stage from "./WorkStage.module.css";
import styles from "./WorkPile.module.css";

/*
 * Work, the pile version, at /pile (an earlier design brought back from explore/site-map, compare WorkStage at
 * /stage). Made for a wide screen. One stage the size of the window:
 *   - one block for each tag, and the red square, heaped in the middle on a short shelf that is not drawn
 *   - the projects are small squares on rings around the heap
 *   - a block that is clicked rises out of the heap and hangs by a thread from the top of the stage. Hanging
 *     blocks are the filter: the projects that carry all of them come in close around the heap and grow, the
 *     rest go out to the edge, small and dim
 *   - hovering a square grows it where it is, lifts its picture like a curtain over its name and description,
 *     and brings the project's blocks out of the heap (or off their threads) into it. Leaving sends them back
 * Clicking lifts the picture away and the square grows into the project page (PageTransitions.openFromStage).
 */

const PPM = 40;
const toM = (px: number) => px / PPM;
const toPx = (m: number) => m * PPM;
const THREAD = 46;
const LIFT_MS = 420;
const PAD = 14;
const TAG_GAP = 6;
const AIR = 0.9;
const AIR_SPIN = 2.2;
const AIR_HUNG = 2.6;
const GROWN = 300;                   // a hovered square
const TOP_GAP = 170;                 // each side of the top centre is kept free of squares, for the hanging blocks
const RING_GAP = 14;                 // between neighbours on a ring

const PRESETS: { label: string; group: string | null }[] = [
  { label: "All", group: null },
  ...GROUPS.map((g) => ({ label: g.label, group: g.tag })),
];

type Slot = { tag: string; dx: number; dy: number };
type Hover = { slug: string; slots: Slot[]; tagsH: number; lift: number };
type Hang = { joint: Joint | null; away: boolean; x: number; from: { x: number; y: number; a: number }; t0: number };
type Box = { W: number; H: number; top: number };
type Place = { x: number; y: number; s: number; dim: boolean; wait: number };   // centre and side

/** The stage's fixed points: its centre, the shelf the heap lies on, and the room the heap takes. */
function geometry({ W, H, top }: Box) {
  const cx = W / 2, cy = (top + H) / 2, shelfY = cy + 44, halfW = Math.max(190, W * 0.2);
  return { cx, cy, shelfY, halfW, pile: { l: cx - halfW - 18, r: cx + halfW + 18, t: shelfY - 104, b: shelfY + 14 } };
}

/** n points evenly spaced along an ellipse, leaving the top centre free. Null when squares of side s do not fit. */
function ring(cx: number, cy: number, rx: number, ry: number, n: number, s: number): { x: number; y: number }[] | null {
  if (rx < s / 2 || ry < s / 2) return null;
  if (n === 0) return [];
  const a0 = -Math.PI / 2 + Math.asin(Math.min(1, TOP_GAP / rx)), a1 = 1.5 * Math.PI - Math.asin(Math.min(1, TOP_GAP / rx));
  const N = 720, pts: { x: number; y: number; d: number }[] = [];
  let d = 0;
  for (let i = 0; i <= N; i++) {
    const a = a0 + ((a1 - a0) * i) / N, x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a);
    if (i) d += Math.hypot(x - pts[i - 1].x, y - pts[i - 1].y);
    pts.push({ x, y, d });
  }
  if (d / n < s + RING_GAP) return null;
  const out: { x: number; y: number }[] = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const at = ((i + 0.5) / n) * d;
    while (j < N && pts[j].d < at) j++;
    out.push({ x: pts[j].x, y: pts[j].y });
  }
  return out;
}

/** How many squares of side s a ring holds. */
function holds(rx: number, ry: number, s: number) {
  let n = 0;
  while (n < 80 && ring(0, 0, rx, ry, n + 1, s)) n++;
  return n;
}

/** Where every project's square goes. With a filter, the matching ones ring the heap closely and the rest go to the edge. */
function arrange(box: Box, all: string[], match: Set<string> | null): Map<string, Place> {
  const g = geometry(box), out = new Map<string, Place>();
  const maxRx = box.W / 2 - 24, maxRy = (box.H - box.top) / 2 - 12;                  // to the outer edge of a square
  const minRx = g.halfW + 18 + 14, minRy = Math.max(g.cy - g.pile.t, g.pile.b - g.cy) + 14;   // to its inner edge
  const put = (slugs: string[], pts: { x: number; y: number }[], s: number, dim: boolean) =>
    slugs.forEach((slug, i) => out.set(slug, { x: pts[i].x, y: pts[i].y, s, dim, wait: out.size * 9 }));

  if (!match) {
    // everything, on an outer ring and (when there is room for one) an inner ring
    for (let s = 150; s >= 40; s -= 4) {
      const rxO = maxRx - s / 2, ryO = maxRy - s / 2, rxI = rxO - s - 16, ryI = ryO - s - 16;
      const capO = holds(rxO, ryO, s), capI = rxI - s / 2 >= minRx && ryI - s / 2 >= minRy ? holds(rxI, ryI, s) : 0;
      if (capO + capI < all.length && s > 40) continue;
      const nO = Math.min(all.length, capO, Math.ceil((all.length * capO) / Math.max(1, capO + capI)));
      const nI = Math.min(capI, all.length - nO);
      put(all.slice(0, nO), ring(g.cx, g.cy, rxO, ryO, nO, s) ?? [], s, false);
      put(all.slice(nO, nO + nI), ring(g.cx, g.cy, rxI, ryI, nI, s) ?? [], s, false);
      break;
    }
    return out;
  }

  const inn = all.filter((slug) => match.has(slug)), rest = all.filter((slug) => !match.has(slug));
  // the rest: small, on the outer edge
  let sR = 40;
  for (let s = 92; s >= 40; s -= 4) { if (ring(0, 0, maxRx - s / 2, maxRy - s / 2, rest.length, s)) { sR = s; break; } }
  const restPts = ring(g.cx, g.cy, maxRx - sR / 2, maxRy - sR / 2, rest.length, sR)
    ?? ring(g.cx, g.cy, maxRx - sR / 2, maxRy - sR / 2, rest.length, 0) ?? [];
  // the matching ones: as large as fits, on the tightest ring around the heap that holds them
  const edgeRx = maxRx - (rest.length ? sR + 16 : 0), edgeRy = maxRy - (rest.length ? sR + 16 : 0);
  let done = false;
  for (let s = 176; s >= 40 && !done; s -= 6) {
    for (let k = 0; k < 40 && !done; k++) {
      const rx = minRx + s / 2 + k * 22, ry = minRy + s / 2 + k * 10;
      if (rx + s / 2 > edgeRx || ry + s / 2 > edgeRy) break;
      const pts = ring(g.cx, g.cy, rx, ry, inn.length, s);
      if (pts) { put(inn, pts, s, false); done = true; }
    }
  }
  if (!done) put(inn, ring(g.cx, g.cy, minRx + 20, minRy + 20, inn.length, 0) ?? [], 40, false);
  put(rest, restPts, sR, true);
  return out;
}

export default function WorkPile({ projects }: { projects: Project[] }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const { activeGroup, activeTags } = useMemo(() => {
    const tags = (searchParams.get("tags") ?? "").split(",").filter(Boolean);
    let group = searchParams.get("group");
    if (!group || !GROUPS.some((g) => g.tag === group)) group = tags.find((t) => GROUPS.some((g) => g.tag === t)) ?? null;
    return { activeGroup: group, activeTags: tags.filter((t) => !HIDDEN_TAGS.has(t)) };
  }, [searchParams]);

  const inGroup = useMemo(
    () => (activeGroup ? projects.filter((p) => p.tags.includes(activeGroup)) : projects),
    [projects, activeGroup],
  );
  const allTags = useMemo(() => {
    const counts: Record<string, number> = {};
    inGroup.forEach((p) => p.tags.forEach((t) => { if (!HIDDEN_TAGS.has(t)) counts[t] = (counts[t] || 0) + 1; }));
    const rank = (tag: string) => { const i = TAG_ORDER.indexOf(tag); return i === -1 ? TAG_ORDER.length : i; };
    return Object.entries(counts).sort((a, b) => rank(a[0]) - rank(b[0]) || b[1] - a[1]).map(([tag]) => tag);
  }, [inGroup]);

  const setFilter = useCallback((group: string | null, tags: string[]) => {
    const params = new URLSearchParams(searchParams.toString());
    if (group) params.set("group", group); else params.delete("group");
    if (tags.length) params.set("tags", tags.join(",")); else params.delete("tags");
    const qs = params.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
  }, [searchParams, router, pathname]);

  const layerRef = useRef<HTMLDivElement>(null);
  const ceilingRef = useRef<HTMLDivElement>(null);     // the row of groups: its bottom edge is the top of the stage
  const threadsRef = useRef<SVGSVGElement>(null);
  const youRef = useRef<HTMLDivElement>(null);
  const tagEls = useRef<Map<string, HTMLButtonElement>>(new Map());
  const squareEls = useRef<Map<string, HTMLElement>>(new Map());
  const [hover, setHover] = useState<Hover | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const live = useRef({ activeTags: [] as string[], hover: null as Hover | null });
  live.current.activeTags = activeTags;
  live.current.hover = hover;

  // The stage is the window under the groups. This page has no footer and does not scroll.
  const [box, setBox] = useState<Box | null>(null);
  useEffect(() => {
    const measure = () => setBox({ W: document.documentElement.clientWidth, H: window.innerHeight, top: ceilingRef.current?.getBoundingClientRect().bottom ?? 120 });
    measure();
    window.addEventListener("resize", measure);
    const footer = document.querySelector<HTMLElement>("footer");
    const was = footer?.style.display ?? "";
    if (footer) footer.style.display = "none";
    return () => { window.removeEventListener("resize", measure); if (footer) footer.style.display = was; };
  }, []);

  const places = useMemo(() => {
    if (!box) return new Map<string, Place>();
    const match = activeTags.length ? new Set(inGroup.filter((p) => activeTags.every((t) => p.tags.includes(t))).map((p) => p.slug)) : null;
    return arrange(box, inGroup.map((p) => p.slug), match);
  }, [box, inGroup, activeTags]);

  const tagsKey = allTags.join("|");
  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    let cleanup = () => {};

    import("planck").then(({ World, Vec2, Box: Rect, Edge, DistanceJoint }) => {
      if (cancelled || !layerRef.current) return;
      const tags = tagsKey ? tagsKey.split("|") : [];

      const world = World(Vec2(0, 34));
      const ceilingY = () => (ceilingRef.current?.getBoundingClientRect().bottom ?? 120);
      let g = geometry({ W: document.documentElement.clientWidth, H: window.innerHeight, top: ceilingY() });
      const room = world.createBody();
      const ceiling = world.createBody({ type: "kinematic" });
      const place = () => {
        const W = document.documentElement.clientWidth, H = window.innerHeight;
        g = geometry({ W, H, top: ceilingY() });
        for (let f = room.getFixtureList(); f; ) { const n = f.getNext(); room.destroyFixture(f); f = n; }
        // the shelf, with a low wall at each end so the heap stays together
        room.createFixture(Edge(Vec2(toM(g.cx - g.halfW), toM(g.shelfY)), Vec2(toM(g.cx + g.halfW), toM(g.shelfY))), { friction: 0.7 });
        for (const x of [g.cx - g.halfW, g.cx + g.halfW]) room.createFixture(Edge(Vec2(toM(x), toM(g.shelfY - 70)), Vec2(toM(x), toM(g.shelfY))), { friction: 0.2 });
        for (let f = ceiling.getFixtureList(); f; ) { const n = f.getNext(); ceiling.destroyFixture(f); f = n; }
        ceiling.createFixture(Rect(toM(W), toM(10)), { friction: 0.7 });
        ceiling.setPosition(Vec2(0, toM(ceilingY() - 10)));
      };
      place();

      // The blocks, dropped onto the shelf
      const bodies = new Map<string, Body>();
      const sizes = new Map<string, { w: number; h: number }>();
      const homeX = (i: number, w: number) => g.cx - g.halfW + w / 2 + 14 + ((i * 131 + 40) % Math.max(1, g.halfW * 2 - w - 28));
      tags.forEach((tag, i) => {
        const el = tagEls.current.get(tag);
        if (!el) return;
        const w = el.offsetWidth, h = el.offsetHeight;
        sizes.set(tag, { w, h });
        const b = world.createDynamicBody({
          position: Vec2(toM(homeX(i, w)), toM(g.shelfY - 60 - (i % 4) * (h + 8))),
          angle: ((i % 5) - 2) * 0.12,
          linearDamping: AIR, angularDamping: AIR_SPIN,
        });
        b.createFixture(Rect(toM(w / 2), toM(h / 2)), { density: 2.4, friction: 0.7, restitution: 0.02 });
        bodies.set(tag, b);
        el.style.visibility = "visible";
      });
      const solid = (b: Body, on: boolean) => { for (let f = b.getFixtureList(); f; f = f.getNext()) f.setSensor(!on); };

      // The red square: one more body in the heap. It is not a tag and does nothing when clicked.
      const YOU = 20;
      const you = world.createDynamicBody({ position: Vec2(toM(g.cx + 30), toM(g.shelfY - 150)), angle: 0.3, linearDamping: AIR, angularDamping: AIR_SPIN });
      you.createFixture(Rect(toM(YOU / 2), toM(YOU / 2)), { density: 2.4, friction: 0.7, restitution: 0.02 });
      if (youRef.current) youRef.current.style.visibility = "visible";

      const hung = new Map<string, Hang>();      // the filter: blocks hanging from the top (away: in a hovered square for now)
      const flying = new Set<string>();          // blocks in a hovered square
      const homing = new Map<string, number>();  // blocks on their way back to above the heap, and where along the shelf
      const arrived = new Set<string>();
      const threads = new Map<string, SVGLineElement>();
      let last = performance.now();
      const goHome = (tag: string) => {
        const b = bodies.get(tag)!;
        b.setType("kinematic"); b.setLinearVelocity(Vec2(0, 0)); b.setAngularVelocity(0); solid(b, false);
        homing.set(tag, homeX(tags.indexOf(tag) + 3, sizes.get(tag)!.w));
      };

      const frame = (now: number) => {
        const dt = Math.min(0.033, (now - last) / 1000) || 0.016;
        last = now;
        const cy = ceilingY();

        // ── the filter: every tag in the address hangs from the top of the stage, side by side around its centre ──
        const wantHung = live.current.activeTags.filter((t) => bodies.has(t));
        hung.forEach((h, tag) => {
          if (wantHung.includes(tag)) return;
          const b = bodies.get(tag)!;
          if (h.joint) world.destroyJoint(h.joint);
          hung.delete(tag);
          if (flying.has(tag)) return;   // it is in a square: it goes back to the heap when the square is left
          b.setType("dynamic"); b.setLinearDamping(AIR); b.setAngularDamping(AIR_SPIN); solid(b, true); b.setAwake(true);
        });
        for (const tag of wantHung) {
          if (hung.has(tag)) continue;
          homing.delete(tag);
          const b = bodies.get(tag)!, p = b.getPosition();
          const taken = [...hung.values()].map((h) => h.x);
          let x = g.cx;
          for (let k = 1; taken.some((t) => Math.abs(t - x) < 110); k++) x = g.cx + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 125;
          const away = flying.has(tag);
          if (!away) { b.setType("kinematic"); b.setLinearVelocity(Vec2(0, 0)); b.setAngularVelocity(0); solid(b, true); }
          hung.set(tag, { joint: null, away, x, from: { x: toPx(p.x), y: toPx(p.y), a: b.getAngle() }, t0: now });
        }
        hung.forEach((h, tag) => {
          if (h.joint || h.away) return;
          const b = bodies.get(tag)!, size = sizes.get(tag)!;
          const k = Math.min(1, (now - h.t0) / LIFT_MS), e = 1 - Math.pow(1 - k, 3);
          const ty = cy + THREAD + size.h / 2;
          b.setTransform(Vec2(toM(h.from.x + (h.x - h.from.x) * e), toM(h.from.y + (ty - h.from.y) * e)), h.from.a * (1 - e));
          if (k >= 1) {
            b.setType("dynamic"); b.setLinearDamping(AIR_HUNG); b.setAngularDamping(AIR_HUNG * 2);
            h.joint = world.createJoint(DistanceJoint({ frequencyHz: 0, dampingRatio: 0 }, ceiling, b,
              Vec2(toM(h.x), toM(cy)), b.getWorldPoint(Vec2(0, -toM(size.h / 2)))));
            b.applyLinearImpulse(Vec2(b.getMass() * (Math.random() < 0.5 ? -6 : 6), 0), b.getWorldCenter(), true);   // a kick, so it swings before it settles
          }
        });

        // ── the hovered square: its blocks fly to their places under the description ──
        const hov = live.current.hover;
        const sq = hov ? squareEls.current.get(hov.slug)?.getBoundingClientRect() : null;
        const ease = 1 - Math.exp(-dt * 9);
        if (hov && sq) {
          for (const slot of hov.slots) {
            const b = bodies.get(slot.tag);
            if (!b) continue;
            if (!flying.has(slot.tag)) {
              flying.add(slot.tag); homing.delete(slot.tag);
              const h = hung.get(slot.tag);
              if (h) { if (h.joint) world.destroyJoint(h.joint); h.joint = null; h.away = true; }
              b.setType("kinematic"); b.setLinearVelocity(Vec2(0, 0)); b.setAngularVelocity(0); solid(b, false);
            }
            const size = sizes.get(slot.tag)!, p = b.getPosition();
            const tx = sq.left + slot.dx + size.w / 2, ty = sq.bottom - slot.dy + size.h / 2;
            b.setTransform(Vec2(p.x + (toM(tx) - p.x) * ease, p.y + (toM(ty) - p.y) * ease), b.getAngle() * (1 - ease));
            if (Math.hypot(toPx(p.x) - tx, toPx(p.y) - ty) < 14) arrived.add(slot.tag);
          }
        }
        // and are let go when it is left: a filter block goes back up its thread, the others back over the heap
        flying.forEach((tag) => {
          if (hov && sq && hov.slots.some((s) => s.tag === tag)) return;
          flying.delete(tag); arrived.delete(tag);
          const b = bodies.get(tag)!, p = b.getPosition(), h = hung.get(tag);
          if (h) { solid(b, true); h.away = false; h.from = { x: toPx(p.x), y: toPx(p.y), a: b.getAngle() }; h.t0 = now; return; }
          goHome(tag);
        });
        // a block that has slipped off the shelf goes back too
        bodies.forEach((b, tag) => {
          if (toPx(b.getPosition().y) > g.shelfY + 60 && !hung.has(tag) && !flying.has(tag) && !homing.has(tag)) goHome(tag);
        });
        if (toPx(you.getPosition().y) > g.shelfY + 60) { you.setTransform(Vec2(toM(g.cx), toM(g.shelfY - 140)), 0.3); you.setLinearVelocity(Vec2(0, 0)); }
        // homing: to a point above the heap, then dropped
        homing.forEach((x, tag) => {
          const b = bodies.get(tag)!, p = b.getPosition(), ty = g.shelfY - 128;
          b.setTransform(Vec2(p.x + (toM(x) - p.x) * ease, p.y + (toM(ty) - p.y) * ease), b.getAngle());
          if (Math.hypot(toPx(p.x) - x, toPx(p.y) - ty) < 12) {
            b.setType("dynamic"); b.setLinearDamping(AIR); b.setAngularDamping(AIR_SPIN); solid(b, true); b.setAwake(true);
            homing.delete(tag);
          }
        });

        world.step(dt, 8, 3);

        bodies.forEach((b, tag) => {
          const el = tagEls.current.get(tag), size = sizes.get(tag);
          if (!el || !size) return;
          const p = b.getPosition();
          el.style.transform = `translate(${toPx(p.x) - size.w / 2}px, ${toPx(p.y) - size.h / 2}px) rotate(${b.getAngle()}rad)`;
          el.classList.toggle(stage.tagIn, arrived.has(tag));
        });
        const youEl = youRef.current;
        if (youEl) {
          const p = you.getPosition();
          youEl.style.transform = `translate(${toPx(p.x) - YOU / 2}px, ${toPx(p.y) - YOU / 2}px) rotate(${you.getAngle()}rad)`;
        }

        const svg = threadsRef.current;
        if (svg) {
          threads.forEach((el, tag) => { const h = hung.get(tag); if (!h || h.away) { el.remove(); threads.delete(tag); } });
          hung.forEach((h, tag) => {
            if (h.away) return;
            let el = threads.get(tag);
            if (!el) {
              el = document.createElementNS("http://www.w3.org/2000/svg", "line");
              el.setAttribute("class", stage.thread);
              svg.appendChild(el); threads.set(tag, el);
            }
            const b = bodies.get(tag)!, size = sizes.get(tag)!;
            const top = b.getWorldPoint(Vec2(0, -toM(size.h / 2)));
            el.setAttribute("x1", String(h.x)); el.setAttribute("y1", String(cy));
            el.setAttribute("x2", String(toPx(top.x))); el.setAttribute("y2", String(toPx(top.y)));
          });
        }
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);

      const onResize = () => place();
      window.addEventListener("resize", onResize);
      cleanup = () => { window.removeEventListener("resize", onResize); threads.forEach((el) => el.remove()); };
    });

    return () => { cancelled = true; cancelAnimationFrame(raf); cleanup(); };
  }, [tagsKey]);

  const grown = box ? Math.min(GROWN, box.H - box.top - 40) : GROWN;

  // Where a project's blocks sit inside its grown square (rows from the bottom up), and how far the picture has to lift
  const quiet = useRef<{ x: number; y: number } | null>(null);   // a clicked block leaves the pointer over a square: not a hover until it moves
  const enter = useCallback((project: Project, e?: React.MouseEvent) => {
    if (quiet.current && e) {
      if (Math.hypot(e.clientX - quiet.current.x, e.clientY - quiet.current.y) < 12) return;
      quiet.current = null;
    }
    const square = squareEls.current.get(project.slug);
    if (!square) return;
    const room = grown - PAD * 2;
    const mine = project.tags.filter((t) => allTags.includes(t));
    const lines: { tag: string; w: number }[][] = [[]];
    let used = 0, h = 0;
    for (const tag of mine) {
      const el = tagEls.current.get(tag);
      if (!el) continue;
      const w = el.offsetWidth; h = el.offsetHeight;
      if (used > 0 && used + w > room) { lines.push([]); used = 0; }
      lines[lines.length - 1].push({ tag, w }); used += w + TAG_GAP;
    }
    const slots: Slot[] = [];
    lines.forEach((line, i) => {
      let dx = PAD;
      const dy = PAD + (lines.length - 1 - i) * (h + TAG_GAP) + h;
      for (const { tag, w } of line) { slots.push({ tag, dx, dy }); dx += w + TAG_GAP; }
    });
    const tagsH = slots.length ? lines.length * (h + TAG_GAP) + 4 : 0;
    const textH = square.querySelector<HTMLElement>("[data-st-text]")?.offsetHeight ?? 60;
    setHover({ slug: project.slug, slots, tagsH, lift: PAD + tagsH + textH + PAD });
  }, [allTags, grown]);
  const leave = useCallback((slug: string) => {
    setHover((h) => (h && h.slug === slug && opening !== slug ? null : h));
  }, [opening]);

  const open = useCallback((e: React.MouseEvent, project: Project) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (opening || project.locked) return;
    sessionStorage.setItem("navigated-from-landing", "true");
    window.umami?.track("project-click", { project: project.slug });
    if (!hover || hover.slug !== project.slug) enter(project);
    setOpening(project.slug);
    const sq = squareEls.current.get(project.slug) ?? null;
    // the text and the blocks set off when the picture is half way up
    whenHalfUp(sq, sq?.querySelector("[data-st-curtain]") ?? null, () => {
      const slots = live.current.hover?.slots ?? [];
      openFromStage(() => router.push(`/projects/${project.slug}`), {
        frame: sq,
        curtain: sq?.querySelector("[data-st-curtain]") ?? null,
        title: sq?.querySelector("[data-st-name]") ?? null,
        desc: sq?.querySelector("[data-st-desc]") ?? null,
        year: sq?.querySelector("[data-st-year]") ?? null,
        tags: slots.flatMap((s): [string, Element][] => { const el = tagEls.current.get(s.tag); return el ? [[s.tag, el]] : []; }),
      });
    });
  }, [opening, hover, enter, router]);

  // A hovered square grows about its own centre, kept inside the stage and pushed clear of the heap
  const grownAt = (p: Place) => {
    if (!box) return p;
    const g = geometry(box), half = grown / 2;
    let x = p.x, y = p.y;
    const ox = Math.min(x + half - g.pile.l, g.pile.r - (x - half)), oy = Math.min(y + half - g.pile.t, g.pile.b - (y - half));
    if (ox > 0 && oy > 0) {
      if (oy <= ox) y += (y < g.cy ? -1 : 1) * oy; else x += (x < g.cx ? -1 : 1) * ox;
    }
    x = Math.max(half + 8, Math.min(box.W - half - 8, x));
    y = Math.max(box.top + half + 8, Math.min(box.H - half - 8, y));
    return { ...p, x, y, s: grown };
  };

  return (
    <div className={`${stage.container} ${styles.container}`}>
      <div ref={ceilingRef} className={stage.ceiling}>
        {PRESETS.map((preset) => (
          <button
            key={preset.label}
            className={`${stage.presetBtn} ${preset.group === activeGroup ? stage.presetActive : ""}`}
            onClick={() => { window.umami?.track("preset-click", { preset: preset.label }); setFilter(preset.group, []); }}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className={styles.field}>
        {inGroup.map((project) => {
          const at = places.get(project.slug);
          if (!at) return null;
          const hov = hover?.slug === project.slug ? hover : null;
          const isOpening = opening === project.slug;
          const p = hov ? grownAt(at) : at;
          return (
            <Link
              key={project.slug}
              href={`/projects/${project.slug}`}
              className={`${stage.square} ${styles.sq} ${at.dim ? styles.dim : ""} ${hov ? `${stage.rowHover} ${styles.sqHover}` : ""} ${isOpening ? stage.rowOpening : ""}`}
              style={{
                left: p.x - p.s / 2, top: p.y - p.s / 2, width: p.s, height: p.s,
                "--wait": `${at.wait}ms`, "--text-w": `${grown - PAD * 2}px`,
                ...(hov ? { "--lift": `${hov.lift}px`, "--tags-h": `${hov.tagsH}px` } : {}),
              } as React.CSSProperties}
              data-vt-card
              data-vt-thumb
              data-vt-own
              data-slug={project.slug}
              ref={(el) => { if (el) squareEls.current.set(project.slug, el); else squareEls.current.delete(project.slug); }}
              onMouseEnter={(e) => enter(project, e)}
              onMouseMove={(e) => { if (!hov) enter(project, e); }}
              onMouseLeave={() => leave(project.slug)}
              onFocus={() => enter(project)}
              onBlur={() => leave(project.slug)}
              onClick={(e) => open(e, project)}
            >
              <div className={styles.text} data-st-text>
                <div className={stage.nameLine}>
                  <span data-st-name><CardName name={project.name} /></span>
                  <span className={stage.year} data-st-year>{project.year}</span>
                </div>
                <p className={stage.description}><span data-st-desc>{project.description}</span></p>
              </div>
              <div className={stage.curtain} data-st-curtain><ProjectThumb project={project} /></div>
            </Link>
          );
        })}
      </div>

      <div ref={layerRef} className={styles.layer} aria-label="Filters">
        <svg ref={threadsRef} className={stage.threadSvg} aria-hidden="true" />
        <div ref={youRef} className={stage.you} aria-hidden="true" />
        {allTags.map((tag) => {
          const selected = activeTags.includes(tag);
          return (
            <button
              key={tag}
              ref={(el) => { if (el) tagEls.current.set(tag, el); else tagEls.current.delete(tag); }}
              className={`${stage.tag} ${selected ? stage.tagLit : ""}`}
              aria-pressed={selected}
              onClick={(e) => {
                quiet.current = { x: e.clientX, y: e.clientY };
                window.umami?.track("tag-click", { tag });
                setFilter(activeGroup, selected ? activeTags.filter((t) => t !== tag) : [...activeTags, tag]);
              }}
            >
              {tag}
            </button>
          );
        })}
      </div>
    </div>
  );
}
