import type { Metadata } from "next";
import { Exports } from "@/composants/expert/exports";
import { exigerRole } from "@/serveur/session";

export const metadata: Metadata = { title: "Exports" };

export default async function Page() {
  await exigerRole("expert");
  return <Exports />;
}
