"use client";

import { Check, FlaskConical, LoaderCircle, Plus } from "lucide-react";
import { useState } from "react";
import { Champ, Panneau } from "@/composants/ui";
import type { Decouverte, Seance } from "@/contrats";
import { cleTexte } from "./libelles";

type Examen = Seance["examens"][number];
type Type = "examen_physique" | "examen";
type Proprietes = {
  physiques: Examen[];
  complementaires: Examen[];
  decouvertes: Decouverte[];
  enAttente: string[];
  demander: (type: Type, cible: string) => void;
  montrer: (type: Type, nom: string) => void;
};

const SEUIL_RECHERCHE = 8;

function Etat({ demande, attente, absent }: { demande: boolean; attente: boolean; absent: boolean }) {
  if (attente) return <LoaderCircle size={16} aria-hidden className="shrink-0 animate-spin text-bleu" />;
  if (!demande) return <Plus size={16} aria-hidden className="shrink-0 text-bleu" />;
  return (
    <span className={`flex shrink-0 items-center gap-1 text-petit ${absent ? "text-encre-2 italic" : "text-bleu"}`}>
      {!absent && <Check size={14} aria-hidden />}
      {absent ? "Non disponible" : "Au dossier"}
    </span>
  );
}

export function Examens({ physiques, complementaires, decouvertes, enAttente, demander, montrer }: Proprietes) {
  const [recherche, setRecherche] = useState("");
  const filtrer = (liste: Examen[]) => liste.filter((e) => cleTexte(e.nom).includes(cleTexte(recherche)));
  const groupes = [
    { type: "examen_physique" as const, titre: "Examen physique", tous: physiques, liste: filtrer(physiques) },
    { type: "examen" as const, titre: "Examens complémentaires", tous: complementaires, liste: filtrer(complementaires) },
  ];
  const longue = physiques.length + complementaires.length > SEUIL_RECHERCHE;

  return (
    <Panneau
      titre="Examens"
      icone={FlaskConical}
      className="min-h-0 w-full flex-1"
      corps="overflow-hidden"
      actions={
        longue && (
          <Champ libelle="Rechercher un examen" libelleMasque type="search" placeholder="Rechercher" classe="w-44" className="!h-7 pointer-coarse:!h-9" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
        )
      }
    >
      <div tabIndex={0} role="region" aria-label="Examens à demander" className="relative h-full overflow-y-auto -outline-offset-2">
        {groupes.every((g) => g.liste.length === 0) && <p className="p-3 text-encre-2">Aucun examen trouvé.</p>}
        {groupes.map(
          ({ type, titre, tous, liste }) =>
            liste.length > 0 && (
              <section key={type} aria-label={titre}>
                <h3 className="sticky top-0 flex justify-between bg-fond px-3 py-1 text-petit font-semibold text-encre-2">
                  {titre}
                  <span>
                    {tous.filter((e) => e.demande).length}/{tous.length}
                    <span className="sr-only"> demandés</span>
                  </span>
                </h3>
                <ul className="py-0.5">
                  {liste.map(({ id, nom, demande }) => {
                    const attente = enAttente.includes(`${type}:${id}`);
                    return (
                      <li key={id}>
                        <button
                          type="button"
                          aria-busy={attente}
                          onClick={() => (demande ? montrer(type, nom) : !attente && demander(type, id))}
                          className="flex min-h-7 w-full items-center gap-2 px-3 py-0.5 text-left -outline-offset-2 hover:bg-bleu-pale pointer-coarse:min-h-11"
                        >
                          <span className="min-w-0 flex-1">{nom}</span>
                          <Etat demande={demande} attente={attente} absent={decouvertes.some((d) => d.libelle === nom && !d.disponible)} />
                          <span className="sr-only">{demande ? ", voir dans le dossier" : ", demander"}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ),
        )}
      </div>
    </Panneau>
  );
}
