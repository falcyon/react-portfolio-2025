import type { Metadata } from "next";
import CvTimeline from "@/components/cv/CvTimeline";

export const metadata: Metadata = {
  title: "CV",
  description:
    "The CV of Leffin (Leffin Christopher): exhibitions, festivals, speaking, professional experience and education, on one line of years.",
  alternates: { canonical: "/cv" },
};

export default function CvPage() {
  return <CvTimeline />;
}
