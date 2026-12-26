// Work (/work) holds everything, in three groups that may overlap. Each group is a tag that only
// marks the group, so those are the presets on Work and are not offered or shown as tags.
// Each group is also a page of its own, /work/<slug>, sent with just its projects.
// `word` is what Leffin is when he does that kind of work: the three blocks on Home.
// The order is the one Home and Work both use: Engineer, Designer, Artist.
export const GROUPS: { label: string; tag: string; slug: string; word: string }[] = [
  // Anything whose build is worth showing: code, hardware, calculation
  { label: "Engineering", tag: "Engineering", slug: "engineering", word: "Engineer" },
  { label: "Design", tag: "Design", slug: "design", word: "Designer" },
  { label: "Art", tag: "Art", slug: "art", word: "Artist" },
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

/** Where a word leads: a group to its page, any other tag to Work filtered by it. */
export function workLink(word: string) {
  return GROUPS.some((g) => g.tag === word) ? workPath(word) : `/work?${new URLSearchParams({ tags: word })}`;
}

/** The name a group's word or button travels under from page to page. */
export const doorName = (tag: string) => `vt-door-${tag.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

export const isWorkPath = (pathname: string) => pathname === "/work" || pathname.startsWith("/work/");

// Tags that are kept on the projects but not offered as filters or shown: the groups, which have their own buttons
export const HIDDEN_TAGS = new Set(GROUPS.map((g) => g.tag));

// The order of the tag filters. A tag that is not listed comes after these, most used first.
// Software is a program that was written and can be run. Creative Tech is technology used to make an experience.
// Research is work that began from studying people. Installation is work built into a room.
// Physical Computing is electronics and code that sense or move things. Physical is an object you can touch.
// A tag is offered once a project carries it.
export const TAG_ORDER = ["Creative Tech", "Product Design", "Installation", "Research", "Gen AI", "Machine Learning", "Interactive", "Software", "Physical Computing", "Physical", "Branding", "Performance"];

// A tag that was renamed still opens from an old link
export const TAG_ALIASES: Record<string, string> = { "Creative Technology": "Creative Tech" };
