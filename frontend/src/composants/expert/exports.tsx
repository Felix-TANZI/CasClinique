"use client";

import { Download, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Alerte, Bouton, BoutonLien, EnTete, EtatErreur, Panneau, Selecteur } from "@/composants/ui";
import type { FiltreCas } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { DIFFICULTES, STATUTS_CAS } from "@/lib/libelles";
import { adresseExport, useListeCas } from "@/lib/requetes";
import { usePathologies } from "./liste/liste-cas";

type Choix = { statut: string; pathologie: string; difficulte: string; format: "csv" | "json" };

export function Exports() {
  const [choix, setChoix] = useState<Choix>({ statut: "valide", pathologie: "", difficulte: "", format: "csv" });
  const pathologies = usePathologies();
  const filtre: Partial<FiltreCas> = {
    statut: (choix.statut || undefined) as FiltreCas["statut"],
    pathologie: choix.pathologie || undefined,
    difficulte: choix.difficulte ? Number(choix.difficulte) : undefined,
  };
  const requete = useListeCas({ ...filtre, anonymise: "oui", taille: 1 });
  const tous = useListeCas({ ...filtre, taille: 1 });
  const total = requete.data?.total;
  const ecartes = total === undefined || !tous.data || requete.isPlaceholderData || tous.isPlaceholderData ? 0 : tous.data.total - total;
  const pret = total !== undefined && total > 0 && !requete.isPlaceholderData;
  const changer = (cle: keyof Choix) => (e: { target: { value: string } }) => setChoix({ ...choix, [cle]: e.target.value });
  return (
    <div className="relative max-w-4xl">
      <EnTete titre="Exporter les cas" />
      <Panneau corps="flex flex-col gap-3 p-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Selecteur libelle="Statut" value={choix.statut} onChange={changer("statut")}>
            <option value="">Tous</option>
            {Object.entries(STATUTS_CAS).map(([cle, nom]) => <option key={cle} value={cle}>{nom}</option>)}
          </Selecteur>
          <Selecteur libelle="Pathologie" value={choix.pathologie} onChange={changer("pathologie")}>
            <option value="">Toutes</option>
            {pathologies.map((p) => <option key={p}>{p}</option>)}
          </Selecteur>
          <Selecteur libelle="Difficulté" value={choix.difficulte} onChange={changer("difficulte")}>
            <option value="">Toutes</option>
            {Object.entries(DIFFICULTES).map(([n, nom]) => <option key={n} value={n}>{nom}</option>)}
          </Selecteur>
          <Selecteur libelle="Format" value={choix.format} onChange={changer("format")}>
            <option value="csv">CSV, tableur</option>
            <option value="json">JSON, complet</option>
          </Selecteur>
        </div>
        {choix.statut !== "valide" && (
          <Alerte ton="rouge">Ce choix peut inclure des cas non validés par un expert.</Alerte>
        )}
        {ecartes > 0 && (
          <Alerte>{ecartes > 1 ? `${ecartes} cas écartés : leurs` : "1 cas écarté : ses"} champs suspects restent à traiter.</Alerte>
        )}
        {requete.isError && <EtatErreur message={messageErreur(requete.error)} reessayer={() => void requete.refetch()} />}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p role="status" className="font-semibold">{total === undefined ? "Calcul du nombre de cas…" : total === 0 ? "Aucun cas concerné" : `${total} cas ${total > 1 ? "concernés" : "concerné"}`}</p>
          <p className="flex items-center gap-1.5 text-petit text-encre-2">
            <ShieldCheck size={14} aria-hidden className="shrink-0 text-bleu" /> Cas anonymisés seulement. Chaque export est journalisé.
          </p>
          <div className="ml-auto">
            {pret ? (
              <BoutonLien variante="principal" icone={Download} href={adresseExport(choix.format, filtre)} prefetch={false} download>Télécharger</BoutonLien>
            ) : (
              <Bouton variante="principal" icone={Download} disabled>Télécharger</Bouton>
            )}
          </div>
        </div>
      </Panneau>
    </div>
  );
}
