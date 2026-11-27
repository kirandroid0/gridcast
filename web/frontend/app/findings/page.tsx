import type { Metadata } from "next";
import Page from "@/components/pages/Findings";

export const metadata: Metadata = { title: "Findings & conclusion", description: "Demand patterns, weather effects, model results, limitations and future work." };

export default function Route() {
  return <Page />;
}
