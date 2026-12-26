"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { projectsArray } from "@/data/projects";
import { workLink } from "@/data/groups";
import styles from "./HomeDictionary.module.css";

// The three senses of the noun. Each opens Work on its group, and each has a figure: a project whose film plays in
// the plate beside the entry, the way an illustrated dictionary sets a small picture in the margin.
const SENSES = [
  { before: "A ", term: "product and design lead", after: " who ships things from concept to reality.", group: "Design", figure: "aiInsights" },
  { before: "A ", term: "creative technologist", after: " who bridges code, physical materials, and anthropology into experiential work.", group: "Creative Technology", figure: "revengeForDino" },
  { before: "A ", term: "new media artist", after: " building interactive installations on the human condition.", group: "Art", figure: "uniicode" },
].map((s) => ({ ...s, project: projectsArray.find((p) => p.slug === s.figure)! }));

/** how long the plate stays on one sense */
const STAY_MS = 7000;

export default function HomeDictionary() {
  const [active, setActive] = useState(0);
  // a sense the pointer is on stays up until the pointer leaves
  const [held, setHeld] = useState(false);
  const videos = useRef<(HTMLVideoElement | null)[]>([]);

  // Step to the next sense by itself
  useEffect(() => {
    if (held) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => setActive((a) => (a + 1) % SENSES.length), STAY_MS);
    return () => clearTimeout(timer);
  }, [active, held]);

  // Only the figure that shows is playing, from its start
  useEffect(() => {
    videos.current.forEach((v, i) => {
      if (!v) return;
      if (i === active) {
        v.currentTime = 0;
        v.play().catch(() => {});
      } else {
        v.pause();
      }
    });
  }, [active]);

  const shown = SENSES[active];

  return (
    <div className={styles.outer}>
      <div className={styles.box}>
        <div className={styles.entry}>
          <h1 className={styles.headword}>
            Leffin <span className={styles.phonetic}>/ˈlɛf.ɪn/</span>
          </h1>
          <div className={styles.pos}>noun</div>

          <ol className={styles.definitions}>
            {SENSES.map((s, i) => (
              <li
                key={s.group}
                className={i === active ? styles.activeSense : undefined}
                onMouseEnter={() => { setActive(i); setHeld(true); }}
                onMouseLeave={() => setHeld(false)}
              >
                {s.before}
                <Link href={workLink(s.group)} onFocus={() => setActive(i)}>
                  {s.term}
                </Link>
                {s.after}
              </li>
            ))}
          </ol>

          <div className={styles.pos}>verb</div>

          <ol className={styles.definitions} start={4}>
            <li>To relentlessly bridge disciplines that aren&rsquo;t supposed to go together.</li>
          </ol>

          <div className={styles.origin}>
            <span className={styles.originLabel}>Origin</span> Aerospace Engineering &rarr; High Performance Scientific
            Computing &rarr; Data Science &rarr; Product &rarr; Creative Technology
          </div>

          <Link href="/about" className={styles.more}>
            Read more
          </Link>
        </div>

        <figure className={styles.figure}>
          <Link
            href={`/projects/${shown.project.slug}`}
            className={styles.plate}
            aria-label={shown.project.name}
            onClick={() => sessionStorage.setItem("navigated-from-landing", "true")}
          >
            {SENSES.map((s, i) => (
              <video
                key={s.figure}
                ref={(el) => { videos.current[i] = el; }}
                src={s.project.thumbnail}
                muted
                loop
                playsInline
                preload={i === 0 ? "auto" : "metadata"}
                tabIndex={-1}
                className={`${styles.film} ${i === active ? styles.filmShown : ""}`}
              />
            ))}
          </Link>
          <figcaption className={styles.caption}>
            <span className={styles.fig}>fig. {active + 1}</span>
            {shown.project.name}
          </figcaption>
        </figure>
      </div>
    </div>
  );
}
