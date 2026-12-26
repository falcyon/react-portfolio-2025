import { Suspense } from "react";
import { projectsArray } from "@/data/projects";
import WorkPage from "@/components/WorkPage";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Work",
  description:
    "Work by Leffin: design, creative technology and art.",
};

export default function ProjectsPage() {
  return (
    <Suspense fallback={null}>
      <WorkPage projects={projectsArray} />
    </Suspense>
  );
}
