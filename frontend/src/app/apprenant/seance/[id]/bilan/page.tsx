import type { Metadata } from "next";
import { VueBilan } from "@/composants/apprenant/bilan";
import { exigerRole } from "@/serveur/session";

export const metadata: Metadata = { title: "Bilan du cas" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await exigerRole("apprenant");
  return <VueBilan id={(await params).id} />;
}
