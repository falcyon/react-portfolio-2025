"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Body } from "planck";
import aboutData from "@/content/about.json";
import { GROUPS, workPath } from "@/data/groups";
import styles from "./HomeHang.module.css";

/*
 * The home page as one scene of bodies, the whole window.
 * The name hangs from the top of the window, each letter on its own string (a chain of short links the pointer
 * can pluck). Artist, Engineer and Designer fall in as three blocks and come to rest on the ground. Then the
 * three take turns being lit. Their three sentences stand under the hanging name, and the lit block's turns red.
 * Each block is a door into Work, to the group of that name (data-door: PageTransitions carries it across to
 * the group's button). The letters and strings come from the earlier physics playground (commit 1b89cef).
 */

// The wordmark as the brand book draws it: 17 bars on a unit of 3. Each bar is [x, y, width, height, degrees?]
// in units, and a letter is one body made of its bars.
type Bar = [number, number, number, number, number?];
const stem = (x: number): Bar => [x, 0, 3, 15];
const arm = (x: number, y: number): Bar => [x, y, 9, 3];
// ties: where a string holds the letter, on the ink of its top edge. One string sits above the letter's
// centre of mass so the letter hangs straight. The N is held by two, at its top left and top right.
const LETTERS: { id: string; left: number; right: number; bars: Bar[]; ties: [number, number][] }[] = [
  { id: "L", left: 0, right: 9, bars: [stem(0), arm(0, 12)], ties: [[2.625, 0]] },
  { id: "E", left: 11, right: 20, bars: [stem(11), arm(11, 0), arm(11, 6), arm(11, 12)], ties: [[14.43, 0]] },
  { id: "F1", left: 22, right: 31, bars: [stem(22), arm(22, 0), arm(22, 6)], ties: [[25.14, 0]] },
  { id: "F2", left: 33, right: 42, bars: [stem(33), arm(33, 0), arm(33, 6)], ties: [[36.14, 0]] },
  { id: "I", left: 44, right: 47, bars: [stem(44)], ties: [[45.5, 0]] },
  { id: "N", left: 49, right: 61, bars: [stem(49), stem(58), [47.1, 6, 15.84, 3, 57.55]], ties: [[49.5, 0], [60.5, 0]] },
];
const STRINGS = LETTERS.flatMap((l) => l.ties.map((_, i) => `${l.id}-${i}`));
const WORDMARK_W = 61;
const WORDMARK_H = 15;
// Each string is a chain of this many short links
const STRING_LINKS = 10;
// Collision groups: a string is only touched by the cursor
const CAT_CURSOR = 0x0002;
const CAT_STRING = 0x0004;

// The three blocks, in the order they read, with the sentence each one brings up
const BLOCKS = [
  { tag: "Art", says: aboutData.summaryArt },
  { tag: "Engineering", says: aboutData.summaryCorp },
  { tag: "Design", says: aboutData.summaryDesign },
].map((b) => ({ ...b, id: `b_${b.tag}`, word: GROUPS.find((g) => g.tag === b.tag)!.word }));
/** how long one block stays lit */
const TURN_MS = 3600;
/** the rest between two rounds of turns, with none lit */
const REST_MS = 2400;
/** the blocks have landed by then, and the turns begin */
const LANDED_MS = 3200;

// Pixels per meter for Box2D coordinate conversion
const PPM = 30;
const toM = (px: number) => px / PPM;
const toPx = (m: number) => m * PPM;
const FLOOR_INSET = 30;

/** how far down the letters hang, as a share of the height */
const hang = 0.3;

