// Work (/projects) holds everything, in three groups that may overlap. Each group is a tag that only
// marks the group, so those are the presets on Work and are not offered or shown as tags.
export const GROUPS: { label: string; tag: string }[] = [
  { label: "Design", tag: "Design" },
  { label: "Creative Technology", tag: "Creative Technology" },
  { label: "Art", tag: "Art" },
];

export const HIDDEN_TAGS = new Set(GROUPS.map((g) => g.tag));

// The order of the tag filters. A tag that is not listed comes after these, most used first.
export const TAG_ORDER = ["AI/ML", "Web", "Branding", "Robotics", "Interactive", "Physical", "Python", "Computer Vision"];
