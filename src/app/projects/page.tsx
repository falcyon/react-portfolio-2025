import { Suspense } from "react";
import { projectsArray } from "@/data/projects";
import ProjectsGrid from "@/components/ProjectsGrid";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Work",
  description:
    "Work by Leffin: design, creative technology and art.",
};

// Rendered for each request, so the page that is sent already holds the projects (for the filter in its address).
// As a fixed page it was sent empty and filled in by the browser, and a reader that runs no scripts (a search
// engine, an AI assistant) found no work on the Work page.
export const dynamic = "force-dynamic";

export default function ProjectsPage() {
  return (
    <Suspense fallback={null}>
      <ProjectsGrid projects={projectsArray} />
    </Suspense>
  );
}
