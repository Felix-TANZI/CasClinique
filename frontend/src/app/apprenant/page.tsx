import type { Metadata } from "next";
import { TableauDeBord } from "@/composants/apprenant/tableau-de-bord";
import { exigerRole } from "@/serveur/session";

export const metadata: Metadata = { title: "Tableau de bord" };

export default async function Page() {
  await exigerRole("apprenant");
  return <TableauDeBord />;
}
