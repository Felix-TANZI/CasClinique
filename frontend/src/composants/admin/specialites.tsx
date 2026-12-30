"use client";

import { CircleCheck, CircleSlash, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Bouton, BoutonIcone, Chargement, EnTete, EtatErreur, EtatVide, Fenetre, NonDisponible, Panneau, useAvis } from "@/composants/ui";
import type { Specialite } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { useModifierSpecialite, useSpecialites } from "@/lib/requetes";
import { Actif, Confirmation, DeuxFormats } from "./commun";
import { FormulaireSpecialite } from "./formulaire-specialite";

export function Specialites() {
  const specialites = useSpecialites();
  const modifier = useModifierSpecialite();
  const annoncer = useAvis();
  const [edition, setEdition] = useState<{ specialite: Specialite | null } | null>(null);
  const [bascule, setBascule] = useState<Specialite | null>(null);
  const triees = [...(specialites.data ?? [])].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));

  const pathologies = (s: Specialite) => (s.pathologies.length ? s.pathologies.join(", ") : <NonDisponible />);
  const actions = (s: Specialite) => (
    <span className="flex justify-end">
      <BoutonIcone libelle={`Modifier ${s.nom}`} icone={Pencil} cote="basGauche" onClick={() => setEdition({ specialite: s })} />
      <BoutonIcone
        libelle={`${s.active ? "Désactiver" : "Activer"} ${s.nom}`}
        icone={s.active ? CircleSlash : CircleCheck}
        cote="basGauche"
        onClick={() => {
          modifier.reset();
          setBascule(s);
        }}
      />
    </span>
  );
  const confirmer = () =>
    bascule &&
    modifier.mutate(
      { id: bascule.id, active: !bascule.active },
      {
        onSuccess: (s) => {
          annoncer(`Spécialité ${s.nom} ${s.active ? "activée" : "désactivée"}`);
          setBascule(null);
        },
      },
    );

  return (
    <>
      <EnTete
        titre="Spécialités"
        actions={
          <Bouton variante="principal" icone={Plus} onClick={() => setEdition({ specialite: null })}>
            Ajouter une spécialité
          </Bouton>
        }
      />
      <Panneau corps="p-0">
        {specialites.isPending ? (
          <Chargement libelle="Chargement des spécialités" />
        ) : specialites.isError ? (
          <EtatErreur message={messageErreur(specialites.error)} reessayer={() => void specialites.refetch()} />
        ) : triees.length === 0 ? (
          <EtatVide titre="Aucune spécialité">Ajoutez-en une pour y rattacher des experts et des cas.</EtatVide>
        ) : (
          <DeuxFormats
            legende="Spécialités"
            colonnes={["Nom", "Cas", "Pathologies", "État", <span key="actions" className="sr-only">Actions</span>]}
            lignes={triees.map((s) => (
              <tr key={s.id}>
                <td className="font-semibold whitespace-nowrap">{s.nom}</td>
                <td>{s.nombre_cas}</td>
                <td className="w-full">{pathologies(s)}</td>
                <td>
                  <Actif actif={s.active} feminin />
                </td>
                <td className="!py-0.5">{actions(s)}</td>
              </tr>
            ))}
            liste={triees.map((s) => (
              <li key={s.id} className="flex items-center gap-1 py-2 pr-1 pl-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{s.nom}</p>
                  <p className="text-petit text-encre-2">{pathologies(s)}</p>
                  <p className="mt-1 flex items-center gap-2 text-petit">
                    <Actif actif={s.active} feminin />
                    {s.nombre_cas} cas
                  </p>
                </div>
                {actions(s)}
              </li>
            ))}
          />
        )}
      </Panneau>
      <Fenetre ouverte={!!edition} fermer={() => setEdition(null)} titre={edition?.specialite ? "Modifier la spécialité" : "Ajouter une spécialité"}>
        {edition && <FormulaireSpecialite specialite={edition.specialite} fermer={() => setEdition(null)} />}
      </Fenetre>
      <Confirmation
        ouverte={!!bascule}
        titre={bascule?.active ? "Désactiver la spécialité" : "Activer la spécialité"}
        action={bascule?.active ? "Désactiver" : "Activer"}
        danger={!!bascule?.active}
        enCours={modifier.isPending}
        erreur={modifier.error}
        fermer={() => setBascule(null)}
        confirmer={confirmer}
      >
        Les cas validés de <strong>{bascule?.nom}</strong> {bascule?.active ? "ne seront plus proposés" : "seront de nouveau proposés"} aux apprenants.
      </Confirmation>
    </>
  );
}
