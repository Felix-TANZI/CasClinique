import type { Metadata } from "next";
import { Specialites } from "@/composants/admin/specialites";
import { exigerRole } from "@/serveur/session";

export const metadata: Metadata = { title: "Spécialités" };

export default async function PageSpecialites() {
  await exigerRole("administrateur");
  return <Specialites />;
}
