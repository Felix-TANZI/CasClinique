"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { BoutonIcone } from "./bouton";

// Fenêtre modale native : focus retenu et fermeture par Échap fournis par le navigateur.
export function Fenetre({ ouverte, fermer, titre, children, pied }: { ouverte: boolean; fermer: () => void; titre: string; children: ReactNode; pied?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const contenu = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    const fenetre = ref.current;
    if (ouverte && !fenetre?.open) {
      fenetre?.showModal();
      // Le premier champ, sinon le contenu : jamais le bouton de fermeture.
      (contenu.current?.querySelector<HTMLElement>("input, select, textarea") ?? contenu.current)?.focus();
    }
    if (!ouverte && fenetre?.open) fenetre.close();
  }, [ouverte]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={fermer}
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-panneau border border-filet bg-white text-encre shadow-flottant backdrop:bg-encre/40"
    >
      {ouverte && (
        <>
          <header className="flex items-center gap-2 border-b border-filet py-1.5 pr-1.5 pl-4">
            <h2 id={id} className="flex-1 text-moyen font-bold">
              {titre}
            </h2>
            <BoutonIcone libelle="Fermer" icone={X} cote="basGauche" onClick={fermer} />
          </header>
          <div ref={contenu} tabIndex={-1} className="relative max-h-[70vh] overflow-y-auto p-4 outline-none">{children}</div>
          {pied && <footer className="flex justify-end gap-2 border-t border-filet px-4 py-2.5">{pied}</footer>}
        </>
      )}
    </dialog>
  );
}
