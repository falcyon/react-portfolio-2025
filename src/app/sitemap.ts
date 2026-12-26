import type { MetadataRoute } from "next";
import { projectsArray } from "@/data/projects";
import { GROUPS } from "@/data/groups";

// Every page of the site, for search engines (served at /sitemap.xml)
export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://leff.in";
  return [
    { url: base, priority: 1 },
    { url: `${base}/about`, priority: 0.9 },
    { url: `${base}/work`, priority: 0.9 },
    ...GROUPS.map((g) => ({ url: `${base}/work/${g.slug}`, priority: 0.8 })),
    ...projectsArray.map((p) => ({ url: `${base}/projects/${p.slug}`, priority: 0.7 })),
  ];
}
