import type { Metadata } from "next";
import { CostingView } from "@/components/costing/CostingView";

export const metadata: Metadata = { title: "Costing" };

export default function CostingPage() {
  return <CostingView />;
}
