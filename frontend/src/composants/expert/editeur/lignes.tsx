"use client";

import { Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { BoutonIcone } from "@/composants/ui";
import { cx } from "@/lib/classes";
import { ajouterLigne, lignes, retirerLigne } from "./brouillon";
import { ChampCas, Origine } from "./champ-cas";
import type { CheminTexte } from "./chemins";
import { useEditeur } from "./contexte";
import { LISTES, definition, sous, type CheminListe } from "./structure";

const cheminDe = (liste: CheminListe, rang: number, cle: string) => (cle ? `${liste}.${rang}.${cle}` : `${liste}.${rang}`) as CheminTexte;

export function BoutonAjouter({ liste }: { liste: CheminListe }) {
  const { brouillon, changer, aller } = useEditeur();
  const ajouter = () => {
    changer((b) => ajouterLigne(b, liste));
    aller(cheminDe(liste, lignes(brouillon.contenu, liste).length, definition(liste).colonnes[0]?.cle ?? ""));
  };
  return <BoutonIcone libelle={`Ajouter ${LISTES[liste].un}`} icone={Plus} cote="basGauche" data-chemin={liste} onClick={ajouter} />;
}

// Retirer une ligne décalerait les champs suspects suivants : ils se traitent d'abord.
export function BoutonRetirer({ liste, rang }: { liste: CheminListe; rang: number }) {
  const { changer, aller, suspects } = useEditeur();
  const bloque = suspects.some((s) => sous(s.champ, liste) && Number(s.champ.slice(liste.length + 1).split(".")[0]) >= rang);
  const retirer = () => {
    changer((b) => retirerLigne(b, liste, rang));
    aller(liste);
  };
  return (
    <BoutonIcone
      libelle={bloque ? "Traitez d’abord le champ suspect" : `Supprimer ${LISTES[liste].un.replace(/^une? /, "")} n° ${rang + 1}`}
      icone={Trash2}
      cote="basGauche"
      disabled={bloque}
      onClick={retirer}
    />
  );
}

export function SousTitre({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex min-h-8 items-center gap-2">
      <h3 className="flex-1 font-semibold">{children}</h3>
      {action}
    </div>
  );
}

// Liste d'un cas : une ligne par élément, suppression et provenance comprises.
export function Lignes({ liste, titre, complement }: { liste: CheminListe; titre?: boolean; complement?: (rang: number) => ReactNode }) {
  const { brouillon } = useEditeur();
  const { grille, colonnes } = definition(liste);
  const elements = lignes(brouillon.contenu, liste);
  const seule = colonnes.length === 1;
  return (
    <div>
      {titre && <SousTitre action={<BoutonAjouter liste={liste} />}>{LISTES[liste].titre}</SousTitre>}
      <Origine champ={liste} />
      {elements.length === 0 && <p className="text-encre-2 italic">Non disponible</p>}
      <ol className={seule ? cx("grid gap-x-3", grille) : "divide-y divide-filet"}>
        {elements.map((_, rang) => (
          <li key={rang} className={cx("flex items-start gap-1", seule ? "py-0.5" : "py-2 first:pt-0 last:pb-0")}>
            <div className="min-w-0 flex-1">
              <div className={cx(!seule && "grid gap-x-3 gap-y-2", !seule && grille)}>
                {colonnes.map(({ cle, libelle, classe }) => (
                  <ChampCas
                    key={cle}
                    chemin={cheminDe(liste, rang, cle)}
                    libelle={libelle}
                    masque={seule}
                    classe={classe}
                    nom={seule ? `${libelle} n° ${rang + 1}` : undefined}
                  />
                ))}
                {complement?.(rang)}
              </div>
              {!seule && <Origine champ={`${liste}.${rang}`} />}
            </div>
            <div className={cx(!seule && "mt-5")}>
              <BoutonRetirer liste={liste} rang={rang} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
