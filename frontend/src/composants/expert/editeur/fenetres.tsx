"use client";

import { useState, type FormEvent } from "react";
import { Bouton, Fenetre, Selecteur, ZoneTexte, useAvis } from "@/composants/ui";
import { DecisionCas, SaisieIncoherence, type ContenuCas } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { useSignalerIncoherence } from "@/lib/requetes";
import { SECTIONS, champsSignalables, type Section } from "./structure";

type Fermable = { ouverte: boolean; fermer: () => void };

export function FenetreRejet({ ouverte, fermer, ...reste }: Fermable & { version: number; enCours: boolean; rejeter: (motif: string) => void }) {
  return (
    <Fenetre ouverte={ouverte} fermer={fermer} titre="Rejeter le cas">
      <FormulaireRejet fermer={fermer} {...reste} />
    </Fenetre>
  );
}
function FormulaireRejet({ version, enCours, rejeter, fermer }: { version: number; enCours: boolean; rejeter: (motif: string) => void; fermer: () => void }) {
  const [motif, setMotif] = useState("");
  const [erreur, setErreur] = useState<string>();
  const envoyer = (e: FormEvent) => {
    e.preventDefault();
    const lu = DecisionCas.safeParse({ version, decision: "rejete", commentaire: motif });
    if (lu.success) rejeter(motif.trim());
    else setErreur(lu.error.issues[0]?.message);
  };
  return (
    <form onSubmit={envoyer} noValidate className="flex flex-col gap-3">
      <ZoneTexte libelle="Motif du rejet" value={motif} maxLength={500} erreur={erreur} aria-required onChange={(e) => setMotif(e.target.value)} />
      <div className="flex justify-end gap-2">
        <Bouton onClick={fermer}>Annuler</Bouton>
        <Bouton type="submit" variante="danger" enCours={enCours}>Rejeter</Bouton>
      </div>
    </form>
  );
}

export function FenetreSignalement({ ouverte, fermer, ...reste }: Fermable & { casId: string; contenu: ContenuCas }) {
  return (
    <Fenetre ouverte={ouverte} fermer={fermer} titre="Signaler une incohérence">
      <FormulaireSignalement fermer={fermer} {...reste} />
    </Fenetre>
  );
}
function FormulaireSignalement({ casId, contenu, fermer }: { casId: string; contenu: ContenuCas; fermer: () => void }) {
  const annoncer = useAvis();
  const envoi = useSignalerIncoherence(casId);
  const [saisie, setSaisie] = useState({ champ: "", description: "" });
  const [erreurs, setErreurs] = useState<Partial<Record<string, string>>>({});
  const envoyer = (e: FormEvent) => {
    e.preventDefault();
    const lu = SaisieIncoherence.safeParse(saisie);
    if (!lu.success) return setErreurs(Object.fromEntries(lu.error.issues.map((i) => [String(i.path[0]), i.message])));
    envoi.mutate(lu.data, {
      onSuccess: () => {
        annoncer("Incohérence signalée.");
        fermer();
      },
      onError: (cause) => annoncer(messageErreur(cause), "erreur"),
    });
  };
  return (
    <form onSubmit={envoyer} noValidate className="flex flex-col gap-3">
      <Selecteur libelle="Champ concerné" value={saisie.champ} erreur={erreurs.champ} onChange={(e) => setSaisie({ ...saisie, champ: e.target.value })}>
        <option value="">Choisir un champ</option>
        {champsSignalables(contenu).map(({ section, champs }) => (
          <optgroup key={section} label={SECTIONS[section].libelle}>
            {champs.map(([chemin, nom]) => <option key={chemin} value={chemin}>{nom}</option>)}
          </optgroup>
        ))}
      </Selecteur>
      <ZoneTexte
        libelle="Description"
        aide="N’écrivez aucune donnée qui identifie un patient."
        rows={4}
        maxLength={1000}
        value={saisie.description}
        erreur={erreurs.description}
        onChange={(e) => setSaisie({ ...saisie, description: e.target.value })}
      />
      <div className="flex justify-end gap-2">
        <Bouton onClick={fermer}>Annuler</Bouton>
        <Bouton type="submit" variante="principal" enCours={envoi.isPending}>Signaler</Bouton>
      </div>
    </form>
  );
}

const enumerer = (sections: Section[]) => sections.map((s) => SECTIONS[s].libelle).join(", ");

export function FenetreConflit({ ouverte, fermer, sections, recharger }: Fermable & { sections: Section[]; recharger: () => void }) {
  return (
    <Fenetre
      ouverte={ouverte}
      fermer={fermer}
      titre="Le cas a changé entre-temps"
      pied={
        <>
          <Bouton onClick={fermer}>Garder ma saisie</Bouton>
          <Bouton variante="danger" onClick={recharger}>Recharger le cas</Bouton>
        </>
      }
    >
      <p>Une autre personne a enregistré ce cas pendant votre travail. Votre saisie n’a pas été enregistrée.</p>
      <p className="mt-2">
        Recharger affiche la dernière version et <strong>efface votre saisie</strong>
        {sections.length > 0 && <> dans : {enumerer(sections)}</>}. Gardez-la d’abord si vous voulez copier vos textes.
      </p>
    </Fenetre>
  );
}

export function FenetreAbandon({ ouverte, fermer, titre, sections, action, confirmer }: Fermable & { titre: string; sections: Section[]; action: string; confirmer: () => void }) {
  return (
    <Fenetre
      ouverte={ouverte}
      fermer={fermer}
      titre={titre}
      pied={
        <>
          <Bouton onClick={fermer}>Continuer la saisie</Bouton>
          <Bouton variante="danger" onClick={confirmer}>{action}</Bouton>
        </>
      }
    >
      <p>Vos modifications non enregistrées seront perdues{sections.length > 0 && ` : ${enumerer(sections)}`}.</p>
    </Fenetre>
  );
}
