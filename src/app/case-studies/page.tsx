import { redirect } from "next/navigation";

// The old section page. Work now holds everything, with this group as a preset.
export default function Page() {
  redirect("/projects?group=Design");
}
