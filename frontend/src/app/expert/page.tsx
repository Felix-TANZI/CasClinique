import type { Metadata } from "next";
import { Suspense } from "react";
import { ListeCas } from "@/composants/expert/liste/liste-cas";
import { Chargement } from "@/composants/ui";
import { exigerRole } from "@/serveur/session";

export const metadata: Metadata = { title: "Cas cliniques" };

export default async function Page() {
  const { specialite_id } = await exigerRole("expert");
  return (
    <Suspense fallback={<Chargement />}>
      <div className="relative">
        <ListeCas specialiteId={specialite_id} />
      </div>
    </Suspense>
  );
}
