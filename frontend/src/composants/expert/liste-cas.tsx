"use client";

import { ArrowDown, ArrowUp, RotateCcw, ScanSearch } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Bouton, Champ, Chargement, Difficulte, EnTete, EtatErreur, EtatVide, Etiquette, Panneau, Selecteur, Tableau } from "@/composants/ui";
import { FiltreCas } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { dateHeure, DIFFICULTES, RUBRIQUES, STATUTS_CAS } from "@/lib/libelles";
import { useListeCas, useSpecialites } from "@/lib/requetes";
import { EtiquetteStatut, Pagination } from "./commun";

const COLONNES: { libelle: string; tri?: FiltreCas["tri"] }[] = [
  { libelle: "Code", tri: "code" },
  { libelle: "Motif" },
  { libelle: "Pathologie", tri: "pathologie" },
  { libelle: "Difficulté", tri: "difficulte" },
  { libelle: "Statut" },
  { libelle: "À compléter" },
  { libelle: "Modifié le", tri: "modifie_le" },
];

// Filtres partagés par la liste et les exports.
export function Filtres({ filtre, changer, specialite }: { filtre: Partial<FiltreCas>; changer: (f: Partial<FiltreCas>) => void; specialite: string | null }) {
  const specialites = useSpecialites();
  const pathologies = specialites.data?.find((s) => s.id === specialite)?.pathologies ?? [];
  const [recherche, setRecherche] = useState(filtre.recherche ?? "");
  const [vue, setVue] = useState(filtre.recherche ?? "");
  const [envoyee, setEnvoyee] = useState("");
  // Filtre changé d'ailleurs (effacement, retour) : le champ suit. S'il vient d'ici, la frappe continue.
  if ((filtre.recherche ?? "") !== vue) {
    setVue(filtre.recherche ?? "");
    if ((filtre.recherche ?? "") !== envoyee) setRecherche(filtre.recherche ?? "");
  }
  useEffect(() => {
    const valeur = recherche.trim();
    if (valeur === (filtre.recherche ?? "")) return;
    const attente = setTimeout(() => {
      setEnvoyee(valeur);
      changer({ recherche: valeur || undefined });
    }, 300);
    // Un lien suivi pendant l'attente l'emporte : changer l'adresse ensuite annulerait son ouverture.
    const suivre = (e: MouseEvent) => {
      if (!e.ctrlKey && !e.metaKey && e.target instanceof Element && e.target.closest("a[href]")) clearTimeout(attente);
    };
    window.addEventListener("click", suivre, true);
    return () => {
      clearTimeout(attente);
      window.removeEventListener("click", suivre, true);
    };
  }, [recherche, filtre.recherche, changer]);
  return (
    <div role="search" aria-label="Filtrer les cas" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <Champ libelle="Recherche" type="search" placeholder="Code, pathologie, motif" maxLength={100} value={recherche} onChange={(e) => setRecherche(e.target.value)} />
      <Selecteur libelle="Statut" value={filtre.statut ?? ""} onChange={(e) => changer({ statut: (e.target.value || undefined) as FiltreCas["statut"] })}>
        <option value="">Tous</option>
        {Object.entries(STATUTS_CAS).map(([cle, nom]) => (
          <option key={cle} value={cle}>{nom}</option>
        ))}
      </Selecteur>
      <Selecteur libelle="Pathologie" value={filtre.pathologie ?? ""} onChange={(e) => changer({ pathologie: e.target.value || undefined })}>
        <option value="">Toutes</option>
        {[...new Set([...pathologies, ...(filtre.pathologie ? [filtre.pathologie] : [])])].map((p) => (
          <option key={p} value={p}>{p}</option>
        ))}
      </Selecteur>
      <Selecteur libelle="Difficulté" value={filtre.difficulte ?? ""} onChange={(e) => changer({ difficulte: Number(e.target.value) || undefined })}>
        <option value="">Toutes</option>
        {Object.entries(DIFFICULTES).map(([n, nom]) => (
          <option key={n} value={n}>{nom}</option>
        ))}
      </Selecteur>
    </div>
  );
}

