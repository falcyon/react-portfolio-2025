// Work (/projects) holds everything, in four groups that may overlap. Each group is a tag that only
// marks the group, so those are the presets on Work and are not offered or shown as tags.
export const GROUPS: { label: string; tag: string }[] = [
  { label: "Design", tag: "Design" },
  // Software that was written and shipped, and that people use. Narrower than the Digital tag, which is any work on a screen.
  { label: "Software", tag: "Software" },
  { label: "Creative Technology", tag: "Creative Technology" },
  { label: "Art", tag: "Art" },
];

// Tags that are kept on the projects but not offered as filters or shown: the groups, and the ones no one filters by
export const HIDDEN_TAGS = new Set([...GROUPS.map((g) => g.tag), "Simulation", "Mixed Reality", "Film", "Quantum"]);

// The order of the tag filters. A tag that is not listed comes after these, most used first.
// Digital is work that lives on a screen (it took in Python, p5.js and Web). Engineering is what was calculated and built
// (it took in Arduino and Robotics). Physical Computing is electronics and code that sense or move things.
// Physical is a result you can touch. Computer vision is part of AI/ML.
export const TAG_ORDER = ["AI/ML", "Digital", "Physical", "Physical Computing", "Engineering", "Interactive", "Branding", "Product Design", "Performance"];
