"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Project } from "@/data/projects";
import { GridCard } from "./ProjectsGrid";
import styles from "./FeaturedProjects.module.css";

export default function FeaturedProjects({
  projects,
}: {
  projects: Project[];
}) {
  const featured = useMemo(() => {
    return projects
      .filter((p) => p.featured)
      .sort((a, b) => (a.featuredOrder ?? 99) - (b.featuredOrder ?? 99));
  }, [projects]);

  // A tag on a card opens Work filtered by it
  const router = useRouter();
  const noTags = useMemo(() => new Set<string>(), []);

  return (
    <section className={styles.container}>
      <div className={styles.header}>
        <h2 className={styles.heading}>Selected Work</h2>
        <Link href="/projects" className={styles.viewAll}>
          View all projects &rarr;
        </Link>
      </div>
      <div className={styles.grid}>
        {featured.map((project) => (
          <GridCard
            key={project.slug}
            project={project}
            event="featured-click"
            activeTags={noTags}
            onTagClick={(tag) => router.push(`/projects?tags=${encodeURIComponent(tag)}`)}
          />
        ))}
      </div>
    </section>
  );
}
