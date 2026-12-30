"use client";

import { Check, CircleAlert } from "lucide-react";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { cx } from "@/lib/classes";

type Avis = { id: number; texte: string; ton: "succes" | "erreur" };
const Contexte = createContext<(texte: string, ton?: Avis["ton"]) => void>(() => {});
export const useAvis = () => useContext(Contexte);

export function FournisseurAvis({ children }: { children: ReactNode }) {
  const [avis, setAvis] = useState<Avis[]>([]);
  const suivant = useRef(0);
  const annoncer = useCallback((texte: string, ton: Avis["ton"] = "succes") => {
    const id = suivant.current++;
    setAvis((liste) => [...liste.slice(-2), { id, texte, ton }]);
    setTimeout(() => setAvis((liste) => liste.filter((a) => a.id !== id)), ton === "erreur" ? 8000 : 4000);
  }, []);
  return (
    <Contexte value={annoncer}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-16 z-50 flex flex-col items-center gap-2 md:bottom-4">
        {avis.map(({ id, texte, ton }) => (
          <p key={id} className={cx("flex items-center gap-2 rounded-commande px-3 py-2 text-white shadow-flottant", ton === "erreur" ? "bg-rouge" : "bg-encre")}>
            {ton === "erreur" ? <CircleAlert size={16} aria-hidden /> : <Check size={16} aria-hidden />}
            {texte}
          </p>
        ))}
      </div>
    </Contexte>
  );
}
