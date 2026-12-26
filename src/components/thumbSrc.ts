import type { Project } from "@/data/projects";

/**
 * The film a card plays. A phone draws a card with about a thousand real pixels and shows one or two cards at a time,
 * so it gets the full film. Other screens show many cards at once at 400 to 800 real pixels, and get the lighter cut:
 * playing nine full films together leaves no time to draw anything else.
 */
export function thumbSrc(project: Pick<Project, "thumbnail" | "thumbnailLight">): string {
  if (!project.thumbnailLight) return project.thumbnail;
  const dense = typeof window !== "undefined" && window.devicePixelRatio >= 2.5;
  return dense ? project.thumbnail : project.thumbnailLight;
}
