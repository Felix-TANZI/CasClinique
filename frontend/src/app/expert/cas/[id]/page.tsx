import type { Metadata } from "next";
import { EditeurCas } from "@/composants/expert/editeur";
import { exigerRole } from "@/serveur/session";

export const metadata: Metadata = { title: "Éditeur de cas" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await exigerRole("expert");
  const { id } = await params;
  return <EditeurCas key={id} id={id} />;
}