export default function HomeHang() {
  const underRef = useRef<HTMLDivElement>(null);
  // the block that is lit (null until they have landed), and whether the pointer is holding one lit
  const [lit, setLit] = useState<number | null>(null);
  const [held, setHeld] = useState(false);
  const landed = useRef(false);
  useEffect(() => {
    if (held) return;
    // a rest with none lit, then each block in turn, then the rest again
    const timer = setTimeout(() => setLit((n) => (n === null ? 0 : n + 1 < BLOCKS.length ? n + 1 : null)), lit === null ? (landed.current ? REST_MS : LANDED_MS) : TURN_MS);
    landed.current = true;
    return () => clearTimeout(timer);
  }, [lit, held]);
  const containerRef = useRef<HTMLDivElement>(null);
  const cursorElRef = useRef<HTMLDivElement>(null);
  const elRefs = useRef<Record<string, HTMLElement | null>>({});
  const stringElRefs = useRef<Record<string, SVGPathElement | null>>({});
  const cleanupRef = useRef<(() => void) | null>(null);
  const mousePos = useRef<{ x: number; y: number } | null>(null);
  const [containerSize, setContainerSize] = useState({ w: 0, h: 0 });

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

      const { World, Vec2, Box, Edge, RevoluteJoint, RopeJoint } = planck;
      const cw = containerSize.w;
      const ch = containerSize.h;

      // One wordmark unit in pixels: letters are 90px tall on desktop, about 30px on a phone
      const unit = Math.max(2, Math.min(cw * 0.0056, 6));
      const blockFontSize = Math.max(18, Math.min(cw * 0.034, 44));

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
      for (const block of BLOCKS) {
        const el = elRefs.current[block.id];
        if (el) elSizes[block.id] = { w: el.offsetWidth, h: el.offsetHeight };
      }

      // Create world with gravity
      const world = World(Vec2(0, 15));

      // Floor (raised FLOOR_INSET px from bottom)
      const floorY = ch - FLOOR_INSET;
      const floorBody = world.createBody();
      floorBody.createFixture(
        Edge(Vec2(toM(-60), toM(floorY)), Vec2(toM(cw + 60), toM(floorY))),
        { friction: 0.6 }
      );

      // Left wall
      const leftBody = world.createBody();
      leftBody.createFixture(
        Edge(Vec2(0, toM(-ch)), Vec2(0, toM(ch * 2))),
        { friction: 0.3 }
      );

      // Right wall
      const rightBody = world.createBody();
      rightBody.createFixture(
        Edge(Vec2(toM(cw), toM(-ch)), Vec2(toM(cw), toM(ch * 2))),
        { friction: 0.3 }
      );

      // --- Hanging letters on their strings ---
      const startX = (cw - WORDMARK_W * unit) / 2;
      const hangPx = ch * hang;
      if (underRef.current) underRef.current.style.top = `${hangPx + WORDMARK_H * unit + Math.max(14, ch * 0.035)}px`;

      const bodies: Record<string, Body> = {};
      // Per string: the ceiling point, the links from top to bottom, their length, and the tie (local to the letter)
      const strings: Record<string, { topX: number; links: Body[]; linkPx: number; body: Body; tie: ReturnType<typeof Vec2> }> = {};

      for (const letter of LETTERS) {
        const size = elSizes[letter.id];
        const centreX = (letter.left + letter.right) / 2;

        // Letter body, one box per bar
        const body = world.createDynamicBody({
          position: Vec2(toM(startX + centreX * unit), toM(hangPx + size.h / 2)),
          linearDamping: 0.5,
          angularDamping: 0.3,
        });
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
        // A small push so the word is swinging when the page opens
        body.setLinearVelocity(Vec2((Math.random() - 0.5) * 6, 0));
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

          // The string: short links hinged end to end, from the ceiling down to the letter
          const links: Body[] = [];
          let above: Body = anchorBody;
          for (let i = 0; i < STRING_LINKS; i++) {
            const link = world.createDynamicBody({
              position: Vec2(toM(anchorXPx), toM((i + 0.5) * linkPx)),
              linearDamping: 0.4,
              angularDamping: 0.6,
            });
            link.createFixture(
              Box(toM(1.5), toM(linkPx / 2)),
              { density: 1, friction: 0, filterCategoryBits: CAT_STRING, filterMaskBits: CAT_CURSOR }
            );
            world.createJoint(RevoluteJoint({}, above, link, Vec2(toM(anchorXPx), toM(i * linkPx))));
            links.push(link);
            above = link;
          }
          world.createJoint(RevoluteJoint({}, above, body, Vec2(toM(anchorXPx), toM(lengthPx))));
          // Keeps the chain from stretching under the letter's weight
          world.createJoint(RopeJoint({
            maxLength: toM(lengthPx),
            localAnchorA: Vec2(0, 0),
            localAnchorB: tie,
            bodyA: anchorBody,
            bodyB: body,
          }));
          strings[`${letter.id}-${n}`] = { topX: anchorXPx, links, linkPx, body, tie };
        });
      }

      // --- The three blocks, falling in one after another from above the window ---
      BLOCKS.forEach((block, i) => {
        const size = elSizes[block.id] || { w: 160, h: 48 };
        const body = world.createDynamicBody({
          position: Vec2(toM(cw * (0.28 + 0.22 * i) + (Math.random() - 0.5) * cw * 0.05), toM(-80 - i * 260)),
          angle: (Math.random() - 0.5) * 0.5,
          linearDamping: 0.3,
          angularDamping: 1.2,
        });
        body.createFixture(
          Box(toM(size.w / 2), toM(size.h / 2)),
          { density: 1.2, friction: 0.6, restitution: 0.15 }
        );
        bodies[block.id] = body;
      });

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
      // when each block was first seen lying still above the ground (0 while it is not)
      const perched: Record<string, number> = {};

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

        // A block that has been knocked over rights itself, so its word can be read: a turning force towards upright
        for (const block of BLOCKS) {
          const body = bodies[block.id];
          if (!body) continue;
          const lean = Math.atan2(Math.sin(body.getAngle()), Math.cos(body.getAngle()));
          body.applyTorque(-lean * body.getInertia() * 40, true);

          // The blocks strike the hanging letters on their way down, and one may come to rest on top of them. A block
          // that has lain still above the ground for a second and a half is tipped off, away from the middle.
          const size = elSizes[block.id] || { w: 160, h: 48 };
          const resting = body.getLinearVelocity().length() < 0.4 && toPx(body.getPosition().y) < floorY - size.h * 1.6;
          perched[block.id] = resting ? (perched[block.id] ?? now) : 0;
          if (resting && now - perched[block.id] > 1500) {
            const away = toPx(body.getPosition().x) < cw / 2 ? -1 : 1;
            body.applyLinearImpulse(Vec2(away * body.getMass() * 5, -body.getMass() * 3), body.getWorldCenter(), true);
            perched[block.id] = 0;
          }
        }

        // Fixed timestep physics
        while (accumulator >= timeStep) {
          world.step(timeStep, 12, 10);
          accumulator -= timeStep;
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

          const pts: [number, number][] = [[string.topX, 0]];
          for (let i = 0; i < string.links.length - 1; i++) {
            const p = string.links[i].getWorldPoint(Vec2(0, toM(string.linkPx / 2)));
            pts.push([toPx(p.x), toPx(p.y)]);
          }
          const end = string.body.getWorldPoint(string.tie);
          pts.push([toPx(end.x), toPx(end.y)]);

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

        // The blocks
        for (const block of BLOCKS) {
          const el = elRefs.current[block.id];
          const body = bodies[block.id];
          if (!el || !body) continue;

          const size = elSizes[block.id] || { w: 160, h: 48 };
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
    <div ref={containerRef} className={styles.container}>
      {/* Under the hanging name: the three sentences, always there. The one whose block is lit turns red and the
          other two step back. They are not bodies, the letters and blocks pass over them */}
      <div ref={underRef} className={styles.under}>
        {BLOCKS.map((block, i) => (
          <p key={block.tag} className={`${styles.says} ${lit === null ? "" : i === lit ? styles.saysLit : styles.dim}`}>{block.says}</p>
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
      <div ref={cursorElRef} className={styles.cursorDot} />
      <div className={styles.groundLine} style={{ bottom: `${FLOOR_INSET}px` }} />
    </div>
  );
}
