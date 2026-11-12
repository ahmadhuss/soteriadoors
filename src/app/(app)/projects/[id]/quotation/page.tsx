import type { Metadata } from "next";
import { QuotationView } from "@/components/quotation/QuotationView";

export const metadata: Metadata = { title: "Quotation" };

export default function QuotationPage() {
  return <QuotationView />;
}
