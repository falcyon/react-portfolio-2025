import type { Metadata } from "next";
import Link from "next/link";
import aboutData from "@/content/about.json";
import ExternalIcon from "@/components/ExternalIcon";
import styles from "./cv.module.css";

export const metadata: Metadata = {
  title: "CV",
  description:
    "The CV of Leffin Christopher, with professional experience, exhibitions, festivals, speaking and teaching.",
  alternates: { canonical: "/cv" },
};

// One row for each showing. Two works shown at the same place and time (PROMPT) share a row.
const shows = aboutData.exhibitions.reduce<(typeof aboutData.exhibitions[number] & { works: { work: string; slug: string }[] })[]>((rows, e) => {
  const last = rows[rows.length - 1];
  if (last && last.venue === e.venue && last.year === e.year) last.works.push({ work: e.work, slug: e.slug });
  else rows.push({ ...e, works: [{ work: e.work, slug: e.slug }] });
  return rows;
}, []);

export default function CvPage() {
  return (
    <main className={styles.about}>
      <h1 className="sr-only">CV of Leffin</h1>
      <div className={styles.top}>
      <div className={styles.credentials}>
        <div className={styles.credential}>
          <span className={styles.credLabel}>Education</span>
          {aboutData.credentials.education.map((ed) => (
            <span key={ed.text}>{ed.text} with <em>{ed.note}</em></span>
          ))}
        </div>
        <div className={styles.credential}>
          <span className={styles.credLabel}>Current</span>
          <span>{aboutData.credentials.current}</span>
        </div>
        <div className={styles.credential}>
          <span className={styles.credLabel}>Also credited as</span>
          <span>Leffin Christopher, Leffin C</span>
        </div>
      </div>
      <div className={styles.contact}>
        <a href={`mailto:${aboutData.contact.email}`}>Email</a>
        <a href={aboutData.contact.instagram} target="_blank" rel="noopener noreferrer">Instagram <ExternalIcon className={styles.contactExt} /></a>
        <a href={aboutData.contact.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn <ExternalIcon className={styles.contactExt} /></a>
        <a href={aboutData.contact.github} target="_blank" rel="noopener noreferrer">GitHub <ExternalIcon className={styles.contactExt} /></a>
      </div>
      </div>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Professional Experience</h2>
        <ul className={styles.list}>
          {aboutData.experience.map((e) => (
            <li key={e.company + e.period} className={styles.exhibRow}>
              <span className={styles.rowName}>{e.title}</span>
              <span className={styles.rowDesc}>{e.description}</span>
              <span className={styles.rowMeta}>{e.company}</span>
              <span className={styles.rowYear}>{e.period}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Exhibitions */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Exhibitions, Hackathons & Festivals</h2>
        <ul className={styles.list}>
          {shows.map((e) => (
            <li key={e.venue + e.year} className={styles.exhibRow}>
              {e.href ? (
                <a href={e.href} target="_blank" rel="noopener noreferrer" className={styles.rowLink}>
                  {e.venue}
                </a>
              ) : (
                <span className={styles.rowName}>{e.venue}</span>
              )}
              <span className={styles.works}>
                {e.works.map((w, i) => (
                  <span key={w.slug}>
                    {i > 0 && ", "}
                    <Link href={`/projects/${w.slug}`} className={styles.workLink}>
                      {w.work}
                    </Link>
                  </span>
                ))}
              </span>
              <span className={styles.rowMeta}>{e.location}</span>
              <span className={styles.rowYear}>{e.year}</span>
              {e.href && <ExternalIcon className={styles.extIcon} />}
            </li>
          ))}
        </ul>
      </section>

      {/* Speaking */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Speaking & Teaching</h2>
        <ul className={styles.list}>
          {aboutData.speaking.map((s) => (
            <li key={s.event + s.year} className={styles.exhibRow}>
              {s.href ? (
                <a href={s.href} target="_blank" rel="noopener noreferrer" className={styles.rowLink}>
                  {s.event}
                </a>
              ) : (
                <span className={styles.rowName}>{s.event}</span>
              )}
              <span className={styles.rowDesc}>{s.role}</span>
              <span />
              <span className={styles.rowYear}>{s.year}</span>
              {s.href && <ExternalIcon className={styles.extIcon} />}
            </li>
          ))}
        </ul>
      </section>

      {/* Press and the coverage of the shows are kept in about.json (press, coverage) and not shown for now */}

    </main>
  );
}
