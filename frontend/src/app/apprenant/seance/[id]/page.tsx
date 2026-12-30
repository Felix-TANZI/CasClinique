import type { Metadata } from "next";
import { EcranSeance } from "@/composants/seance/ecran-seance";
import { exigerRole } from "@/serveur/session";

export const metadata: Metadata = { title: "Séance" };

export default async function PageSeance({ params }: { params: Promise<{ id: string }> }) {
  await exigerRole("apprenant");
  const { id } = await params;
  return <EcranSeance id={id} />;
}
