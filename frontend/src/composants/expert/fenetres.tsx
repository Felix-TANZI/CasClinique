"use client";

import { useState } from "react";
import { Alerte, Bouton, Fenetre, Selecteur, useAvis, ZoneTexte } from "@/composants/ui";
import { DecisionCas, SaisieIncoherence, type CasDetail } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { useDeciderCas, useSignalerIncoherence } from "@/lib/requetes";
import { libelleChamp } from "./modele";

type Commun = { cas: CasDetail; fermer: () => void };

export function FenetreDecision({ cas, decision, fermer, reussi, echoue }: Commun & { decision: "valide" | "rejete"; reussi: (cas: CasDetail) => void; echoue: (erreur: unknown) => void }) {
  const decider = useDeciderCas(cas.id);
  const annoncer = useAvis();
  const [commentaire, setCommentaire] = useState("");
  const [erreur, setErreur] = useState<string>();
  const valider = decision === "valide";
  const envoyer = () => {
    const lu = DecisionCas.safeParse({ version: cas.version, decision, commentaire: commentaire.trim() || null });
    if (!lu.success) return setErreur(lu.error.issues[0]?.message);
    setErreur(undefined);
    decider.mutate(lu.data, {
      onSuccess: (resultat) => {
        annoncer(valider ? "Cas validé." : "Cas rejeté.");
        reussi(resultat);
        fermer();
      },
      onError: echoue,
    });
  };
  return (
    <Fenetre
      ouverte
      fermer={fermer}
      titre={valider ? "Valider ce cas" : "Rejeter ce cas"}
      pied={
        <>
          <Bouton onClick={fermer}>Annuler</Bouton>
          <Bouton variante={valider ? "principal" : "danger"} enCours={decider.isPending} onClick={envoyer}>
            {valider ? "Confirmer la validation" : "Confirmer le rejet"}
          </Bouton>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {decider.error && <Alerte ton="rouge">{messageErreur(decider.error)}</Alerte>}
        <p>{valider ? "Le cas sera proposé aux apprenants. Votre nom et la date seront gardés dans l’historique." : "Le cas ne sera pas proposé aux apprenants. Vous pourrez encore le corriger."}</p>
        <ZoneTexte
          libelle={valider ? "Commentaire (facultatif)" : "Motif du rejet"}
          required={!valider}
          maxLength={500}
          value={commentaire}
          erreur={erreur}
          onChange={(e) => setCommentaire(e.target.value)}
        />
      </div>
    </Fenetre>
  );
}

const AUTRES_CHAMPS = ["symptomes", "constantes", "examen_physique", "examens_complementaires", "traitements_en_cours", "solution.diagnostic"];

export function FenetreIncoherence({ cas, fermer }: Commun) {
  const signaler = useSignalerIncoherence(cas.id);
  const annoncer = useAvis();
  const [saisie, setSaisie] = useState({ champ: "", description: "" });
  const [erreurs, setErreurs] = useState<Partial<Record<keyof SaisieIncoherence, string>>>({});
  const champs = [...new Set([...cas.provenance.map((p) => p.champ), ...cas.champs_suspects.map((s) => s.champ), ...AUTRES_CHAMPS])];
  const envoyer = () => {
    const lu = SaisieIncoherence.safeParse(saisie);
    if (!lu.success) {
      const nouvelles: typeof erreurs = {};
      for (const { path, message } of lu.error.issues) nouvelles[path[0] as keyof SaisieIncoherence] ??= message;
      return setErreurs(nouvelles);
    }
    setErreurs({});
    signaler.mutate(lu.data, {
      onSuccess: () => {
        annoncer("Incohérence signalée. Suivez-la dans « Incohérences ».");
        fermer();
      },
    });
  };
  return (
    <Fenetre
      ouverte
      fermer={fermer}
      titre="Signaler une incohérence"
      pied={
        <>
          <Bouton onClick={fermer}>Annuler</Bouton>
          <Bouton variante="principal" enCours={signaler.isPending} onClick={envoyer}>Envoyer à COMPUCLINIC</Bouton>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {signaler.error && <Alerte ton="rouge">{messageErreur(signaler.error)}</Alerte>}
        <p>Décrivez ce qui ne va pas dans le dossier {cas.code}. N’écrivez aucun nom ni aucune coordonnée.</p>
        <Selecteur libelle="Champ concerné" value={saisie.champ} erreur={erreurs.champ} onChange={(e) => setSaisie({ ...saisie, champ: e.target.value })}>
          <option value="">Choisir un champ</option>
          {champs.map((c) => (
            <option key={c} value={c}>{libelleChamp(c)}</option>
          ))}
        </Selecteur>
        <ZoneTexte libelle="Description" rows={4} maxLength={1000} value={saisie.description} erreur={erreurs.description} onChange={(e) => setSaisie({ ...saisie, description: e.target.value })} />
      </div>
    </Fenetre>
  );
}
