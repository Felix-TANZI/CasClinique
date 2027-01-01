import type { Metadata } from "next";
import { EcranBilan } from "@/composants/apprenant/bilan";
import { exigerRole } from "@/serveur/session";

export const metadata: Metadata = { title: "Bilan de la séance" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await exigerRole("apprenant");
  return <EcranBilan id={(await params).id} />;
}
