"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import type { Body, Joint } from "planck";
import type { Project } from "@/data/projects";
import { GROUPS, HIDDEN_TAGS, TAG_ORDER } from "@/data/groups";
import CardName from "./CardName";
import ProjectThumb from "./ProjectThumb";
import { openFromStage, whenHalfUp } from "./PageTransitions";
import styles from "./WorkStage.module.css";

/*
 * The Work stage, at /stage on the preview (an earlier design of Work, brought back from the test/work-stage branch
 * beside the Work pages at /work). One project to a row, its square in the middle column, its name to the right.
 * The tags are bodies with weight, in the left column:
 *   - they rest on a floor, which is the bottom edge of the project in focus (not drawn: the square's own edge shows it)
 *   - scrolling past that project takes the floor away, and they fall to the next project's floor
 *   - the tags of the project in focus are red, from the moment they land on its floor
 *   - a red square stands among them and falls and rises with them
 *   - a tag that is clicked rises and hangs by a thread from the line under the groups. Hanging tags are the
 *     filter: a project is shown when it carries all of them
 * Hovering a square lifts its picture like a curtain. The name and description slide into the space from the
 * right, and the project's tags fly in under them. Clicking lifts the picture away, the square grows into the
 * project page, and those same pieces travel to the page's header (PageTransitions.openFromStage).
 * Made for a wide screen. Projects that are locked show their square and do not open.
 */

const PPM = 40;                      // pixels to a metre in the physics world
const toM = (px: number) => px / PPM;
const toPx = (m: number) => m * PPM;
const FOCUS_BELOW_CEILING = 210;     // a project stays in focus until its bottom edge is this close to the ceiling
const THREAD = 46;                   // from the ceiling to the top of a hanging tag
const LIFT_MS = 420;
const PAD = 14;                      // between the square's border and what moves into it
const TAG_GAP = 6;
const AIR = 0.9;                     // how much the air slows a loose tag (linear damping), and its spin
const AIR_SPIN = 2.2;
const AIR_HUNG = 2.6;                // thicker for a hanging tag, so its swing dies out
const FLOOR_SPEED = 700;             // px a second: the fastest the floor moves under the tags

const PRESETS: { label: string; group: string | null }[] = [
  { label: "All", group: null },
  ...GROUPS.map((g) => ({ label: g.label, group: g.tag })),
];

type Slot = { tag: string; dx: number; dy: number };   // a tag's place in the square: its left from the square's left edge, its top up from the square's bottom edge
type Hover = { slug: string; slots: Slot[]; tagsH: number; lift: number };
type Hang = { joint: Joint | null; x: number; from: { x: number; y: number; a: number }; t0: number };

