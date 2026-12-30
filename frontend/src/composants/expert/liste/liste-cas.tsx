"use client";

import { ChevronLeft, ChevronRight, RotateCcw, SearchX, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bouton, BoutonIcone, Champ, Chargement, Difficulte, EnTete, EtatErreur, EtatVide, Etiquette, Panneau, Selecteur, Tableau } from "@/composants/ui";
import type { CasResume } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { DIFFICULTES, RUBRIQUES, STATUTS_CAS, dateHeure } from "@/lib/libelles";
import { useListeCas, useSpecialites } from "@/lib/requetes";
import { EtiquetteStatut } from "../statut-cas";
import { TAILLE, lireAdresse, modifierAdresse, versFiltre, type Adresse } from "./filtre";

const TRIS: [string, string][] = [
  ["modifie_le:desc", "Plus récents d’abord"],
  ["modifie_le:asc", "Plus anciens d’abord"],
  ["pathologie:asc", "Pathologie, de A à Z"],
  ["difficulte:asc", "Du plus facile au plus difficile"],
  ["difficulte:desc", "Du plus difficile au plus facile"],
  ["code:asc", "Code"],
];
const DELAI_RECHERCHE = 300;

export function usePathologies() {
  const tous = useListeCas({ taille: 100 });
  return [...new Set(tous.data?.elements.map((c) => c.pathologie))].sort((a, b) => a.localeCompare(b, "fr"));
}

type Changer = (changements: Partial<Record<keyof Adresse, string>>) => void;

function Filtres({ adresse, changer }: { adresse: Adresse; changer: Changer }) {
  const pathologies = usePathologies();
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(minuterie.current), []);
  const rechercher = (texte: string) => {
    clearTimeout(minuterie.current);
    minuterie.current = setTimeout(() => changer({ recherche: texte.trim() }), DELAI_RECHERCHE);
  };
  const { pathologie } = adresse;
  return (
    <div role="search" aria-label="Filtrer les cas" className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-[minmax(12rem,2fr)_minmax(9rem,1.4fr)_minmax(8rem,1fr)_minmax(8rem,1fr)_minmax(11rem,1.4fr)]">
      <Champ
        classe="max-lg:col-span-2"
        type="search"
        libelle="Rechercher"
        placeholder="Code, motif ou pathologie"
        maxLength={100}
        defaultValue={adresse.recherche}
        onChange={(e) => rechercher(e.target.value)}
      />
      <Selecteur libelle="Pathologie" value={pathologie ?? ""} onChange={(e) => changer({ pathologie: e.target.value })}>
        <option value="">Toutes</option>
        {(pathologie && !pathologies.includes(pathologie) ? [pathologie, ...pathologies] : pathologies).map((p) => <option key={p}>{p}</option>)}
      </Selecteur>
      <Selecteur libelle="Difficulté" value={adresse.difficulte ?? ""} onChange={(e) => changer({ difficulte: e.target.value })}>
        <option value="">Toutes</option>
        {Object.entries(DIFFICULTES).map(([n, nom]) => <option key={n} value={n}>{nom}</option>)}
      </Selecteur>
      <Selecteur libelle="Statut" value={adresse.statut} onChange={(e) => changer({ statut: e.target.value })}>
        <option value="tous">Tous</option>
        {Object.entries(STATUTS_CAS).map(([cle, nom]) => <option key={cle} value={cle}>{nom}</option>)}
      </Selecteur>
      <Selecteur
        libelle="Tri"
        value={`${adresse.tri}:${adresse.ordre}`}
        onChange={(e) => {
          const [tri, ordre] = e.target.value.split(":");
          changer({ tri, ordre });
        }}
      >
        {TRIS.map(([valeur, nom]) => <option key={valeur} value={valeur}>{nom}</option>)}
      </Selecteur>
    </div>
  );
}

const Suspects = ({ nombre }: { nombre: number }) =>
  nombre > 0 ? <Etiquette ton="rouge" icone={TriangleAlert}>{nombre}<span className="sr-only"> à relire</span></Etiquette> : <span className="text-encre-2">Aucun</span>;

const nomsRubriques = (c: CasResume) => c.rubriques_manquantes.map((r) => RUBRIQUES[r]).join(", ");

