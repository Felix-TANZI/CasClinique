"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { createContext, useContext, useState, type ReactNode } from "react";
import { Bouton, BoutonIcone, Champ, Etiquette, ZoneTexte } from "@/composants/ui";
import * as m from "./modele";

type Editeur = {
  b: m.Brouillon;
  changer: (f: (b: m.Brouillon) => m.Brouillon) => void;
  erreurs: Record<string, string>;
  allerA: (champ: string) => void;
};
const Contexte = createContext<Editeur | null>(null);
export const FournisseurEditeur = Contexte.Provider;
export function useEditeur() {
  const editeur = useContext(Contexte);
  if (!editeur) throw new Error("useEditeur s'emploie dans l'éditeur de cas.");
  return editeur;
}

// Provenance d'un champ : auteur et source d'un ajout, absence dans le dossier d'origine.
export function Provenance({ unite }: { unite: string }) {
  const { b, changer } = useEditeur();
  const [ouverte, setOuverte] = useState(false);
  const p = m.provenanceDe(b, unite);
  if (!p || p.statut === "present") return null;
  if (p.statut === "absent") return <p className="text-petit text-encre-2 italic">Absent du dossier d’origine</p>;
  const nom = m.libelleChamp(unite);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-petit text-bleu-fonce">
      <span>Ajouté par {p.auteur ?? "vous"}</span>
      {ouverte || unite in b.origines ? (
        <Champ
          libelle={`Source : ${nom}`}
          libelleMasque
          placeholder="Source médicale de cet ajout"
          classe="min-w-48 flex-1"
          className="!h-7"
          maxLength={300}
          value={p.source ?? ""}
          onChange={(e) => changer((x) => m.indiquerSource(x, unite, e.target.value))}
        />
      ) : (
        <>
          <span className="min-w-0 wrap-anywhere">{p.source ? `Source : ${p.source}` : "Source non indiquée"}</span>
          <button type="button" aria-label={`Modifier la source : ${nom}`} title="Modifier la source" onClick={() => setOuverte(true)} className="inline-flex size-6 items-center justify-center rounded-commande text-bleu hover:bg-bleu-pale">
            <Pencil size={12} aria-hidden />
          </button>
        </>
      )}
    </div>
  );
}

export function Texte({ chemin, libelle, long, lignes, libelleMasque, classe, liste }: { chemin: string; libelle: string; long?: boolean; lignes?: number; libelleMasque?: boolean; classe?: string; liste?: string }) {
  const { b, changer, erreurs } = useEditeur();
  const commun = {
    libelle,
    libelleMasque,
    erreur: erreurs[chemin],
    value: (m.lire(b.contenu, chemin) as string | null | undefined) ?? "",
    "data-champ": chemin,
  };
  const saisir = (valeur: string) => changer((x) => m.modifier(x, chemin, valeur));
  return (
    <div className={classe ?? "flex min-w-0 flex-col gap-1"}>
      {long ? (
        <ZoneTexte {...commun} rows={lignes ?? 2} onChange={(e) => saisir(e.target.value)} />
      ) : (
        <Champ {...commun} list={liste} onChange={(e) => saisir(e.target.value)} />
      )}
      {m.unite(chemin) === chemin && <Provenance unite={chemin} />}
    </div>
  );
}

