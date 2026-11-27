import type { Metadata } from "next";
import Page from "@/components/pages/Performance";

export const metadata: Metadata = { title: "Model performance", description: "Test-set MAE, RMSE, MAPE and R² for the LSTM and baseline models." };

export default function Route() {
  return <Page />;
}
