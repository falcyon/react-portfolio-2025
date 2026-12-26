"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import aboutData from "@/content/about.json";
import { projectsArray } from "@/data/projects";
import { GROUPS } from "@/data/groups";
import { thumbSrc } from "../thumbSrc";
import { openFromStage } from "../PageTransitions";
import ExternalIcon from "../ExternalIcon";
import styles from "./CvTimeline.module.css";

/*
 * The CV as one line of years, newest at the top, with two lanes: what was shown and said on the left, work and
 * study on the right, so it reads at a glance that the two ran side by side.
 * The three words at the top light up the lines of that kind. They are the same words as on Home and the same
 * groups as on Work, and travel between the three pages (data-door). Each year on the line is where a Work
 * card's year goes (data-year). A work's square opens its project the way a Work card does.
 */

type Work = { work: string; slug: string };
type Entry = {
  key: string;
  year: number;
  /** for the order inside a year: later first */
  month: number;
  kinds: string[];
  title: string;
  href?: string | null;
  line?: string;
  meta: string;
  works?: Work[];
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const when = (text: string) => {
  const year = Number(text.match(/\d{4}/)?.[0] ?? 0);
  const month = MONTHS.indexOf(text.slice(0, 3).toLowerCase());
  return { year, month };
};

// What was shown and said. Two works shown at the same place and time (PROMPT) share a line.
const shows: Entry[] = [];
for (const e of aboutData.exhibitions) {
  const last = shows[shows.length - 1];
  if (last && last.title === e.venue && last.meta.endsWith(e.year)) { last.works!.push({ work: e.work, slug: e.slug }); continue; }
  shows.push({ key: `${e.venue} ${e.year}`, ...when(e.year), kinds: e.kinds, title: e.venue, href: e.href, meta: `${e.location}, ${e.year}`, works: [{ work: e.work, slug: e.slug }] });
}
for (const s of aboutData.speaking) {
  shows.push({ key: `${s.event} ${s.year}`, ...when(s.year), kinds: s.kinds, title: s.event, href: s.href, line: s.role, meta: s.year });
}

// Work and study, each at the year it began
const work: Entry[] = [
  ...aboutData.experience.map((e) => ({ key: `${e.title} ${e.period}`, year: when(e.period).year, month: 0, kinds: e.kinds, title: e.title, line: e.description, meta: `${e.company}, ${e.period}` })),
  ...aboutData.credentials.education.map((e) => ({ key: e.text, year: when(e.period).year, month: -1, kinds: e.kinds, title: e.text, line: e.note, meta: e.period })),
];

const byYear = (list: Entry[], year: number) => list.filter((e) => e.year === year).sort((a, b) => b.month - a.month);
const FIRST = Math.min(...shows.map((e) => e.year), ...work.map((e) => e.year));
const LAST = Math.max(...shows.map((e) => e.year), ...work.map((e) => e.year));
const YEARS = Array.from({ length: LAST - FIRST + 1 }, (_, i) => LAST - i);

// Artist, Engineer, Designer, in the order Home has them
const WORDS = ["Art", "Engineering", "Design"].map((tag) => GROUPS.find((g) => g.tag === tag)!);

const isFilm = (src: string) => src.endsWith(".mp4") || src.endsWith(".webm");

function Square({ slug }: { slug: string }) {
  const project = projectsArray.find((p) => p.slug === slug);
  if (!project) return null;
  const src = thumbSrc(project);
  return (
    <span className={styles.square} data-vt-thumb>
      {isFilm(src) ? (
        // a still from a little way in: many of the films open on a blank frame
        <video src={`${src}#t=1.2`} muted playsInline preload="metadata" tabIndex={-1} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" />
      )}
    </span>
  );
}

export default function CvTimeline() {
  const router = useRouter();
  // the word that was clicked stays lit until it is clicked again
  const [lit, setLit] = useState<string | null>(null);

  // A work opens the way a Work card does: its square grows into the project page and its name travels to the title
  const open = (e: React.MouseEvent<HTMLAnchorElement>, slug: string, row: string) => {
    sessionStorage.setItem("navigated-from-landing", "true");
    sessionStorage.setItem("vt-return-row", row);
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const a = e.currentTarget;
    openFromStage(() => router.push(`/projects/${slug}`), {
      frame: a.querySelector("[data-vt-thumb]"),
      title: a.querySelector("[data-vt-title]"),
      desc: null,
      year: null,
      tags: [],
    });
  };

  const entry = (e: Entry) => (
    <li key={e.key} className={styles.entry} data-kinds={e.kinds.join(" ")}>
      {e.href ? (
        <a href={e.href} target="_blank" rel="noopener noreferrer" className={styles.title}>
          {e.title} <ExternalIcon className={styles.ext} />
        </a>
      ) : (
        <span className={styles.title}>{e.title}</span>
      )}
      {e.line && <span className={styles.line}>{e.line}</span>}
      <span className={styles.meta}>{e.meta}</span>
      {e.works && (
        <span className={styles.works}>
          {e.works.map((w) => (
            <Link
              key={w.slug}
              href={`/projects/${w.slug}`}
              className={styles.work}
              data-vt-own
              data-vt-card
              data-lift
              data-slug={w.slug}
              data-row={e.key}
              onClick={(ev) => open(ev, w.slug, e.key)}
            >
              <span className={styles.workName} data-vt-title>{w.work}</span>
              <Square slug={w.slug} />
            </Link>
          ))}
        </span>
      )}
    </li>
  );

  return (
    <main className={styles.cv} data-lit={lit ?? undefined}>
      <header className={styles.head}>
        <div>
          <p className={styles.words}>
            {WORDS.map((g) => (
              <button
                key={g.tag}
                type="button"
                data-door={g.tag}
                className={`${styles.word} ${lit === g.tag ? styles.wordLit : ""}`}
                aria-pressed={lit === g.tag}
                onClick={() => setLit(lit === g.tag ? null : g.tag)}
              >
                {g.word}.
              </button>
            ))}
          </p>
          <p className={styles.credited}>
            <span className={styles.label}>Also credited as</span> Leffin Christopher, Leffin C
          </p>
        </div>
        <div className={styles.links}>
          <a href={`mailto:${aboutData.contact.email}`}>Email</a>
          <a href={aboutData.contact.instagram} target="_blank" rel="noopener noreferrer">Instagram <ExternalIcon className={styles.linkExt} /></a>
          <a href={aboutData.contact.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn <ExternalIcon className={styles.linkExt} /></a>
          <a href={aboutData.contact.github} target="_blank" rel="noopener noreferrer">GitHub <ExternalIcon className={styles.linkExt} /></a>
        </div>
      </header>

      <div className={styles.lanes} aria-hidden="true">
        <span className={styles.laneLeft}>Shows, talks and hackathons</span>
        <span />
        <span>Work and study</span>
      </div>

      <ol className={styles.timeline}>
        {YEARS.map((year) => {
          const left = byYear(shows, year), right = byYear(work, year);
          return (
            <li key={year} className={`${styles.year} ${left.length || right.length ? "" : styles.yearEmpty}`}>
              <ul className={`${styles.lane} ${styles.laneLeft}`}>{left.map(entry)}</ul>
              <span className={styles.mark}><span data-year={year}>{year}</span></span>
              <ul className={styles.lane}>{right.map(entry)}</ul>
            </li>
          );
        })}
      </ol>
    </main>
  );
}
