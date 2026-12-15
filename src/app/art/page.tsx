import { Suspense } from "react";
import { projectsArray } from "@/data/projects";
import ProjectsGrid from "@/components/ProjectsGrid";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Art",
  description:
    "Art by Leffin: interactive installations, kinetic sculpture, generative and AI work.",
};

export default function ArtPage() {
  return (
    <Suspense fallback={null}>
      <ProjectsGrid
        projects={projectsArray.filter((p) => p.tags.includes("Art"))}
        basePath="/art"
        presets={false}
      />
    </Suspense>
  );
}
