import { permanentRedirect } from "next/navigation";
import { GROUPS, TAG_ALIASES, workPath } from "@/data/groups";

// The old address of Work. A link that named a group (?group=Art, or the group among ?tags=) goes to that
// group's page, and keeps its other tags. Software and Creative Technology were groups once and are tags now.
export default async function Page({ searchParams }: { searchParams: Promise<{ group?: string; tags?: string }> }) {
  const { group, tags } = await searchParams;
  const list = (tags ?? "").split(",").filter(Boolean);
  if ((group === "Software" || group === "Creative Technology") && !list.includes(group)) list.push(group);
  for (let i = 0; i < list.length; i++) list[i] = TAG_ALIASES[list[i]] ?? list[i];
  // AI/ML was one tag and is two now
  const ai = list.indexOf("AI/ML");
  if (ai !== -1) list.splice(ai, 1, "Gen AI", "Machine Learning");
  const isGroup = (t?: string) => GROUPS.some((g) => g.tag === t);
  const named = isGroup(group) ? group! : list.find(isGroup) ?? null;
  const rest = list.filter((t) => !isGroup(t));
  permanentRedirect(`${workPath(named)}${rest.length ? `?${new URLSearchParams({ tags: rest.join(",") })}` : ""}`);
}
