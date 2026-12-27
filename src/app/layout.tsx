import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import Nav from "@/components/Nav";
import UmamiOptOut from "@/components/UmamiOptOut";
import UmamiLoader from "@/components/UmamiLoader";
import ScrollTracker from "@/components/ScrollTracker";
import Footer from "@/components/Footer";
import PageTransitions from "@/components/PageTransitions";
import aboutData from "@/content/about.json";

import { SpeedInsights } from "@vercel/speed-insights/next"
import { Analytics } from "@vercel/analytics/next"

export const metadata: Metadata = {
  metadataBase: new URL("https://leff.in"),
  title: {
    default: "Leffin Christopher | Engineer, Designer, Artist",
    template: "Leffin - %s",
  },
  description: "Leffin Christopher is an engineer, designer and artist in New York. He explores interaction paradigms for human-AI collaboration and makes interactive installations.",
  openGraph: {
    title: "Leffin Christopher | Engineer, Designer, Artist",
    description: "Leffin Christopher is an engineer, designer and artist in New York. He explores interaction paradigms for human-AI collaboration and makes interactive installations.",
    url: "https://leff.in",
    siteName: "Leffin Portfolio",
    images: [
      {
        url: "https://leff.in/leffin_opengraphimage.png",
        width: 1200,
        height: 630,
        alt: "Leffin Portfolio Preview",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Leffin Christopher | Engineer, Designer, Artist",
    description: "Leffin Christopher is an engineer, designer and artist in New York. He explores interaction paradigms for human-AI collaboration and makes interactive installations.",
    images: ["https://leff.in/leffin_opengraphimage.png"],
  },
}

// Who this site is about, for search engines. Leffin goes by one name, and is credited elsewhere as
// "Leffin Christopher" or "Leffin C", so both are given as other names of the same person. sameAs lists
// the profiles that are his, which is how a search engine ties them to this site.
const personJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Person",
      "@id": "https://leff.in/#leffin",
      name: "Leffin",
      alternateName: ["Leffin Christopher", "Leffin C"],
      url: "https://leff.in",
      image: "https://leff.in/leffin_opengraphimage.png",
      jobTitle: "Artist, creative technologist and design lead",
      sameAs: [aboutData.contact.linkedin, aboutData.contact.instagram, aboutData.contact.github],
    },
    {
      "@type": "WebSite",
      "@id": "https://leff.in/#website",
      name: "Leffin",
      alternateName: "Leffin Christopher",
      url: "https://leff.in",
      author: { "@id": "https://leff.in/#leffin" },
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://use.typekit.net" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://use.typekit.net/qje5ynx.css" />
      </head>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd) }}
        />
        <a href="#main-content" className="skip-to-content">
          Skip to content
        </a>
        <Suspense fallback={null}>
          <UmamiOptOut />
          <ScrollTracker />
        </Suspense>
        <Nav />
        <div id="main-content" style={{ position: "relative", minHeight: "100vh", backgroundColor: "var(--background)", paddingBottom: "var(--space-xl)" }}>
          {children}
        </div>
        <PageTransitions />
        <Footer />
        <SpeedInsights />
        <Analytics />
        <UmamiLoader />
      </body>
    </html>
  );
}
