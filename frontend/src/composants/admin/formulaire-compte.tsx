"use client";

import { useRef, useState, type FormEvent } from "react";
import { ChampSecret } from "@/composants/connexion/champ-secret";
import { Alerte, Champ, Selecteur, useAvis } from "@/composants/ui";
import { Role, SaisieUtilisateur, type Specialite, type Utilisateur } from "@/contrats";
import { ErreurRequete, messageErreur } from "@/lib/api";
import { ROLES } from "@/lib/libelles";
import { useCreerUtilisateur, useModifierUtilisateur } from "@/lib/requetes";
import { PiedFormulaire } from "./commun";

type Cle = keyof SaisieUtilisateur;

export function FormulaireCompte({ compte, moi, specialites, fermer }: { compte: Utilisateur | null; moi: string; specialites: Specialite[]; fermer: () => void }) {
  const creer = useCreerUtilisateur();
  const modifier = useModifierUtilisateur();
  const annoncer = useAvis();
  const formulaire = useRef<HTMLFormElement>(null);
  const [role, setRole] = useState<Role>(compte?.role ?? "apprenant");
  const [erreurs, setErreurs] = useState<Partial<Record<Cle, string>>>({});
  const mien = compte?.id === moi;
  const envoi = compte ? modifier : creer;
  const choix = specialites.filter((s) => s.active || s.id === compte?.specialite_id);

  const signaler = (messages: Partial<Record<Cle, string>>) => {
    setErreurs(messages);
    const premier = [...(formulaire.current?.elements ?? [])].find((e) => (e.getAttribute("name") ?? "") in messages);
    if (premier instanceof HTMLElement) premier.focus();
  };

  const envoyer = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (envoi.isPending) return;
    const lire = (nom: Cle) => String(new FormData(e.currentTarget).get(nom) ?? "");
    const saisie = {
      nom_affiche: lire("nom_affiche").trim(),
      identifiant: lire("identifiant").trim(),
      role,
      specialite_id: role === "expert" ? lire("specialite_id") || null : null,
      mot_de_passe: lire("mot_de_passe"),
    };
    const messages: Partial<Record<Cle, string>> = {};
    for (const nom of compte ? (["nom_affiche"] as const) : (["nom_affiche", "identifiant", "mot_de_passe"] as const)) {
      const lu = SaisieUtilisateur.shape[nom].safeParse(saisie[nom]);
      if (!lu.success) messages[nom] = lu.error.issues[0]?.message ?? "Valeur incorrecte.";
    }
    if (role === "expert" && !saisie.specialite_id) messages.specialite_id = "Choisissez la spécialité de l’expert.";
    if (Object.keys(messages).length) return signaler(messages);
    setErreurs({});

    const onSuccess = (u: Utilisateur) => {
      annoncer(compte ? `Compte ${u.identifiant} enregistré` : `Compte ${u.identifiant} créé`);
      fermer();
    };
    if (compte) {
      const { nom_affiche, specialite_id } = saisie;
      modifier.mutate({ id: compte.id, nom_affiche, ...(!mien && { role, specialite_id }) }, { onSuccess });
    } else {
      creer.mutate(saisie, {
        onSuccess,
        onError: (cause) => cause instanceof ErreurRequete && cause.code === "identifiant_pris" && signaler({ identifiant: cause.message }),
      });
    }
  };

  return (
    <form ref={formulaire} method="post" noValidate onSubmit={envoyer} className="flex flex-col gap-3">
      {envoi.isError && !erreurs.identifiant && <Alerte ton="rouge">{messageErreur(envoi.error)}</Alerte>}
      <Champ libelle="Nom complet" name="nom_affiche" defaultValue={compte?.nom_affiche} autoComplete="off" maxLength={80} erreur={erreurs.nom_affiche} />
      <Champ
        libelle="Identifiant"
        name="identifiant"
        defaultValue={compte?.identifiant}
        disabled={!!compte}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={80}
        erreur={erreurs.identifiant}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Selecteur
          libelle="Rôle"
          name="role"
          value={role}
          onChange={(e) => setRole(Role.parse(e.target.value))}
          disabled={mien}
          classe={role === "expert" ? undefined : "sm:col-span-2"}
          aide={mien ? "Votre propre compte ne peut être ni désactivé ni rétrogradé." : undefined}
        >
          {Role.options.map((r) => (
            <option key={r} value={r}>
              {ROLES[r]}
            </option>
          ))}
        </Selecteur>
        {role === "expert" && (
          <Selecteur libelle="Spécialité" name="specialite_id" defaultValue={compte?.specialite_id ?? ""} erreur={erreurs.specialite_id}>
            <option value="">Choisir</option>
            {choix.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nom}
              </option>
            ))}
          </Selecteur>
        )}
      </div>
      {!compte && <ChampSecret libelle="Mot de passe" name="mot_de_passe" autoComplete="new-password" maxLength={200} aide="Douze caractères au minimum." erreur={erreurs.mot_de_passe} />}
      <PiedFormulaire action={compte ? "Enregistrer" : "Créer le compte"} enCours={envoi.isPending} fermer={fermer} />
    </form>
  );
}
