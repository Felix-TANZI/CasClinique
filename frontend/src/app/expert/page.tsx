import type { Metadata } from "next";
import { ListeCas } from "@/composants/expert/liste-cas";
import { exigerRole } from "@/serveur/session";

export const metadata: Metadata = { title: "Cas à vérifier" };

export default async function Page() {
  const { specialite_id } = await exigerRole("expert");
  return <ListeCas specialite={specialite_id} />;
}
