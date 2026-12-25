import type { MetadataRoute } from "next";

// Everything may be read by search engines, and this is where the list of pages is (served at /robots.txt)
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: "https://leff.in/sitemap.xml",
  };
}
