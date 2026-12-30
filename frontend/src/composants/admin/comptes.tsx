"use client";

import { Pencil, Search, UserCheck, UserPlus, UserX } from "lucide-react";
import { useState } from "react";
import { Bouton, BoutonIcone, Champ, Chargement, EnTete, EtatErreur, EtatVide, Etiquette, Fenetre, NonDisponible, Panneau, Selecteur, useAvis } from "@/composants/ui";
import { Role, type Utilisateur } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { dateHeure, ROLES } from "@/lib/libelles";
import { useModifierUtilisateur, useSpecialites, useUtilisateurs } from "@/lib/requetes";
import { Actif, Confirmation, DeuxFormats, normaliser } from "./commun";
import { FormulaireCompte } from "./formulaire-compte";

type Edition = { compte: Utilisateur | null };

export function Comptes({ moi }: { moi: string }) {
  const comptes = useUtilisateurs();
  const specialites = useSpecialites();
  const modifier = useModifierUtilisateur();
  const annoncer = useAvis();
  const [recherche, setRecherche] = useState("");
  const [role, setRole] = useState("");
  const [edition, setEdition] = useState<Edition | null>(null);
  const [bascule, setBascule] = useState<Utilisateur | null>(null);

  const cherche = normaliser(recherche);
  const visibles = (comptes.data ?? [])
    .filter((u) => (!role || u.role === role) && normaliser(`${u.nom_affiche} ${u.identifiant}`).includes(cherche))
    .sort((a, b) => a.nom_affiche.localeCompare(b.nom_affiche, "fr"));

  const specialite = (u: Utilisateur) => {
    if (u.role !== "expert") return <span className="text-encre-2">Sans objet</span>;
    return specialites.data?.find((s) => s.id === u.specialite_id)?.nom ?? <NonDisponible />;
  };
  const derniere = (u: Utilisateur) => (u.derniere_connexion ? dateHeure(u.derniere_connexion) : "Jamais");
  const actions = (u: Utilisateur) => (
    <span className="flex justify-end">
      <BoutonIcone libelle={`Modifier ${u.nom_affiche}`} icone={Pencil} cote="basGauche" onClick={() => setEdition({ compte: u })} />
      <BoutonIcone
        libelle={u.id === moi ? "Votre propre compte ne peut pas être désactivé" : `${u.actif ? "Désactiver" : "Activer"} ${u.nom_affiche}`}
        icone={u.actif ? UserX : UserCheck}
        cote="basGauche"
        disabled={u.id === moi}
        onClick={() => {
          modifier.reset();
          setBascule(u);
        }}
      />
    </span>
  );
  const nom = (u: Utilisateur) => (
    <span className="flex min-w-0 items-center gap-2 font-semibold">
      <span className="truncate">{u.nom_affiche}</span>
      {u.id === moi && <Etiquette>Vous</Etiquette>}
    </span>
  );
  const confirmer = () =>
    bascule &&
    modifier.mutate(
      { id: bascule.id, actif: !bascule.actif },
      {
        onSuccess: (u) => {
          annoncer(`Compte ${u.identifiant} ${u.actif ? "activé" : "désactivé"}`);
          setBascule(null);
        },
      },
    );

  return (
    <>
      <EnTete
        titre="Comptes"
        detail={comptes.data && `${visibles.length} sur ${comptes.data.length}`}
        actions={
          <Bouton variante="principal" icone={UserPlus} disabled={!specialites.data} onClick={() => setEdition({ compte: null })}>
            Créer un compte
          </Bouton>
        }
      />
      <Panneau corps="p-0">
        <div className="flex gap-2 border-b border-filet p-2">
          <div className="relative min-w-0 flex-1 sm:max-w-72">
            <Search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-encre-2" />
            <Champ libelle="Rechercher un compte" libelleMasque type="search" placeholder="Nom ou identifiant" className="pl-8" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
          </div>
          <Selecteur libelle="Filtrer par rôle" libelleMasque classe="w-40 shrink-0" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">Tous les rôles</option>
            {Role.options.map((r) => (
              <option key={r} value={r}>
                {ROLES[r]}
              </option>
            ))}
          </Selecteur>
        </div>
        {specialites.isError && <EtatErreur message={messageErreur(specialites.error)} reessayer={() => void specialites.refetch()} />}
        {comptes.isPending ? (
          <Chargement libelle="Chargement des comptes" />
        ) : comptes.isError ? (
          <EtatErreur message={messageErreur(comptes.error)} reessayer={() => void comptes.refetch()} />
        ) : visibles.length === 0 ? (
          <EtatVide titre="Aucun compte ne correspond">
            <Bouton
              variante="discret"
              onClick={() => {
                setRecherche("");
                setRole("");
              }}
            >
              Effacer les filtres
            </Bouton>
          </EtatVide>
        ) : (
          <DeuxFormats
            legende="Comptes"
            colonnes={["Nom", "Identifiant", "Rôle", "Spécialité", "État", "Dernière connexion", <span key="actions" className="sr-only">Actions</span>]}
            lignes={visibles.map((u) => (
              <tr key={u.id}>
                <td className="max-w-60">{nom(u)}</td>
                <td className="max-w-52 truncate">{u.identifiant}</td>
                <td>{ROLES[u.role]}</td>
                <td>{specialite(u)}</td>
                <td>
                  <Actif actif={u.actif} />
                </td>
                <td className="whitespace-nowrap">{derniere(u)}</td>
                <td className="w-0 !py-0.5">{actions(u)}</td>
              </tr>
            ))}
            liste={visibles.map((u) => (
              <li key={u.id} className="flex items-center gap-1 py-2 pr-1 pl-3">
                <div className="min-w-0 flex-1">
                  {nom(u)}
                  <p className="text-petit break-words">
                    <span className="text-encre-2">{u.identifiant},</span> {ROLES[u.role]}
                    {u.role === "expert" && <>, {specialite(u)}</>}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-petit text-encre-2">
                    <Actif actif={u.actif} />
                    {u.derniere_connexion ? `Vu le ${derniere(u)}` : "Jamais connecté"}
                  </p>
                </div>
                {actions(u)}
              </li>
            ))}
          />
        )}
      </Panneau>
      <Fenetre ouverte={!!edition} fermer={() => setEdition(null)} titre={edition?.compte ? "Modifier le compte" : "Créer un compte"}>
        {edition && <FormulaireCompte compte={edition.compte} moi={moi} specialites={specialites.data ?? []} fermer={() => setEdition(null)} />}
      </Fenetre>
      <Confirmation
        ouverte={!!bascule}
        titre={bascule?.actif ? "Désactiver le compte" : "Activer le compte"}
        action={bascule?.actif ? "Désactiver" : "Activer"}
        danger={!!bascule?.actif}
        enCours={modifier.isPending}
        erreur={modifier.error}
        fermer={() => setBascule(null)}
        confirmer={confirmer}
      >
        <strong>{bascule?.nom_affiche}</strong>{" "}
        {bascule?.actif ? "ne pourra plus se connecter et sa session en cours sera fermée." : "pourra de nouveau se connecter."}
      </Confirmation>
    </>
  );
}
