import { Suspense } from "react";
import { projectsArray } from "@/data/projects";
import ProjectsGrid from "@/components/ProjectsGrid";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Art + Tech",
  description:
    "Art and creative technology by Leffin: interactive installations, kinetic sculpture and AI experiences.",
};

export default function ArtPage() {
  return (
    <Suspense fallback={null}>
      <ProjectsGrid
        projects={projectsArray.filter((p) => p.tags.includes("Art"))}
        basePath="/art"
        presets={false}
        intro="Interactive installations, kinetic sculpture and AI experiences. Art made with technology."
      />
    </Suspense>
  );
}
