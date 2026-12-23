import type { Metadata } from "next";
import { AdminDashboard } from "@/components/AdminDashboard";

export const metadata: Metadata = {
  title: "Painel Senasp | Suporte APIs SINESP CAD",
  description:
    "Painel administrativo da equipe Senasp para triagem e resposta oficial de chamados de integração SINESP CAD.",
};

export default function AdminPage() {
  return <AdminDashboard />;
}
