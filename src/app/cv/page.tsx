import type { Metadata } from "next";
import Link from "next/link";
import aboutData from "@/content/about.json";
import ExternalIcon from "@/components/ExternalIcon";
import styles from "./cv.module.css";

export const metadata: Metadata = {
  title: "CV",
  description:
    "The CV of Leffin (Leffin Christopher): exhibitions, festivals, speaking, press and professional experience.",
  alternates: { canonical: "/cv" },
};

export default function CvPage() {
  return (
    <main className={styles.about}>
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

      {/* Exhibitions */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Exhibitions, Hackathons & Festivals</h2>
        <ul className={styles.list}>
          {aboutData.exhibitions.map((e) => (
            <li key={e.venue + e.year} className={styles.exhibRow}>
              {e.href ? (
                <a href={e.href} target="_blank" rel="noopener noreferrer" className={styles.rowLink}>
                  {e.venue}
                </a>
              ) : (
                <span className={styles.rowName}>{e.venue}</span>
              )}
              <Link href={`/projects/${e.slug}`} className={styles.workLink}>
                {e.work}
              </Link>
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

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Press</h2>
        <ul className={styles.list}>
          {aboutData.press.map((p) => (
            <li key={p.publication + p.href} className={styles.exhibRow}>
              <a href={p.href} target="_blank" rel="noopener noreferrer" className={styles.rowLink}>
                {p.publication}
              </a>
              <span className={styles.rowDesc}>{p.type}</span>
              <span />
              <span className={styles.rowYear}>{p.year}</span>
              <ExternalIcon className={styles.extIcon} />
            </li>
          ))}
        </ul>
      </section>

      {/* Articles about the shows he was part of. They cover the show and do not name him. */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Coverage of exhibitions I was part of</h2>
        <ul className={styles.list}>
          {aboutData.coverage.map((p) => (
            <li key={p.publication + p.href} className={styles.exhibRow}>
              <a href={p.href} target="_blank" rel="noopener noreferrer" className={styles.rowLink}>
                {p.publication}
              </a>
              <span className={styles.rowDesc}>{p.type}</span>
              <span />
              <span className={styles.rowYear}>{p.year}</span>
              <ExternalIcon className={styles.extIcon} />
            </li>
          ))}
        </ul>
      </section>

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
    </main>
  );
}
