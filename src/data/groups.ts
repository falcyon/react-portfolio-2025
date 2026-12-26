// Work (/work) holds everything, in three groups that may overlap. Each group is a tag that only
// marks the group, so those are the presets on Work and are not offered or shown as tags.
// Each group is also a page of its own, /work/<slug>, sent with just its projects.
export const GROUPS: { label: string; tag: string; slug: string }[] = [
  { label: "Design", tag: "Design", slug: "design" },
  { label: "Creative Technology", tag: "Creative Technology", slug: "creative-technology" },
  { label: "Art", tag: "Art", slug: "art" },
];

/** The page of a group, or Work itself for no group. */
export function workPath(group: string | null) {
  const g = GROUPS.find((it) => it.tag === group);
  return g ? `/work/${g.slug}` : "/work";
}

/** The group a Work address is the page of, if any. */
export function groupFromPath(pathname: string) {
  return GROUPS.find((g) => pathname === `/work/${g.slug}`)?.tag ?? null;
}

export const isWorkPath = (pathname: string) => pathname === "/work" || pathname.startsWith("/work/");

// Tags that are kept on the projects but not offered as filters or shown: the groups, and the ones no one filters by
export const HIDDEN_TAGS = new Set([...GROUPS.map((g) => g.tag), "Digital", "Simulation", "Mixed Reality", "Film", "Quantum"]);

// The order of the tag filters. A tag that is not listed comes after these, most used first.
// Software is work that was written and shipped, and that people use. Engineering is what was calculated and built.
// Physical Computing is electronics and code that sense or move things. Physical is a result you can touch.
// Research is work that began from studying people. Installation is work built into a room.
// A tag is offered once a project carries it.
export const TAG_ORDER = ["Product Design", "Research", "AI/ML", "Software", "Engineering", "Interactive", "Installation", "Physical Computing", "Physical", "Branding", "Performance"];
