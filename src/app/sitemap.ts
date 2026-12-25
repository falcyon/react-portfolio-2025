import type { MetadataRoute } from "next";
import { projectsArray } from "@/data/projects";

// Every page of the site, for search engines (served at /sitemap.xml)
export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://leff.in";
  return [
    { url: base, priority: 1 },
    { url: `${base}/about`, priority: 0.9 },
    { url: `${base}/projects`, priority: 0.9 },
    ...projectsArray.map((p) => ({ url: `${base}/projects/${p.slug}`, priority: 0.7 })),
  ];
}
