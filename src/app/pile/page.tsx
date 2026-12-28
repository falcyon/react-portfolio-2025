import { Suspense } from "react";
import type { Metadata } from "next";
import { projectsArray } from "@/data/projects";
import WorkPile from "@/components/WorkPile";

// An earlier design of Work, kept beside /work and /stage: the tags heaped in the middle of one window,
// the projects as small squares on rings around them.
export const metadata: Metadata = {
  title: "Work pile",
  robots: { index: false, follow: false },
};

export default function PilePage() {
  return (
    <Suspense fallback={null}>
      <WorkPile projects={projectsArray} />
    </Suspense>
  );
}
