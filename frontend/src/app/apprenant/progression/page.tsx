import type { Metadata } from "next";
import { VueProgression } from "@/composants/apprenant/progression";
import { exigerRole } from "@/serveur/session";

export const metadata: Metadata = { title: "Progression" };

export default async function Page() {
  await exigerRole("apprenant");
  return <VueProgression />;
}
