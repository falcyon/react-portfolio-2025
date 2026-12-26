"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { projectsArray } from "@/data/projects";
import aboutData from "@/content/about.json";
import { GROUPS, workPath } from "@/data/groups";
import { thumbSrc } from "./thumbSrc";
import styles from "./HomeDoors.module.css";

// Artist, Engineer, Designer, each with a sentence on what Leffin does as one. The three take turns being lit, a
// word and its sentence together, and a word under the pointer lights its own.
// Each word is also a door into Work, to the group of that name. On the way the word itself travels across and
// lands as that group's button (PageTransitions carries anything marked data-door), and a word under the pointer
// shows one project from behind its door in the plate beside the row.
const DOORS = [
  { tag: "Art", figure: "uniicode", says: aboutData.summaryArt },
  { tag: "Engineering", figure: "jour", says: aboutData.summaryCorp },
  { tag: "Design", figure: "aiInsights", says: aboutData.summaryDesign },
].map((d) => ({
  ...d,
  group: GROUPS.find((g) => g.tag === d.tag)!,
  project: projectsArray.find((p) => p.slug === d.figure)!,
}));

const isFilm = (src: string) => src.endsWith(".mp4") || src.endsWith(".webm");

export default function HomeDoors() {
  const [shown, setShown] = useState<number | null>(null);
  // the last one shown stays in the plate while it fades out
  const [last, setLast] = useState(0);
  const films = useRef<(HTMLVideoElement | null)[]>([]);

  useEffect(() => {
    if (shown !== null) setLast(shown);
    films.current.forEach((v, i) => {
      if (!v) return;
      if (i === shown) v.play().catch(() => {});
      else v.pause();
    });
  }, [shown]);

  return (
    <section className={styles.doors}>
      <div className={styles.text}>
      <p className={styles.words}>
        {DOORS.map((d, i) => (
          <Link
            key={d.tag}
            href={workPath(d.tag)}
            data-door={d.tag}
            className={styles.word}
            onMouseEnter={() => setShown(i)}
            onMouseLeave={() => setShown(null)}
            onFocus={() => setShown(i)}
            onBlur={() => setShown(null)}
          >
            {d.group.word}<span className={styles.dot}>.</span>
          </Link>
        ))}
      </p>
      {DOORS.map((d) => (
        <p key={d.tag} className={styles.says} data-says={d.tag}>{d.says}</p>
      ))}
      </div>
      <figure className={`${styles.figure} ${shown !== null ? styles.figureShown : ""}`} aria-hidden="true">
        <div className={styles.plate}>
          {DOORS.map((d, i) => {
            const src = thumbSrc(d.project);
            const cls = `${styles.film} ${i === last ? styles.filmShown : ""}`;
            return isFilm(src) ? (
              <video key={d.tag} ref={(el) => { films.current[i] = el; }} src={src} muted loop playsInline preload="none" tabIndex={-1} className={cls} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={d.tag} src={src} alt="" loading="lazy" className={cls} />
            );
          })}
        </div>
        <figcaption className={styles.caption}>{DOORS[last].project.name}</figcaption>
      </figure>
    </section>
  );
}
