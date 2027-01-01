"use client";

import { Pencil, UserCheck, UserPlus, UserX } from "lucide-react";
import { useState } from "react";
import { Bouton, BoutonIcone, Chargement, EnTete, EtatErreur, EtatVide, Etiquette, Panneau, Tableau, useAvis } from "@/composants/ui";
import type { Utilisateur } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { dateHeure, ROLES } from "@/lib/libelles";
import { useModifierUtilisateur, useSpecialites, useUtilisateurs } from "@/lib/requetes";
import { Confirmation } from "./confirmation";
import { FenetreCompte } from "./fenetre-compte";

export function Comptes({ monId }: { monId: string }) {
  const comptes = useUtilisateurs();
  const specialites = useSpecialites();
  // null : création ; undefined : fenêtre fermée.
  const [edite, setEdite] = useState<Utilisateur | null>();
  const [bascule, setBascule] = useState<Utilisateur>();
  const nomSpecialite = (id: string | null) => (id ? (specialites.data?.find((s) => s.id === id)?.nom ?? id) : "—");

  return (
    <>
      <EnTete
        titre="Comptes"
        detail={comptes.data && `${comptes.data.filter((c) => c.actif).length} actifs sur ${comptes.data.length}`}
        actions={<Bouton variante="principal" icone={UserPlus} onClick={() => setEdite(null)}>Créer un compte</Bouton>}
      />
      <Panneau corps="">
        {comptes.isPending ? (
          <Chargement libelle="Chargement des comptes" />
        ) : comptes.isError ? (
          <EtatErreur message={messageErreur(comptes.error)} reessayer={() => comptes.refetch()} />
        ) : comptes.data.length === 0 ? (
          <EtatVide titre="Aucun compte" />
        ) : (
          <Tableau legende="Comptes" colonnes={["Nom", "Identifiant", "Rôle", "Spécialité", "Dernière connexion", "État", "Actions"]}>
            {comptes.data.map((c) => (
              <tr key={c.id}>
                <td className="font-semibold">
                  {c.nom_affiche}
                  {c.id === monId && <span className="font-normal text-encre-2"> (vous)</span>}
                </td>
                <td>{c.identifiant}</td>
                <td>{ROLES[c.role]}</td>
                <td>{nomSpecialite(c.specialite_id)}</td>
                <td className="whitespace-nowrap">{c.derniere_connexion ? dateHeure(c.derniere_connexion) : "Jamais"}</td>
                <td>{c.actif ? <Etiquette ton="bleu">Actif</Etiquette> : <Etiquette>Désactivé</Etiquette>}</td>
                <td>
                  <span className="flex gap-1">
                    <BoutonIcone cote="basGauche" libelle={`Modifier ${c.nom_affiche}`} icone={Pencil} onClick={() => setEdite(c)} />
                    {c.id !== monId && (
                      <BoutonIcone
                        cote="basGauche"
                        libelle={`${c.actif ? "Désactiver" : "Réactiver"} ${c.nom_affiche}`}
                        icone={c.actif ? UserX : UserCheck}
                        onClick={() => setBascule(c)}
                      />
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </Tableau>
        )}
      </Panneau>
      {edite !== undefined && <FenetreCompte compte={edite} moi={edite?.id === monId} fermer={() => setEdite(undefined)} />}
      {bascule && <FenetreActivation compte={bascule} fermer={() => setBascule(undefined)} />}
    </>
  );
}

function FenetreActivation({ compte, fermer }: { compte: Utilisateur; fermer: () => void }) {
  const modifier = useModifierUtilisateur();
  const annoncer = useAvis();
  const { id, nom_affiche: nom, actif } = compte;
  return (
    <Confirmation
      titre={actif ? "Désactiver le compte" : "Réactiver le compte"}
      action={actif ? "Désactiver" : "Réactiver"}
      danger={actif}
      enCours={modifier.isPending}
      erreur={modifier.error}
      fermer={fermer}
      confirmer={() =>
        modifier.mutate({ id, actif: !actif }, {
          onSuccess: () => {
            annoncer(`Compte de ${nom} ${actif ? "désactivé" : "réactivé"}.`);
            fermer();
          },
        })
      }
    >
      <p>
        {actif
          ? `${nom} sera déconnecté immédiatement et ne pourra plus se connecter. Ses données sont conservées.`
          : `${nom} pourra de nouveau se connecter.`}
      </p>
    </Confirmation>
  );
}
