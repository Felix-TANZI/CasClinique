"use client";

import { Check, LocateFixed, TriangleAlert } from "lucide-react";
import { BoutonIcone, Case, Etiquette, Panneau } from "@/composants/ui";
import type { ChampSuspect } from "@/contrats";
import { lireTexte } from "./chemins";
import { useEditeur } from "./contexte";
import { libelleChamp } from "./structure";

function Extrait({ suspect }: { suspect: ChampSuspect }) {
  const texte = lireTexte(useEditeur().brouillon.contenu, suspect.champ);
  const debut = texte.indexOf(suspect.extrait);
  if (debut < 0)
    return (
      <p className="text-encre-2">
        Extrait retiré du champ : <s>{suspect.extrait}</s>
      </p>
    );
  return (
    <p className="break-words">
      {texte.slice(0, debut)}
      <mark className="rounded-sm bg-rouge-pale font-semibold text-rouge-fonce underline decoration-rouge">{suspect.extrait}</mark>
      {texte.slice(debut + suspect.extrait.length)}
    </p>
  );
}

export function PanneauSuspects({ suspects }: { suspects: ChampSuspect[] }) {
  const { brouillon, changer, aller } = useEditeur();
  if (suspects.length === 0) return null;
  const estTraite = (s: ChampSuspect) => s.traite || brouillon.traites.includes(s.id);
  const restants = suspects.filter((s) => !estTraite(s)).length;
  const basculer = (id: string, traite: boolean) =>
    changer((b) => ({ ...b, traites: traite ? [...b.traites, id] : b.traites.filter((t) => t !== id) }));
  return (
    <Panneau
      titre="Champs suspects"
      icone={TriangleAlert}
      actions={restants > 0 ? <Etiquette ton="rouge">{restants} à relire</Etiquette> : <Etiquette ton="bleu">Tous relus</Etiquette>}
      corps="divide-y divide-filet"
    >
      {suspects.map((s) => (
        <article key={s.id} aria-label={libelleChamp(s.champ)} className="px-3 py-2">
          <div className="flex items-start gap-1">
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">{libelleChamp(s.champ)}</h3>
              {s.traite ? (
                <p className="flex items-center gap-1 text-petit text-encre-2">
                  <Check size={12} aria-hidden className="text-bleu" /> Déjà traité
                </p>
              ) : (
                <p className="text-petit text-rouge">{s.raison}</p>
              )}
            </div>
            <BoutonIcone libelle="Aller au champ" icone={LocateFixed} cote="basGauche" onClick={() => aller(s.champ)} />
          </div>
          {!s.traite && (
            <>
              <Extrait suspect={s} />
              <Case libelle="Traité après relecture" checked={estTraite(s)} onChange={(e) => basculer(s.id, e.target.checked)} />
            </>
          )}
        </article>
      ))}
    </Panneau>
  );
}