/** Filtres lus dans l'adresse : ils survivent à l'ouverture d'un cas. Une valeur invalide est ignorée. */
export function lireFiltre(parametres: URLSearchParams): FiltreCas {
  const valeurs = Object.fromEntries([...parametres].filter(([, v]) => v));
  const lu = FiltreCas.safeParse(valeurs);
  if (lu.success) return lu.data;
  for (const { path } of lu.error.issues) delete valeurs[String(path[0])];
  return FiltreCas.parse(valeurs);
}

export function ListeCas({ specialite }: { specialite: string | null }) {
  const chemin = usePathname();
  const filtre = lireFiltre(useSearchParams());
  const cas = useListeCas(filtre);
  const changer = (modifs: Partial<FiltreCas>) => {
    const p = new URLSearchParams();
    for (const [cle, v] of Object.entries({ ...filtre, page: 1, ...modifs })) if (v !== undefined && v !== "") p.set(cle, String(v));
    window.history.replaceState(null, "", `${chemin}?${p}`);
  };
  const trier = (tri: FiltreCas["tri"]) => changer({ tri, ordre: filtre.tri === tri && filtre.ordre === "asc" ? "desc" : "asc" });
  const filtres = !!(filtre.recherche || filtre.statut || filtre.pathologie || filtre.difficulte);
  const effacer = () => changer({ recherche: undefined, statut: undefined, pathologie: undefined, difficulte: undefined });

  return (
    <>
      <EnTete
        titre="Cas de votre spécialité"
        detail={cas.data && <span aria-live="polite">{cas.data.total} cas</span>}
        actions={filtres && <Bouton variante="discret" icone={RotateCcw} onClick={effacer}>Effacer les filtres</Bouton>}
      />
      <div className="mb-3">
        <Filtres filtre={filtre} changer={changer} specialite={specialite} />
      </div>
      <Panneau corps="p-0">
        {cas.isPending ? (
          <Chargement libelle="Chargement des cas" />
        ) : cas.error ? (
          <EtatErreur message={messageErreur(cas.error)} reessayer={() => void cas.refetch()} />
        ) : cas.data.elements.length === 0 ? (
          <EtatVide titre="Aucun cas à afficher">{filtres ? "Aucun cas ne correspond à ces filtres." : filtre.page > 1 ? "Cette page est vide." : "Les cas arriveront après une extraction lancée par l’administrateur."}</EtatVide>
        ) : (
          <Tableau
            legende="Cas de votre spécialité"
            colonnes={COLONNES.map(({ libelle, tri }) => {
              if (!tri) return libelle;
              const actif = filtre.tri === tri;
              const Fleche = filtre.ordre === "asc" ? ArrowUp : ArrowDown;
              return (
                <button key={tri} type="button" onClick={() => trier(tri)} aria-label={`Trier par ${libelle.toLowerCase()}${actif ? (filtre.ordre === "asc" ? ", tri croissant" : ", tri décroissant") : ""}`} className="inline-flex h-8 items-center gap-1 font-semibold hover:text-encre">
                  {libelle}
                  {actif && <Fleche size={12} aria-hidden />}
                </button>
              );
            })}
          >
            {cas.data.elements.map((c) => (
              <tr key={c.id}>
                <td className="whitespace-nowrap">
                  <Link href={`/expert/cas/${c.id}`} className="font-semibold text-bleu underline">{c.code}</Link>
                </td>
                <td className="min-w-56">{c.motif}</td>
                <td>{c.pathologie}</td>
                <td><Difficulte niveau={c.difficulte} /></td>
                <td><EtiquetteStatut statut={c.statut} /></td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    {c.champs_suspects_restants > 0 && (
                      <Etiquette ton="rouge" icone={ScanSearch}>
                        {c.champs_suspects_restants} {c.champs_suspects_restants > 1 ? "champs suspects" : "champ suspect"}
                      </Etiquette>
                    )}
                    {c.rubriques_manquantes.length > 0 && (
                      <span className="text-petit text-encre-2">Manque : {c.rubriques_manquantes.map((r) => RUBRIQUES[r].toLowerCase()).join(", ")}</span>
                    )}
                  </div>
                </td>
                <td className="whitespace-nowrap"><time dateTime={c.modifie_le}>{dateHeure(c.modifie_le)}</time></td>
              </tr>
            ))}
          </Tableau>
        )}
        {cas.data && <Pagination page={filtre.page} taille={filtre.taille} total={cas.data.total} changer={(page) => changer({ page })} />}
      </Panneau>
    </>
  );
}
