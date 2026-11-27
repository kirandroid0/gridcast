import type { Metadata } from "next";
import Page from "@/components/pages/About";

export const metadata: Metadata = { title: "About", description: "Problem statement, objectives, technology stack, team and references." };

export default function Route() {
  return <Page />;
}