// `seul` : la section ne contient que le champ du même chemin, qui montre déjà sa provenance.
export function Section({ chemin, titre, compte, ajouter, aide, seul, children }: { chemin: string; titre: string; seul?: boolean; compte?: number; ajouter?: { libelle: string; action: () => void }; aide?: string; children: ReactNode }) {
  const { erreurs } = useEditeur();
  return (
    <section data-champ={chemin} tabIndex={-1} aria-label={titre} className="rounded-panneau border border-filet bg-white">
      <header className="flex min-h-10 flex-wrap items-center gap-2 border-b border-filet px-3 py-1">
        <h3 className="font-semibold">{titre}</h3>
        {compte !== undefined && <Etiquette>{compte}</Etiquette>}
        {ajouter && (
          <Bouton variante="discret" icone={Plus} className="ml-auto" onClick={ajouter.action}>
            {ajouter.libelle}
          </Bouton>
        )}
      </header>
      <div className="flex flex-col gap-3 p-3">
        {aide && <p className="text-encre-2">{aide}</p>}
        {erreurs[chemin] && !seul && <p className="text-petit text-rouge">{erreurs[chemin]}</p>}
        {compte === 0 ? <p className="text-encre-2 italic">Rien n’est renseigné.</p> : children}
        {!seul && <Provenance unite={chemin} />}
      </div>
    </section>
  );
}

export function Retirer({ libelle, action }: { libelle: string; action: () => void }) {
  return <BoutonIcone libelle={libelle} icone={Trash2} cote="basGauche" onClick={action} />;
}

export type Colonne = { cle: string; libelle: string; long?: boolean; classe?: string };

// Liste d'éléments à plusieurs champs : symptômes, maladies, constantes…
export function ListeObjets({ chemin, titre, singulier, colonnes, creer, apres }: { chemin: string; titre: string; singulier: string; colonnes: Colonne[]; creer: () => object; apres?: (base: string) => ReactNode }) {
  const { b, changer, allerA } = useEditeur();
  const elements = m.lire(b.contenu, chemin) as unknown[];
  const ajouter = () => {
    changer((x) => m.ajouter(x, chemin, creer()));
    allerA(`${chemin}.${elements.length}.${colonnes[0]!.cle}`);
  };
  return (
    <Section chemin={chemin} titre={titre} compte={elements.length} ajouter={{ libelle: `Ajouter ${singulier}`, action: ajouter }}>
      <ul className="flex flex-col gap-3">
        {elements.map((_, i) => {
          const base = `${chemin}.${i}`;
          return (
            <li key={i} className="border-b border-filet pb-3 last:border-0 last:pb-0">
              <div role="group" aria-label={m.libelleChamp(base)} className="flex flex-col gap-2">
              <div className="flex items-start gap-2">
                <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
                  {colonnes.map(({ cle, libelle, long, classe }) => (
                    <Texte key={cle} chemin={`${base}.${cle}`} libelle={libelle} long={long} classe={classe} />
                  ))}
                  {apres?.(base)}
                </div>
                <Retirer libelle={`Retirer ${m.libelleChamp(base)}`} action={() => changer((x) => m.retirer(x, chemin, i))} />
              </div>
              <Provenance unite={base} />
            </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

// Liste de textes simples. Un texte laissé vide n'est pas enregistré.
export function ListeTextes({ chemin, titre, singulier, long, aide, liste }: { chemin: string; titre: string; singulier: string; long?: boolean; aide?: string; liste?: string }) {
  const { b, changer, allerA } = useEditeur();
  const elements = m.lire(b.contenu, chemin) as string[];
  const ajouter = () => {
    changer((x) => m.ajouter(x, chemin, ""));
    allerA(`${chemin}.${elements.length}`);
  };
  return (
    <Section chemin={chemin} titre={titre} compte={elements.length} aide={aide} ajouter={{ libelle: `Ajouter ${singulier}`, action: ajouter }}>
      <ul className="flex flex-col gap-2">
        {elements.map((_, i) => (
          <li key={i} className="flex items-start gap-2">
            <Texte chemin={`${chemin}.${i}`} libelle={m.libelleChamp(`${chemin}.${i}`)} libelleMasque long={long} liste={liste} classe="flex min-w-0 flex-1 flex-col gap-1" />
            <Retirer libelle={`Retirer ${m.libelleChamp(`${chemin}.${i}`)}`} action={() => changer((x) => m.retirer(x, chemin, i))} />
          </li>
        ))}
      </ul>
    </Section>
  );
}
