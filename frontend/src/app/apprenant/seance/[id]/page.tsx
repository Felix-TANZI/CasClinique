import type { Metadata } from "next";
import { EcranSeance } from "@/composants/apprenant/seance";
import { exigerRole } from "@/serveur/session";

export const metadata: Metadata = { title: "Séance" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await exigerRole("apprenant");
  const { id } = await params;
  return <EcranSeance key={id} id={id} />;
}
