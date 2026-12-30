import type { Metadata } from "next";
import { EditeurCas } from "@/composants/expert/editeur/editeur";
import { exigerRole } from "@/serveur/session";

export const metadata: Metadata = { title: "Vérifier un cas" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ retour?: string | string[] }> };

export default async function Page({ params, searchParams }: Props) {
  await exigerRole("expert");
  const { id } = await params;
  const { retour } = await searchParams;
  const filtres = typeof retour === "string" && retour ? `?${new URLSearchParams(retour)}` : "";
  return <EditeurCas id={id} retour={`/expert${filtres}`} />;
}
