import type { Metadata } from "next";
import { GROUPS } from "@/data/groups";

// One page for each group, and no others
export const dynamicParams = false;

export function generateStaticParams() {
  return GROUPS.map((g) => ({ group: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ group: string }> }): Promise<Metadata> {
  const { group } = await params;
  const g = GROUPS.find((it) => it.slug === group);
  if (!g) return {};
  return {
    title: `${g.label} | Work`,
    description: `${g.label} work by Leffin.`,
    alternates: { canonical: `/work/${g.slug}` },
  };
}

// The grid is in the layout, and shows the group this address names
export default function WorkGroupPage() {
  return null;
}
