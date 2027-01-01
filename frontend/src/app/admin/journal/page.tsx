import type { Metadata } from "next";
import { Journal } from "@/composants/admin/journal";
import { exigerRole } from "@/serveur/session";

export const metadata: Metadata = { title: "Journal" };

export default async function PageJournal() {
  await exigerRole("administrateur");
  return <Journal />;
}
