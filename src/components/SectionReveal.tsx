"use client";

import { useLayoutEffect } from "react";

/**
 * Brings a project page's pieces in one by one: the ones in view when the page opens, then each next lot as it is
 * scrolled to. Pictures and films grow in from a little smaller, text rises a little (ProjectPage.module.css).
 * The pieces are the children of every [data-reveal-group], and anything marked [data-reveal], inside [data-reveal-root].
 */
export default function SectionReveal() {
  useLayoutEffect(() => {
    const root = document.querySelector<HTMLElement>("[data-reveal-root]");
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const items = [...root.querySelectorAll<HTMLElement>("[data-reveal], [data-reveal-group] > *")];
    items.forEach((el) => { el.dataset.rv = el.querySelector("img, video") ? "media" : "text"; });
    root.dataset.revealOn = "";

    // Opened from Work, the header's text is still travelling to its place: the rest waits for it
    let wait = document.documentElement.dataset.arrive === "stage" ? 560 : 60;
    const io = new IntersectionObserver((entries) => {
      const seen = entries.filter((e) => e.isIntersecting).map((e) => e.target as HTMLElement);
      seen.sort((a, b) => items.indexOf(a) - items.indexOf(b));
      seen.forEach((el, i) => {
        el.style.setProperty("--rv-delay", `${wait + i * 90}ms`);
        el.dataset.shown = "";
        io.unobserve(el);
      });
      if (seen.length) wait = 0;
    }, { threshold: 0.06, rootMargin: "0px 0px -5% 0px" });
    items.forEach((el) => io.observe(el));
    return () => {
      io.disconnect();
      delete root.dataset.revealOn;
      items.forEach((el) => { delete el.dataset.rv; delete el.dataset.shown; });
    };
  }, []);
  return null;
}
