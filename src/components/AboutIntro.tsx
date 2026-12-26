import aboutData from "@/content/about.json";
import ExternalIcon from "./ExternalIcon";
import styles from "./AboutIntro.module.css";

// Who Leffin is, in three words and two sentences, with where to reach him. It sits on the home page.
// The record of what he has done is the CV page.
export default function AboutIntro() {
  return (
    <section className={styles.hero}>
      <div className={styles.heroText}>
        <p className={styles.tagline}>
          <span className={styles.tagArt}>Artist.</span>{" "}
          <span className={styles.tagEng}>Engineer.</span>{" "}
          <span className={styles.tagDesign}>Designer.</span>
        </p>
        <p className={`${styles.summary} ${styles.summaryArt}`}>{aboutData.summaryArt}</p>
        <p className={`${styles.summary} ${styles.summaryCorp}`}>{aboutData.summaryCorp}</p>
      </div>
      <div className={styles.heroAside}>
        <div className={styles.heroLinks}>
          <a href={`mailto:${aboutData.contact.email}`}>Email</a>
          <a href={aboutData.contact.instagram} target="_blank" rel="noopener noreferrer">Instagram <ExternalIcon className={styles.heroExtIcon} /></a>
          <a href={aboutData.contact.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn <ExternalIcon className={styles.heroExtIcon} /></a>
          <a href={aboutData.contact.github} target="_blank" rel="noopener noreferrer">GitHub <ExternalIcon className={styles.heroExtIcon} /></a>
        </div>
      </div>
    </section>
  );
}
