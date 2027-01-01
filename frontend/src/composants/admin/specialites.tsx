"use client";

import { Pencil, Plus, Power, PowerOff } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Alerte, Bouton, BoutonIcone, Champ, Chargement, EnTete, EtatErreur, EtatVide, Etiquette, Fenetre, Panneau, Tableau, useAvis, ZoneTexte } from "@/composants/ui";
import { SaisieSpecialite, type Specialite } from "@/contrats";
import { ErreurRequete, messageErreur } from "@/lib/api";
import { useCreerSpecialite, useModifierSpecialite, useSpecialites } from "@/lib/requetes";
import { Confirmation } from "./confirmation";
import { erreursParChamp, viserErreur } from "./erreurs";

export function Specialites() {
  const specialites = useSpecialites();
  const [edite, setEdite] = useState<Specialite | null>();
  const [bascule, setBascule] = useState<Specialite>();
  return (
    <>
      <EnTete titre="Spécialités" actions={<Bouton variante="principal" icone={Plus} onClick={() => setEdite(null)}>Ajouter une spécialité</Bouton>} />
      <Panneau corps="">
        {specialites.isPending ? (
          <Chargement libelle="Chargement des spécialités" />
        ) : specialites.isError ? (
          <EtatErreur message={messageErreur(specialites.error)} reessayer={() => specialites.refetch()} />
        ) : specialites.data.length === 0 ? (
          <EtatVide titre="Aucune spécialité">Ajoutez-en une pour pouvoir créer des comptes d’experts.</EtatVide>
        ) : (
          <Tableau legende="Spécialités" colonnes={["Nom", "Pathologies", "Cas", "État", "Actions"]}>
            {specialites.data.map((s) => (
              <tr key={s.id}>
                <td className="font-semibold">{s.nom}</td>
                <td className="min-w-60">{s.pathologies.join(", ") || <span className="text-encre-2">Aucune</span>}</td>
                <td>{s.nombre_cas}</td>
                <td>{s.active ? <Etiquette ton="bleu">Active</Etiquette> : <Etiquette>Désactivée</Etiquette>}</td>
                <td>
                  <span className="flex gap-1">
                    <BoutonIcone cote="basGauche" libelle={`Modifier ${s.nom}`} icone={Pencil} onClick={() => setEdite(s)} />
                    <BoutonIcone cote="basGauche" libelle={`${s.active ? "Désactiver" : "Réactiver"} ${s.nom}`} icone={s.active ? PowerOff : Power} onClick={() => setBascule(s)} />
                  </span>
                </td>
              </tr>
            ))}
          </Tableau>
        )}
      </Panneau>
      {edite !== undefined && <FenetreSpecialite specialite={edite} fermer={() => setEdite(undefined)} />}
      {bascule && <FenetreActivation specialite={bascule} fermer={() => setBascule(undefined)} />}
    </>
  );
}

function FenetreSpecialite({ specialite, fermer }: { specialite: Specialite | null; fermer: () => void }) {
  const id = useId();
  const annoncer = useAvis();
  const creer = useCreerSpecialite();
  const modifier = useModifierSpecialite();
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  const erreur = creer.error ?? modifier.error;
  const pris = erreur instanceof ErreurRequete && erreur.code === "specialite_existante" ? erreur.message : undefined;

  const envoyer = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const valeurs = new FormData(e.currentTarget);
    const pathologies = String(valeurs.get("pathologies")).split("\n").map((p) => p.trim()).filter(Boolean);
    const lu = SaisieSpecialite.safeParse({ nom: valeurs.get("nom"), pathologies });
    creer.reset();
    modifier.reset();
    if (!lu.success) {
      const nouvelles = erreursParChamp(lu.error);
      // Le schéma ne rédige pas ces messages : ils portent sur une ligne ou sur le nombre de lignes.
      if (nouvelles.pathologies) nouvelles.pathologies = "Cinquante pathologies au maximum, de 2 à 80 caractères chacune.";
      setErreurs(nouvelles);
      viserErreur(e.currentTarget, nouvelles);
      return;
    }
    setErreurs({});
    const onSuccess = () => {
      annoncer(specialite ? "Spécialité modifiée." : `Spécialité ${lu.data.nom} ajoutée.`);
      fermer();
    };
    if (specialite) modifier.mutate({ id: specialite.id, ...lu.data }, { onSuccess });
    else creer.mutate(lu.data, { onSuccess });
  };

  return (
    <Fenetre
      ouverte
      fermer={fermer}
      titre={specialite ? `Modifier ${specialite.nom}` : "Ajouter une spécialité"}
      pied={
        <>
          <Bouton onClick={fermer}>Annuler</Bouton>
          <Bouton type="submit" form={id} variante="principal" enCours={creer.isPending || modifier.isPending}>{specialite ? "Enregistrer" : "Ajouter"}</Bouton>
        </>
      }
    >
      <form id={id} method="post" noValidate onSubmit={envoyer} className="flex flex-col gap-3">
        {!!erreur && !pris && <Alerte ton="rouge">{messageErreur(erreur)}</Alerte>}
        <Champ libelle="Nom" name="nom" autoComplete="off" maxLength={60} defaultValue={specialite?.nom} erreur={erreurs.nom ?? pris} />
        <ZoneTexte libelle="Pathologies" name="pathologies" rows={6} defaultValue={specialite?.pathologies.join("\n")} aide="Une par ligne. Facultatif." erreur={erreurs.pathologies} />
      </form>
    </Fenetre>
  );
}

function FenetreActivation({ specialite: { id, nom, active }, fermer }: { specialite: Specialite; fermer: () => void }) {
  const modifier = useModifierSpecialite();
  const annoncer = useAvis();
  return (
    <Confirmation
      titre={active ? "Désactiver la spécialité" : "Réactiver la spécialité"}
      action={active ? "Désactiver" : "Réactiver"}
      danger={active}
      enCours={modifier.isPending}
      erreur={modifier.error}
      fermer={fermer}
      confirmer={() =>
        modifier.mutate({ id, active: !active }, {
          onSuccess: () => {
            annoncer(`${nom} : spécialité ${active ? "désactivée" : "réactivée"}.`);
            fermer();
          },
        })
      }
    >
      <p>{active ? `Les cas de ${nom} ne seront plus proposés aux apprenants. Ils sont conservés.` : `Les cas validés de ${nom} seront de nouveau proposés aux apprenants.`}</p>
    </Confirmation>
  );
}
