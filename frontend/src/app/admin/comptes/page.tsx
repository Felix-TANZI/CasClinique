import type { Metadata } from "next";
import { Comptes } from "@/composants/admin/comptes";
import { exigerRole } from "@/serveur/session";

export const metadata: Metadata = { title: "Comptes" };

export default async function PageComptes() {
  const { id } = await exigerRole("administrateur");
  return <Comptes monId={id} />;
}
