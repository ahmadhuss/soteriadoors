import type { Metadata } from "next";
import { DoorsView } from "@/components/doors/DoorsView";

export const metadata: Metadata = { title: "Door schedule" };

export default function DoorsPage() {
  return <DoorsView />;
}
