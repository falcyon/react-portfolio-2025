import { Suspense } from "react";
import type { Metadata } from "next";
import { projectsArray } from "@/data/projects";
import WorkStage from "@/components/WorkStage";

// An earlier design of Work, kept on the preview beside /work: filters as falling boxes in the first column,
// the projects in the second, their names in the third.
export const metadata: Metadata = {
  title: "Work stage",
  robots: { index: false, follow: false },
};

export default function StagePage() {
  return (
    <Suspense fallback={null}>
      <WorkStage projects={projectsArray} />
    </Suspense>
  );
}
