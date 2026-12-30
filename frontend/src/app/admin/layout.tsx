import type { ReactNode } from "react";
import { Cadre } from "@/composants/cadre/cadre";
import { exigerRole } from "@/serveur/session";

export default async function Espace({ children }: { children: ReactNode }) {
  return <Cadre utilisateur={await exigerRole("administrateur")}>{children}</Cadre>;
}