function Resultats({ cas, lien }: { cas: CasResume[]; lien: (c: CasResume) => string }) {
  return (
    <>
      <div className="max-md:hidden">
        <Tableau legende="Cas de la spécialité" colonnes={["Code", "Motif", "Pathologie", "Difficulté", "Statut", "Suspects", "Rubriques manquantes", "Modifié le"]}>
          {cas.map((c) => (
            <tr key={c.id}>
              <td className="whitespace-nowrap">
                <Link href={lien(c)} className="inline-flex min-h-6 items-center font-semibold text-bleu underline-offset-2 hover:underline">{c.code}</Link>
              </td>
              <td className="min-w-48">{c.motif}</td>
              <td>{c.pathologie}</td>
              <td><Difficulte niveau={c.difficulte} /></td>
              <td><EtiquetteStatut statut={c.statut} /></td>
              <td><Suspects nombre={c.champs_suspects_restants} /></td>
              <td className="max-w-56 text-petit text-encre-2">{nomsRubriques(c) || "Aucune"}</td>
              <td className="whitespace-nowrap text-encre-2">{dateHeure(c.modifie_le)}</td>
            </tr>
          ))}
        </Tableau>
      </div>
      <ul aria-label="Cas de la spécialité" className="divide-y divide-filet md:hidden">
        {cas.map((c) => (
          <li key={c.id}>
            <Link href={lien(c)} className="flex flex-col gap-1 px-3 py-2 -outline-offset-2">
              <span className="flex items-center gap-2">
                <span className="font-semibold text-bleu">{c.code}</span>
                <EtiquetteStatut statut={c.statut} />
                <Difficulte niveau={c.difficulte} />
                {c.champs_suspects_restants > 0 && <Suspects nombre={c.champs_suspects_restants} />}
              </span>
              <span>{c.motif}</span>
              <span className="text-petit text-encre-2">
                {c.pathologie}, {dateHeure(c.modifie_le)}
                {c.rubriques_manquantes.length > 0 && `. Manque : ${nomsRubriques(c)}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export function ListeCas({ specialiteId }: { specialiteId: string | null }) {
  const routeur = useRouter();
  const parametres = useSearchParams();
  const adresse = lireAdresse(new URLSearchParams(parametres));
  const requete = useListeCas(versFiltre(adresse));
  const specialites = useSpecialites();
  const [remise, setRemise] = useState(0);

  const changer: Changer = (changements) => {
    // L'adresse du navigateur reste la référence, même après une recherche différée.
    const suite = modifierAdresse(new URLSearchParams(window.location.search), changements);
    routeur.replace(suite ? `/expert?${suite}` : "/expert", { scroll: false });
  };
  const effacer = () => {
    setRemise((n) => n + 1);
    routeur.replace("/expert?statut=tous", { scroll: false });
  };
  const lien = (c: CasResume) => `/expert/cas/${c.id}${parametres.size ? `?retour=${encodeURIComponent(parametres.toString())}` : ""}`;

  const { data } = requete;
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / TAILLE));
  return (
    <>
      <EnTete titre="Cas cliniques" detail={specialites.data?.find((s) => s.id === specialiteId)?.nom} />
      <Filtres key={remise} adresse={adresse} changer={changer} />
      <Panneau corps="">
        {requete.isPending && <Chargement libelle="Chargement des cas" />}
        {requete.isError && <EtatErreur message={messageErreur(requete.error)} reessayer={() => void requete.refetch()} />}
        {data && data.elements.length === 0 && (
          <EtatVide titre="Aucun cas ne correspond" icone={SearchX}>
            <Bouton icone={RotateCcw} onClick={effacer}>Afficher tous les cas</Bouton>
          </EtatVide>
        )}
        {data && data.elements.length > 0 && (
          <>
            <Resultats cas={data.elements} lien={lien} />
            <footer className="flex items-center justify-end gap-1 border-t border-filet px-3 py-1 text-petit text-encre-2">
              <p role="status" className="mr-auto">{data.total} cas</p>
              {pages > 1 && (
                <>
                  <BoutonIcone libelle="Page précédente" icone={ChevronLeft} cote="haut" disabled={adresse.page <= 1} onClick={() => changer({ page: String(adresse.page - 1) })} />
                  <span>Page {adresse.page} sur {pages}</span>
                  <BoutonIcone libelle="Page suivante" icone={ChevronRight} cote="haut" disabled={adresse.page >= pages} onClick={() => changer({ page: String(adresse.page + 1) })} />
                </>
              )}
            </footer>
          </>
        )}
      </Panneau>
    </>
  );
}
