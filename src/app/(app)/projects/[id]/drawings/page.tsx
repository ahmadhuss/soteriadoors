import type { Metadata } from "next";
import { DrawingsView } from "@/components/drawings/DrawingsView";

export const metadata: Metadata = { title: "Drawings" };

export default function DrawingsPage() {
  return <DrawingsView />;
}
