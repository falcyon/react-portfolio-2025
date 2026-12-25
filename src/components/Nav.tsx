"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./Nav.module.css";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/projects", label: "Work" },
  { href: "/about", label: "About" },
];

export default function Nav() {
  const pathname = usePathname();

  // The red marker behind the current page's link. It is one element, so it slides when the page changes.
  const linksRef = useRef<HTMLUListElement>(null);
  const [marker, setMarker] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [slides, setSlides] = useState(false);
  useLayoutEffect(() => {
    const ul = linksRef.current;
    if (!ul) return;
    const measure = () => {
      const a = ul.querySelector<HTMLElement>('[aria-current="page"]');
      setMarker(a ? { x: a.offsetLeft, y: a.offsetTop, w: a.offsetWidth, h: a.offsetHeight } : null);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(ul);
    return () => ro.disconnect();
  }, [pathname]);
  // Placed without motion first, then allowed to slide
  useEffect(() => {
    const id = requestAnimationFrame(() => setSlides(true));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <nav className={styles.nav} data-site-nav>
      <div className={styles.navInner}>
        <Link href="/" className={styles.logo}>
          Leffin<span className={styles.logoDot} aria-hidden="true" />
        </Link>

        <ul ref={linksRef} className={`${styles.links} ${marker ? styles.hasMarker : ""}`}>
          {marker && (
            <li
              aria-hidden="true"
              className={`${styles.marker} ${slides ? styles.markerSlides : ""}`}
              style={{ transform: `translate(${marker.x}px, ${marker.y}px)`, width: marker.w, height: marker.h }}
            />
          )}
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
