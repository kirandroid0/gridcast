import type { Metadata } from "next";
import Page from "@/components/pages/Dashboard";

export const metadata: Metadata = { title: "Forecasting dashboard", description: "Interactive BRPL load history, test-period forecasts and a 24-hour LSTM forecast." };

export default function Route() {
  return <Page />;
}
