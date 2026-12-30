"use client";

import { CircleDashed, FilePlus, FileText, Pencil } from "lucide-react";
import { Champ, ZoneTexte } from "@/composants/ui";
import { cx } from "@/lib/classes";
import { changerSource, provenanceDe, saisir, sansSource } from "./brouillon";
import { lireTexte, type CheminTexte } from "./chemins";
import { useEditeur } from "./contexte";
import { libelleChamp } from "./structure";

export const PROVENANCES = {
  present: { libelle: "Présent dans le dossier", icone: FileText, classe: "text-encre-2" },
  absent: { libelle: "Absent du dossier", icone: CircleDashed, classe: "text-encre-2" },
  ajoute: { libelle: "Ajouté, avec auteur et source", icone: FilePlus, classe: "text-bleu" },
};
export const LISTE_SOURCES = "sources-du-cas";

export function MarqueProvenance({ chemin, classe }: { chemin: string; classe?: string }) {
  const { libelle, icone: Icone, classe: ton } = PROVENANCES[provenanceDe(useEditeur().brouillon, chemin).statut];
  return (
    <span role="img" aria-label={libelle} title={libelle} className={cx("inline-flex h-4 shrink-0 items-center", ton, classe)}>
      <Icone size={13} aria-hidden />
    </span>
  );
}

// Auteur et source d'une information ajoutée ; rien pour ce qui vient du dossier.
export function Origine({ champ }: { champ: string }) {
  const { brouillon, changer, erreurs } = useEditeur();
  const trace = brouillon.provenance.find((t) => t.champ === champ && t.statut === "ajoute");
  if (!trace || provenanceDe(brouillon, champ).statut === "absent" && !trace.nouvelle) return null;
  const nom = libelleChamp(champ);
  if (sansSource(champ))
    return <p className="mt-1 text-petit text-encre-2">Ajouté par {trace.nouvelle ? "vous" : trace.auteur ?? "un auteur inconnu"}</p>;
  if (trace.nouvelle)
    return (
      <Champ
        classe="mt-1"
        libelle="Source médicale de l’ajout"
        aria-label={`Source médicale de l’ajout, ${nom}`}
        placeholder="Titre, organisme, année"
        list={LISTE_SOURCES}
        maxLength={300}
        value={trace.source ?? ""}
        erreur={erreurs[`${champ}#source`]}
        data-chemin={`${champ}#source`}
        onChange={(e) => changer((b) => changerSource(b, champ, e.target.value))}
      />
    );
  return (
    <button
      type="button"
      onClick={() => changer((b) => changerSource(b, champ, trace.source ?? ""))}
      aria-label={`${trace.auteur ?? "Auteur inconnu"}, ${trace.source ?? "source manquante"}. Modifier la source, ${nom}`}
      className="flex min-h-6 max-w-full items-center gap-1 rounded-commande text-left text-petit text-encre-2 hover:text-bleu pointer-coarse:min-h-11"
    >
      <span className="min-w-0">
        {trace.auteur ?? "Auteur inconnu"} : {trace.source ?? <span className="text-rouge">source manquante</span>}
      </span>
      <Pencil size={11} aria-hidden className="shrink-0" />
    </button>
  );
}

type Props = { chemin: CheminTexte; libelle: string; masque?: boolean; classe?: string; lignes?: number; nom?: string };

// Champ de texte du cas : hauteur selon le contenu, provenance, alerte de relecture et erreur.
export function ChampCas({ chemin, libelle, masque, classe, lignes = 1, nom }: Props) {
  const { brouillon, changer, erreurs, suspects } = useEditeur();
  const suspect = suspects.find((s) => s.champ === chemin);
  return (
    <div className={cx("min-w-0", classe)}>
      <div className={masque ? "flex items-start gap-1.5" : "relative"}>
        <ZoneTexte
          classe="flex-1"
          className="field-sizing-content min-h-8 !resize-none !py-[5px] pointer-coarse:min-h-11 pointer-coarse:!py-2.5"
          libelle={libelle}
          libelleMasque={masque}
          aria-label={nom}
          rows={lignes}
          maxLength={3000}
          placeholder="Non disponible"
          value={lireTexte(brouillon.contenu, chemin)}
          erreur={erreurs[chemin] ?? (suspect && `À relire : ${suspect.raison}`)}
          data-chemin={chemin}
          onChange={(e) => changer((b) => saisir(b, chemin, e.target.value))}
        />
        <MarqueProvenance chemin={chemin} classe={masque ? "mt-2 pointer-coarse:mt-3.5" : "absolute top-0 right-0"} />
      </div>
      <Origine champ={chemin} />
    </div>
  );
}
