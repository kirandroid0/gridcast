import type { Metadata } from "next";
import Page from "@/components/pages/DataPage";

export const metadata: Metadata = { title: "Data & research", description: "Delhi SLDC BRPL load data and Open-Meteo weather: sources, cleaning, and exploratory analysis." };

export default function Route() {
  return <Page />;
}
