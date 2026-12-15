import { Suspense } from "react";
import { projectsArray } from "@/data/projects";
import ProjectsGrid from "@/components/ProjectsGrid";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Design",
  description:
    "Design work by Leffin: products, interfaces, brand identities and physical product design.",
};

export default function DesignPage() {
  return (
    <Suspense fallback={null}>
      <ProjectsGrid
        projects={projectsArray.filter((p) => p.tags.includes("Design"))}
        basePath="/design"
        presets={false}
      />
    </Suspense>
  );
}
