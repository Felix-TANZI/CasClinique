"use client";

import { useId, useState, type FormEvent } from "react";
import { Alerte, Bouton, Champ, Fenetre, Selecteur, useAvis } from "@/composants/ui";
import { Role, SaisieUtilisateur, type Utilisateur } from "@/contrats";
import { ErreurRequete, messageErreur } from "@/lib/api";
import { ROLES } from "@/lib/libelles";
import { useCreerUtilisateur, useModifierUtilisateur, useSpecialites } from "@/lib/requetes";
import { erreursParChamp, viserErreur } from "./erreurs";

// `compte` nul : création. `moi` : son propre compte, dont le rôle ne se change pas.
export function FenetreCompte({ compte, moi, fermer }: { compte: Utilisateur | null; moi: boolean; fermer: () => void }) {
  const id = useId();
  const annoncer = useAvis();
  const specialites = useSpecialites();
  const creer = useCreerUtilisateur();
  const modifier = useModifierUtilisateur();
  const [role, setRole] = useState<Role>(compte?.role ?? "apprenant");
  const [specialite, setSpecialite] = useState(compte?.specialite_id ?? "");
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const erreur = creer.error ?? modifier.error;
  const pris = erreur instanceof ErreurRequete && erreur.code === "identifiant_pris" ? erreur.message : undefined;

  const envoyer = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formulaire = e.currentTarget;
    const valeurs = new FormData(formulaire);
    const commun = { nom_affiche: valeurs.get("nom_affiche"), role, specialite_id: role === "expert" ? specialite || null : null };
    const fini = (message: string) => () => {
      annoncer(message);
      fermer();
    };
    // En modification, l'identifiant et le mot de passe sont hors saisie : ils n'ont pas à être jugés.
    const lu = SaisieUtilisateur.safeParse({
      ...commun,
      identifiant: compte ? "---" : valeurs.get("identifiant"),
      mot_de_passe: compte ? "-".repeat(12) : valeurs.get("mot_de_passe"),
    });
    creer.reset();
    modifier.reset();
    if (!lu.success) {
      const nouvelles = erreursParChamp(lu.error);
      setErreurs(nouvelles);
      viserErreur(formulaire, nouvelles);
      return;
    }
    setErreurs({});
    if (!compte) return creer.mutate(lu.data, { onSuccess: fini(`Compte ${lu.data.identifiant} créé.`) });
    const { nom_affiche, specialite_id } = lu.data;
    modifier.mutate({ id: compte.id, nom_affiche, ...(!moi && { role, specialite_id }) }, { onSuccess: fini("Compte modifié.") });
  };

  return (
    <Fenetre
      ouverte
      fermer={fermer}
      titre={compte ? `Modifier ${compte.identifiant}` : "Créer un compte"}
      pied={
        <>
          <Bouton onClick={fermer}>Annuler</Bouton>
          <Bouton type="submit" form={id} variante="principal" enCours={creer.isPending || modifier.isPending}>
            {compte ? "Enregistrer" : "Créer"}
          </Bouton>
        </>
      }
    >
      <form id={id} method="post" noValidate onSubmit={envoyer} className="flex flex-col gap-3">
        {!!erreur && !pris && <Alerte ton="rouge">{messageErreur(erreur)}</Alerte>}
        {!compte && (
          <Champ libelle="Identifiant" name="identifiant" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={80}
            aide="Sert à se connecter. Évitez le nom complet de la personne." erreur={erreurs.identifiant ?? pris} />
        )}
        <Champ libelle="Nom affiché" name="nom_affiche" autoComplete="off" maxLength={80} defaultValue={compte?.nom_affiche} erreur={erreurs.nom_affiche} />
        <Selecteur libelle="Rôle" name="role" value={role} disabled={moi} onChange={(e) => setRole(Role.parse(e.target.value))}
          aide={moi ? "Vous ne pouvez pas changer votre propre rôle." : undefined}>
          {Role.options.map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}
        </Selecteur>
        {role === "expert" && (
          <Selecteur libelle="Spécialité" name="specialite_id" value={specialite} onChange={(e) => setSpecialite(e.target.value)}
            aide="L’expert ne voit que les cas de cette spécialité."
            erreur={erreurs.specialite_id ?? (specialites.isError ? messageErreur(specialites.error) : undefined)}>
            <option value="">{specialites.isPending ? "Chargement…" : "Choisir une spécialité"}</option>
            {specialites.data?.map((s) => <option key={s.id} value={s.id}>{s.active ? s.nom : `${s.nom} (désactivée)`}</option>)}
          </Selecteur>
        )}
        {!compte && (
          <Champ libelle="Mot de passe" name="mot_de_passe" type="password" autoComplete="new-password" maxLength={200}
            aide="Douze caractères au minimum. À transmettre à la personne." erreur={erreurs.mot_de_passe} />
        )}
      </form>
    </Fenetre>
  );
}
