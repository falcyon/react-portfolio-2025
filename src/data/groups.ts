// Work (/work) holds everything, in four groups that may overlap. Each group is a tag that only
// marks the group, so those are the presets on Work and are not offered or shown as tags.
// Each group is also a page of its own, /work/<slug>, sent with just its projects.
export const GROUPS: { label: string; tag: string; slug: string; unlisted?: boolean }[] = [
  { label: "Design", tag: "Design", slug: "design" },
  // Software that was written and shipped, and that people use. Narrower than the Digital tag, which is any work on a screen.
  // Its page is a link to send (every project in it is also in Design or Creative Technology), so it has no
  // button on Work. On its own page the button is shown, so the page says what it is.
  { label: "Software", tag: "Software", slug: "software", unlisted: true },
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
export const HIDDEN_TAGS = new Set([...GROUPS.map((g) => g.tag), "Simulation", "Mixed Reality", "Film", "Quantum"]);

// The order of the tag filters. A tag that is not listed comes after these, most used first.
// Digital is work that lives on a screen (it took in Python, p5.js and Web). Engineering is what was calculated and built
// (it took in Arduino and Robotics). Physical Computing is electronics and code that sense or move things.
// Physical is a result you can touch. Computer vision is part of AI/ML.
export const TAG_ORDER = ["AI/ML", "Digital", "Physical", "Physical Computing", "Engineering", "Interactive", "Branding", "Product Design", "Performance"];
