import type { Metadata } from "next";
import { SuiviIncoherences } from "@/composants/expert/incoherences";
import { exigerRole } from "@/serveur/session";

export const metadata: Metadata = { title: "Incohérences" };

export default async function Page() {
  await exigerRole("expert");
  return (
    <div className="relative">
      <SuiviIncoherences />
    </div>
  );
}
