import { Suspense } from "react";
import { projectsArray } from "@/data/projects";
import ProjectsGrid from "@/components/ProjectsGrid";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Work",
  description:
    "Work by Leffin: design, creative technology and art.",
};

export default function ProjectsPage() {
  return (
    <Suspense fallback={null}>
      <ProjectsGrid projects={projectsArray} />
    </Suspense>
  );
}
