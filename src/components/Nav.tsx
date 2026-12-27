"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./Nav.module.css";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/work", label: "Work" },
  { href: "/cv", label: "CV" },
];

export default function Nav() {
  const pathname = usePathname();

  return (
    <nav className={styles.nav} data-site-nav data-home={pathname === "/" ? "" : undefined}>
      <div className={styles.navInner}>
        <Link href="/" className={styles.logo} aria-label="Leffin, home">
          {/* "L." at rest. On hover the rest of the name comes out from behind the L, pushing the dot along */}
          <span className={styles.logoL}>L</span><span className={styles.logoRest}><span><span>effin</span></span></span><span className={styles.logoDot} aria-hidden="true" />
        </Link>

        <ul className={styles.links}>
          {NAV_LINKS.map(({ href, label }) => {
            const isActive = href === "/"
              ? pathname === "/"
              : pathname === href || pathname.startsWith(href + "/");
            return (
              <li key={href}>
                <Link
                  href={href}
                  className={`${styles.link} ${isActive ? styles.active : ""}`}
                  aria-current={isActive ? "page" : undefined}
                >
                  <span className={styles.label}>{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
