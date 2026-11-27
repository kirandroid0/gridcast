import type { Metadata } from "next";
import Page from "@/components/pages/Methodology";

export const metadata: Metadata = { title: "Methodology", description: "Data pipeline, LSTM architecture, training and evaluation methodology." };

export default function Route() {
  return <Page />;
}
