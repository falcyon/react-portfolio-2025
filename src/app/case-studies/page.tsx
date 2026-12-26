import { permanentRedirect } from "next/navigation";

// The old section page. Work now holds everything, with this group as a page of its own.
export default function Page() {
  permanentRedirect("/work/design");
}
