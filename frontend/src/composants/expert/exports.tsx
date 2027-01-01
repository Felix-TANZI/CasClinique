"use client";

import { Download, FileJson, Table2 } from "lucide-react";
import { useCallback, useState } from "react";
import { Alerte, Bouton, EnTete, Panneau, useAvis } from "@/composants/ui";
import { ErreurApi, type FiltreCas } from "@/contrats";
import { ErreurRequete, messageErreur } from "@/lib/api";
import { adresseExport, useListeCas } from "@/lib/requetes";
import { Filtres } from "./liste-cas";

type Format = "json" | "csv";

// Lu avant d'être enregistré : une erreur du service ne doit pas devenir un faux fichier.
async function telecharger(format: Format, filtre: Partial<FiltreCas>) {
  const reponse = await fetch(adresseExport(format, filtre)).catch(() => {
    throw new ErreurRequete(0, "hors_ligne", "Connexion impossible. Vérifiez votre réseau puis réessayez.");
  });
  if (!reponse.ok) {
    const lu = ErreurApi.safeParse(await reponse.json().catch(() => null));
    throw new ErreurRequete(reponse.status, lu.data?.code ?? "inconnue", lu.data?.message ?? "L’export a échoué. Réessayez.");
  }
  const nom = /filename="?([\w.-]+)"?/.exec(reponse.headers.get("content-disposition") ?? "")?.[1] ?? `cas.${format}`;
  const adresse = URL.createObjectURL(await reponse.blob());
  const lien = document.createElement("a");
  lien.href = adresse;
  lien.download = nom;
  lien.click();
  setTimeout(() => URL.revokeObjectURL(adresse), 10_000);
  return nom;
}

export function Exports({ specialite }: { specialite: string | null }) {
  const [filtre, setFiltre] = useState<Partial<FiltreCas>>({});
  const [enCours, setEnCours] = useState<Format | null>(null);
  const [erreur, setErreur] = useState<string>();
  const annoncer = useAvis();
  const changer = useCallback((modifs: Partial<FiltreCas>) => setFiltre((f) => ({ ...f, ...modifs })), []);
  const apercu = useListeCas({ ...filtre, taille: 1 });
  const total = apercu.data?.total;
  const exporter = async (format: Format) => {
    setEnCours(format);
    setErreur(undefined);
    try {
      annoncer(`Fichier ${await telecharger(format, filtre)} téléchargé.`);
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setEnCours(null);
    }
  };
  return (
    <>
      <EnTete titre="Exports" detail="Cas anonymisés de votre spécialité." />
      <Panneau titre="Choisir les cas" icone={Download}>
        <div className="flex flex-col gap-3">
          <Filtres filtre={filtre} changer={changer} specialite={specialite} />
          {apercu.error ? <Alerte ton="rouge">{messageErreur(apercu.error)}</Alerte> : <p aria-live="polite">{total === undefined ? "Calcul du nombre de cas…" : total === 0 ? "Aucun cas ne correspond." : `${total} cas à exporter.`}</p>}
          {erreur && <Alerte ton="rouge">{erreur}</Alerte>}
          <div className="flex flex-wrap gap-2">
            <Bouton variante="principal" icone={FileJson} disabled={!total || !!enCours} enCours={enCours === "json"} onClick={() => void exporter("json")}>Exporter en JSON</Bouton>
            <Bouton icone={Table2} disabled={!total || !!enCours} enCours={enCours === "csv"} onClick={() => void exporter("csv")}>Exporter en CSV</Bouton>
          </div>
          <p className="text-petit text-encre-2">Le JSON garde le cas entier. Le CSV s’ouvre dans un tableur. Chaque export est noté dans le journal avec votre nom.</p>
        </div>
      </Panneau>
    </>
  );
}
