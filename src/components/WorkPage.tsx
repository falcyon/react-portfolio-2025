"use client";

import { useEffect, useState } from "react";
import type { Project } from "@/data/projects";
import ProjectsGrid from "./ProjectsGrid";
import WorkStage from "./WorkStage";

/** Work: the stage with falling tags on a wide screen, the plain grid on a phone or with reduced motion. */
export default function WorkPage({ projects }: { projects: Project[] }) {
  const [wide, setWide] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px) and (prefers-reduced-motion: no-preference)");
    const set = () => setWide(mq.matches);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);
  if (wide === null) return null;
  return wide ? <WorkStage projects={projects} /> : <ProjectsGrid projects={projects} />;
}
