"use client";

import { useState, type FormEvent } from "react";
import { Alerte, Champ, useAvis, ZoneTexte } from "@/composants/ui";
import { SaisieSpecialite, type Specialite } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { useCreerSpecialite, useModifierSpecialite } from "@/lib/requetes";
import { PiedFormulaire } from "./commun";

export function FormulaireSpecialite({ specialite, fermer }: { specialite: Specialite | null; fermer: () => void }) {
  const creer = useCreerSpecialite();
  const modifier = useModifierSpecialite();
  const annoncer = useAvis();
  const [erreurs, setErreurs] = useState<{ nom?: string; pathologies?: string }>({});
  const envoi = specialite ? modifier : creer;

  const envoyer = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (envoi.isPending) return;
    const donnees = new FormData(e.currentTarget);
    const lignes = String(donnees.get("pathologies") ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const lu = SaisieSpecialite.safeParse({ nom: String(donnees.get("nom") ?? ""), pathologies: [...new Set(lignes)] });
    if (!lu.success) {
      const nom = lu.error.issues.find((i) => i.path[0] === "nom")?.message;
      const fautive = lu.error.issues.some((i) => i.path[0] === "pathologies");
      setErreurs({ nom, pathologies: fautive ? "De 2 à 80 caractères par ligne, 50 lignes au maximum." : undefined });
      const cible = e.currentTarget.elements.namedItem(nom ? "nom" : "pathologies");
      if (cible instanceof HTMLElement) cible.focus();
      return;
    }
    setErreurs({});
    const onSuccess = (s: Specialite) => {
      annoncer(specialite ? `Spécialité ${s.nom} enregistrée` : `Spécialité ${s.nom} ajoutée`);
      fermer();
    };
    if (specialite) modifier.mutate({ id: specialite.id, ...lu.data }, { onSuccess });
    else creer.mutate(lu.data, { onSuccess });
  };

  return (
    <form method="post" noValidate onSubmit={envoyer} className="flex flex-col gap-3">
      {envoi.isError && <Alerte ton="rouge">{messageErreur(envoi.error)}</Alerte>}
      <Champ libelle="Nom" name="nom" defaultValue={specialite?.nom} autoComplete="off" maxLength={60} erreur={erreurs.nom} />
      <ZoneTexte libelle="Pathologies" name="pathologies" rows={6} defaultValue={specialite?.pathologies.join("\n")} aide="Une par ligne." erreur={erreurs.pathologies} />
      <PiedFormulaire action={specialite ? "Enregistrer" : "Ajouter la spécialité"} enCours={envoi.isPending} fermer={fermer} />
    </form>
  );
}
