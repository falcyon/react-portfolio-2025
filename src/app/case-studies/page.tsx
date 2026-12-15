import { Suspense } from "react";
import { projectsArray } from "@/data/projects";
import ProjectsGrid from "@/components/ProjectsGrid";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Case Studies",
  description:
    "Case studies by Leffin: AI products, platforms, websites and brand identities, with the thinking behind them.",
};

export default function CaseStudiesPage() {
  return (
    <Suspense fallback={null}>
      <ProjectsGrid
        projects={projectsArray.filter((p) => p.tags.includes("Design"))}
        basePath="/case-studies"
        presets={false}
        intro="Products, platforms and identities, with the thinking behind them."
      />
    </Suspense>
  );
}
