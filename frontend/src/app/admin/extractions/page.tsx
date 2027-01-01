import type { Metadata } from "next";
import { Extractions } from "@/composants/admin/extractions";
import { exigerRole } from "@/serveur/session";

export const metadata: Metadata = { title: "Extractions" };

export default async function PageExtractions() {
  await exigerRole("administrateur");
  return <Extractions />;
}
