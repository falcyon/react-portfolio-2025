import styles from "./Footer.module.css";

export default function Footer() {
  return (
    <footer className={styles.footerOuter}>
      <div className={styles.footerInner}>
        {/* the links are at the left and the year at the right: on Home the ground above is open in the middle of a
            wide window and toward the right of a narrow one, where the short year leaves it room */}
        <div className={styles.left}>
          <a href="mailto:leffin7@gmail.com">Email</a>
          <a href="https://www.linkedin.com/in/leffin" target="_blank" rel="noopener noreferrer">LinkedIn</a>
          <a href="https://www.instagram.com/leffinc/" target="_blank" rel="noopener noreferrer">Instagram</a>
          <a href="https://github.com/falcyon" target="_blank" rel="noopener noreferrer">GitHub</a>
        </div>
        <div className={styles.links}>
          <span>&copy; 2026</span>
        </div>
      </div>
    </footer>
  );
}
