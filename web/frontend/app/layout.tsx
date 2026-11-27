import type { Metadata } from "next";
import Nav from "@/components/Nav";
import { SITE } from "@/lib/data";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "GridCast — Short-term electricity demand forecasting for BRPL", template: "%s · GridCast" },
  description:
    "An academic LSTM-based short-term electricity demand forecasting prototype for BSES Rajdhani Power Limited (Delhi), trained on public Delhi SLDC load data and Open-Meteo weather.",
  keywords: ["LSTM", "load forecasting", "BRPL", "BSES Rajdhani", "Delhi SLDC", "electricity demand", "time series"],
  openGraph: {
    title: "GridCast — BRPL short-term demand forecasting",
    description: "LSTM vs. baseline forecasts of BRPL hourly load using public SLDC and weather data.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans">
        <Nav />
        <main>{children}</main>
        <footer className="mt-16 border-t border-ink-700">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-8 text-sm text-slate-500 md:flex-row md:justify-between">
            <p>
              Academic research prototype. Not affiliated with or endorsed by BSES Rajdhani Power Ltd. Load data: Delhi SLDC (public).
              Weather: Open-Meteo.
            </p>
            <a className="link" href={SITE.repo} target="_blank" rel="noreferrer">
              Source on GitHub
            </a>
          </div>
        </footer>
      </body>
    </html>
  );
}
