import { permanentRedirect } from "next/navigation";

// The old address. Who Leffin is moved to the home page, and the rest of this page is the CV.
export default function Page() {
  permanentRedirect("/cv");
}