export default function WorkStage({ projects }: { projects: Project[] }) {
  const searchParams = useSearchParams();
  const router = useRouter();

  // The group and the tags under it, from the address (the same ?group= and ?tags= as the grid)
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
  const filtered = useMemo(
    () => inGroup.filter((p) => activeTags.every((t) => p.tags.includes(t))),
    [inGroup, activeTags],
  );

  const setFilter = useCallback((group: string | null, tags: string[]) => {
    const params = new URLSearchParams(searchParams.toString());
    if (group) params.set("group", group); else params.delete("group");
    if (tags.length) params.set("tags", tags.join(",")); else params.delete("tags");
    const qs = params.toString();
    router.replace(`/stage${qs ? `?${qs}` : ""}`, { scroll: false });
  }, [searchParams, router]);

  // ── what the physics reads every frame ──
  const layerRef = useRef<HTMLDivElement>(null);       // fixed, from the left column's left edge, as tall as the window
  const columnRef = useRef<HTMLDivElement>(null);      // the left column, for where the layer goes
  const ceilingRef = useRef<HTMLDivElement>(null);     // the row of groups: its bottom edge is the ceiling
  const threadsRef = useRef<SVGSVGElement>(null);
  const tagEls = useRef<Map<string, HTMLButtonElement>>(new Map());
  const squareEls = useRef<Map<string, HTMLElement>>(new Map());
  const rowEls = useRef<Map<string, HTMLElement>>(new Map());
  const [focus, setFocus] = useState<string | null>(null);
  const [landed, setLanded] = useState<string | null>(null);   // the project whose tags are red: the focus, once the tags have come to rest on its floor
  const youRef = useRef<HTMLDivElement>(null);                 // the red square that stands on the floor with the tags
  const [hover, setHover] = useState<Hover | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const live = useRef({ slugs: [] as string[], activeTags: [] as string[], hover: null as Hover | null });
  live.current.slugs = filtered.map((p) => p.slug);
  live.current.activeTags = activeTags;
  live.current.hover = hover;

  const tagsKey = allTags.join("|");
  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    let cleanup = () => {};

    import("planck").then(({ World, Vec2, Box, Edge, DistanceJoint }) => {
      const layer = layerRef.current;
      if (cancelled || !layer) return;
      const tags = tagsKey ? tagsKey.split("|") : [];

      const world = World(Vec2(0, 34));
      let W = 0, H = 0, left = 0;
      const walls = world.createBody();
      const ceiling = world.createBody({ type: "kinematic" });
      const floor = world.createBody({ type: "kinematic" });
      const place = () => {
        const col = columnRef.current?.getBoundingClientRect();
        if (!col) return;
        left = col.left;
        layer.style.left = `${col.left}px`;
        layer.style.width = `${col.width}px`;
        W = col.width; H = window.innerHeight;
        for (let f = walls.getFixtureList(); f; ) { const n = f.getNext(); walls.destroyFixture(f); f = n; }
        walls.createFixture(Edge(Vec2(0, toM(-H)), Vec2(0, toM(H * 3))), { friction: 0.2 });
        walls.createFixture(Edge(Vec2(toM(W), toM(-H)), Vec2(toM(W), toM(H * 3))), { friction: 0.2 });
        for (const b of [ceiling, floor]) {
          for (let f = b.getFixtureList(); f; ) { const n = f.getNext(); b.destroyFixture(f); f = n; }
          b.createFixture(Box(toM(W), toM(10)), { friction: 0.7 });   // 20 px thick, its face 10 px from its centre
        }
      };
      place();

      const ceilingY = () => (ceilingRef.current?.getBoundingClientRect().bottom ?? 100);
      // Which project is in focus, and where its bottom edge (the floor) is on screen
      const focusNow = () => {
        const limit = ceilingY() + FOCUS_BELOW_CEILING;
        let slug: string | null = null, y = H - 6;
        for (const s of live.current.slugs) {
          const el = squareEls.current.get(s);
          if (!el) continue;
          const bottom = el.getBoundingClientRect().bottom;
          slug = s; y = bottom;
          if (bottom > limit) break;
        }
        return { slug, y: Math.min(y, H - 6) };
      };

      // The tags, dropped in from under the ceiling
      const bodies = new Map<string, Body>();
      const sizes = new Map<string, { w: number; h: number }>();
      const cy0 = ceilingY();
      tags.forEach((tag, i) => {
        const el = tagEls.current.get(tag);
        if (!el) return;
        const w = el.offsetWidth, h = el.offsetHeight;
        sizes.set(tag, { w, h });
        const x = w / 2 + 8 + ((i * 97) % Math.max(1, W - w - 16));
        const b = world.createDynamicBody({
          position: Vec2(toM(x), toM(cy0 + 30 + (i % 4) * (h + 6))),
          angle: ((i % 5) - 2) * 0.12,
          linearDamping: AIR, angularDamping: AIR_SPIN,
        });
        b.createFixture(Box(toM(w / 2), toM(h / 2)), { density: 2.4, friction: 0.7, restitution: 0.02 });
        bodies.set(tag, b);
        el.style.visibility = "visible";
      });
      const solid = (b: Body, on: boolean) => { for (let f = b.getFixtureList(); f; f = f.getNext()) f.setSensor(!on); };

      ceiling.setPosition(Vec2(0, toM(cy0 - 10)));
      floor.setPosition(Vec2(0, toM(focusNow().y + 10)));
      // The red square: one more body on the floor. It is not a tag and does nothing when clicked.
      const YOU = 20;
      const you = world.createDynamicBody({ position: Vec2(toM(W * 0.5), toM(cy0 + 20)), angle: 0.3, linearDamping: AIR, angularDamping: AIR_SPIN });
      you.createFixture(Box(toM(YOU / 2), toM(YOU / 2)), { density: 2.4, friction: 0.7, restitution: 0.02 });
      if (youRef.current) youRef.current.style.visibility = "visible";

      let shownFocus: string | null = null;
      let landing: { slug: string | null; t0: number } | null = null;   // a change of focus whose tags are still falling or being lifted
      const hung = new Map<string, Hang>();                              // the filter: tags hanging from the ceiling
      const flying = new Map<string, { out: boolean; homeX: number }>();  // tags in, or on their way back from, a hovered square
      const threads = new Map<string, SVGLineElement>();
      let last = performance.now();

      const frame = (now: number) => {
        const dt = Math.min(0.033, (now - last) / 1000) || 0.016;
        last = now;

        // ceiling and floor follow the page. A floor that is suddenly lower is simply gone (the tags fall),
        // one that is higher comes up under them like a lift.
        const cy = ceilingY();
        const f = focusNow();
        ceiling.setLinearVelocity(Vec2(0, (toM(cy - 10) - ceiling.getPosition().y) / dt));
        const want = toM(f.y + 10), have = floor.getPosition().y;
        if (want - have > toM(60)) {
          floor.setPosition(Vec2(0, want)); floor.setLinearVelocity(Vec2(0, 0));
          bodies.forEach((b) => b.setAwake(true));
        } else {
          const v = (want - have) / dt;
          floor.setLinearVelocity(Vec2(0, Math.max(-toM(FLOOR_SPEED), Math.min(toM(FLOOR_SPEED), v))));
        }
        if (f.slug !== shownFocus) { shownFocus = f.slug; setFocus(f.slug); landing = { slug: f.slug, t0: now }; }
        // the tags turn red for the new project only once they have landed on its floor
        if (landing && now - landing.t0 > 160) {
          let moving = false;
          bodies.forEach((b, tag) => {
            if (hung.has(tag) || flying.has(tag)) return;
            const v = b.getLinearVelocity(), rel = v.y - floor.getLinearVelocity().y;
            if (Math.hypot(v.x, rel) > toM(26)) moving = true;
          });
          if (!moving || now - landing.t0 > 1600) { setLanded(landing.slug); landing = null; }
        }

        // ── the filter: every tag in the address hangs from the ceiling ──
        const wantHung = live.current.activeTags.filter((t) => bodies.has(t));
        hung.forEach((h, tag) => {
          if (wantHung.includes(tag)) return;
          const b = bodies.get(tag)!;
          if (h.joint) world.destroyJoint(h.joint);
          b.setType("dynamic"); b.setLinearDamping(AIR); b.setAngularDamping(AIR_SPIN); solid(b, true); b.setAwake(true);
          hung.delete(tag);
        });
        for (const tag of wantHung) {
          if (hung.has(tag)) continue;
          flying.delete(tag);
          const b = bodies.get(tag)!, p = b.getPosition(), size = sizes.get(tag)!;
          const x = Math.max(size.w / 2 + 10, Math.min(W - size.w / 2 - 10, toPx(p.x)));
          b.setType("kinematic"); b.setLinearVelocity(Vec2(0, 0)); b.setAngularVelocity(0); solid(b, true);
          hung.set(tag, { joint: null, x, from: { x: toPx(p.x), y: toPx(p.y), a: b.getAngle() }, t0: now });
        }
        hung.forEach((h, tag) => {
          if (h.joint) return;
          // rising to its place under the ceiling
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

        // ── the hovered square: its tags fly to their places under the description, and back when it is left ──
        const hov = live.current.hover;
        const sq = hov ? squareEls.current.get(hov.slug)?.getBoundingClientRect() : null;
        const ease = 1 - Math.exp(-dt * 9);
        if (hov && sq) {
          for (const slot of hov.slots) {
            const b = bodies.get(slot.tag);
            if (!b || hung.has(slot.tag)) continue;
            let fl = flying.get(slot.tag);
            if (!fl) {
              fl = { out: false, homeX: toPx(b.getPosition().x) };
              flying.set(slot.tag, fl);
              b.setType("kinematic"); b.setLinearVelocity(Vec2(0, 0)); b.setAngularVelocity(0); solid(b, false);
            }
            fl.out = false;
            const size = sizes.get(slot.tag)!, p = b.getPosition();
            const tx = sq.left - left + slot.dx + size.w / 2, ty = sq.bottom - slot.dy + size.h / 2;
            b.setTransform(Vec2(p.x + (toM(tx) - p.x) * ease, p.y + (toM(ty) - p.y) * ease), b.getAngle() * (1 - ease));
          }
        }
        let k = 0;
        flying.forEach((fl, tag) => {
          if (hov && sq && hov.slots.some((s) => s.tag === tag)) return;
          fl.out = true;
          const b = bodies.get(tag)!, size = sizes.get(tag)!, p = b.getPosition();
          const tx = Math.max(size.w / 2 + 8, Math.min(W - size.w / 2 - 8, fl.homeX));
          const ty = toPx(floor.getPosition().y) - 10 - 70 - (k++ % 3) * (size.h + 8);
          b.setTransform(Vec2(p.x + (toM(tx) - p.x) * ease, p.y + (toM(ty) - p.y) * ease), b.getAngle());
          if (Math.hypot(toPx(p.x) - tx, toPx(p.y) - ty) < 10) {
            b.setType("dynamic"); solid(b, true); b.setAwake(true);
            flying.delete(tag);
          }
        });

        world.step(dt, 8, 3);

        bodies.forEach((b, tag) => {
          const el = tagEls.current.get(tag), size = sizes.get(tag);
          if (!el || !size) return;
          const p = b.getPosition();
          el.style.transform = `translate(${toPx(p.x) - size.w / 2}px, ${toPx(p.y) - size.h / 2}px) rotate(${b.getAngle()}rad)`;
          el.classList.toggle(styles.tagIn, flying.has(tag) && !flying.get(tag)!.out);
        });

        const youEl = youRef.current;
        if (youEl) {
          const p = you.getPosition();
          youEl.style.transform = `translate(${toPx(p.x) - YOU / 2}px, ${toPx(p.y) - YOU / 2}px) rotate(${you.getAngle()}rad)`;
        }

        // one thread for each hanging tag
        const svg = threadsRef.current;
        if (svg) {
          threads.forEach((el, tag) => { if (!hung.has(tag)) { el.remove(); threads.delete(tag); } });
          hung.forEach((h, tag) => {
            let el = threads.get(tag);
            if (!el) {
              el = document.createElementNS("http://www.w3.org/2000/svg", "line");
              el.setAttribute("class", styles.thread);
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

  // Where a project's tags sit inside its square (rows from the bottom up), and how far the picture has to lift
  const enter = useCallback((project: Project) => {
    const square = squareEls.current.get(project.slug), row = rowEls.current.get(project.slug);
    if (!square || !row) return;
    const room = square.clientWidth - PAD * 2;
    // in the project's own order, which is the order on its page, so the tags do not cross on the way there
    const mine = project.tags.filter((t) => allTags.includes(t) && !activeTags.includes(t));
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
      const dy = PAD + (lines.length - 1 - i) * (h + TAG_GAP) + h;   // the first line is the top one
      for (const { tag, w } of line) { slots.push({ tag, dx, dy }); dx += w + TAG_GAP; }
    });
    const tagsH = slots.length ? lines.length * (h + TAG_GAP) + 4 : 0;
    const textH = row.querySelector<HTMLElement>("[data-st-text]")?.offsetHeight ?? 60;
    setHover({ slug: project.slug, slots, tagsH, lift: PAD + tagsH + textH + PAD });
  }, [allTags, activeTags]);
  const leave = useCallback((slug: string) => {
    setHover((h) => (h && h.slug === slug && opening !== slug ? null : h));
  }, [opening]);

  // Clicking: the picture lifts away, then the square grows into the project page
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
      const row = rowEls.current.get(project.slug);
      const slots = live.current.hover?.slots ?? [];
      openFromStage(() => router.push(`/projects/${project.slug}`), {
        frame: sq,
        curtain: sq?.querySelector("[data-st-curtain]") ?? null,
        title: row?.querySelector("[data-st-name]") ?? null,
        desc: row?.querySelector("[data-st-desc]") ?? null,
        year: row?.querySelector("[data-st-year]") ?? null,
        tags: slots.flatMap((s): [string, Element][] => { const el = tagEls.current.get(s.tag); return el ? [[s.tag, el]] : []; }),
      });
    });
  }, [opening, hover, enter, router]);

  const focusTags = useMemo(() => new Set(filtered.find((p) => p.slug === landed)?.tags ?? []), [filtered, landed]);

  return (
    <div className={styles.container}>
      <div ref={ceilingRef} className={styles.ceiling}>
        {PRESETS.map((preset) => (
          <button
            key={preset.label}
            className={`${styles.presetBtn} ${preset.group === activeGroup ? styles.presetActive : ""}`}
            onClick={() => { window.umami?.track("preset-click", { preset: preset.label }); setFilter(preset.group, []); }}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className={styles.stage}>
        <div ref={columnRef} className={styles.tagColumn} aria-label="Filters">
          <div ref={layerRef} className={styles.layer}>
            <svg ref={threadsRef} className={styles.threadSvg} aria-hidden="true" />
            <div ref={youRef} className={styles.you} aria-hidden="true" />
            {allTags.map((tag) => {
              const selected = activeTags.includes(tag);
              const lit = selected || (activeTags.length === 0 && focusTags.has(tag));
              return (
                <button
                  key={tag}
                  ref={(el) => { if (el) tagEls.current.set(tag, el); else tagEls.current.delete(tag); }}
                  className={`${styles.tag} ${lit ? styles.tagLit : ""}`}
                  aria-pressed={selected}
                  onClick={() => {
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

        <div className={styles.rows}>
          {filtered.length === 0 && <p className={styles.none}>No project has all of these tags. Click one to let it drop.</p>}
          {filtered.map((project) => {
            const hov = hover?.slug === project.slug ? hover : null;
            const isOpening = opening === project.slug;
            return (
              <div
                key={project.slug}
                ref={(el) => { if (el) rowEls.current.set(project.slug, el); else rowEls.current.delete(project.slug); }}
                className={`${styles.row} ${project.slug === focus ? styles.rowFocus : ""} ${hov ? styles.rowHover : ""} ${isOpening ? styles.rowOpening : ""}`}
                style={hov ? ({ "--lift": `${hov.lift}px`, "--tags-h": `${hov.tagsH}px` } as React.CSSProperties) : undefined}
                data-vt-card
                data-slug={project.slug}
              >
                <Link
                  href={`/projects/${project.slug}`}
                  className={styles.square}
                  data-vt-thumb
                  data-vt-own
                  ref={(el) => { if (el) squareEls.current.set(project.slug, el); else squareEls.current.delete(project.slug); }}
                  onMouseEnter={() => enter(project)}
                  onMouseLeave={() => leave(project.slug)}
                  onFocus={() => enter(project)}
                  onBlur={() => leave(project.slug)}
                  onClick={(e) => open(e, project)}
                >
                  <div className={styles.curtain} data-st-curtain><ProjectThumb project={project} /></div>
                </Link>
                <div className={styles.text} data-st-text>
                  <div className={styles.nameLine}>
                    <span data-st-name><CardName name={project.name} /></span>
                    <span className={styles.year} data-st-year>{project.year}</span>
                  </div>
                  <p className={styles.description}><span data-st-desc>{project.description}</span></p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
