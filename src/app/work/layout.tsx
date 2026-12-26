import { projectsArray } from "@/data/projects";
import ProjectsGrid from "@/components/ProjectsGrid";

// Work and the pages of its groups (/work/design, /work/engineering, /work/art) share this one grid. Each address is
// a page built ahead of time that is sent with its own projects in it, and moving between them keeps the grid
// in place, so its cards rearrange as they do for any filter.
export default function WorkLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ProjectsGrid projects={projectsArray} />
      {children}
    </>
  );
}
