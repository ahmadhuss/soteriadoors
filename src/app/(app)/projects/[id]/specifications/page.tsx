import type { Metadata } from "next";
import { SpecificationView } from "@/components/specifications/SpecificationView";

export const metadata: Metadata = { title: "Specification review" };

export default function SpecificationsPage() {
  return <SpecificationView />;
}
