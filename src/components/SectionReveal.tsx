"use client";

import { useLayoutEffect } from "react";

/**
 * Brings a project page's pieces in one by one: the ones in view when the page opens, then each next lot as it is
 * scrolled to, in the order they are on the page. The header's lines (marked [data-reveal]) fade in. The sections,
 * text and pictures alike (the children of every [data-reveal-group]), grow in from a little smaller, and a
 * section's heading fades in while its red line is drawn from left to right.
 * All of it inside [data-reveal-root], styled in ProjectPage.module.css.
 */
export default function SectionReveal() {
  useLayoutEffect(() => {
    const root = document.querySelector<HTMLElement>("[data-reveal-root]");
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const items = [...root.querySelectorAll<HTMLElement>("[data-reveal], [data-reveal-group] > *")];
    items.forEach((el) => {
      const heading = el.childElementCount === 1 && el.firstElementChild?.tagName === "H3";
      el.dataset.rv = el.hasAttribute("data-reveal") ? "fade" : heading ? "heading" : "zoom";
    });
    root.dataset.revealOn = "";

    // Opened from Work, the header's text is still travelling to its place: the rest waits until it has landed
    let wait = document.documentElement.dataset.vt === "stage" ? 820 : 60;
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
