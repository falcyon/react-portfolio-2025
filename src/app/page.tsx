import Landing from "../components/Landing";
import { projectsArray } from "../data/projects";
import type { Metadata } from "next";

// This page is the one address for the home page (not every page: a canonical set in the layout would be inherited by all)
export const metadata: Metadata = { alternates: { canonical: "/" } };

// JSON-LD structured data for featured projects on landing page
const featured = projectsArray.slice(0, 4);
const jsonLd = {
  "@context": "https://schema.org",
  "@type": "ItemList",
  itemListElement: featured.map((p, index) => ({
    "@type": "ListItem",
    position: index + 1,
    url: `https://leff.in/projects/${p.slug}`,
    name: p.name,
    datePublished: p.year,
  })),
};

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Landing />
    </>
  );
}
