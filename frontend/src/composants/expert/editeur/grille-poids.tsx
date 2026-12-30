"use client";

import { cx } from "@/lib/classes";
import { changerPoids, hypotheses } from "./brouillon";
import { ChampCas, Origine } from "./champ-cas";
import { useEditeur } from "./contexte";
import { BoutonRetirer } from "./lignes";

const VALEURS = [3, 2, 1, 0, -1, -2, -3];
const signe = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0");

// Une ligne par indice, une colonne par hypothèse : bleu pour, rouge contre, toujours avec le signe.
export function GrillePoids() {
  const { brouillon, changer } = useEditeur();
  const { indices_cles } = brouillon.contenu.solution;
  if (indices_cles.length === 0) return <p className="text-encre-2 italic">Non disponible</p>;
  const noms = hypotheses(brouillon.contenu).map((nom, i) => nom.trim() || (i === 0 ? "Diagnostic à nommer" : `Différentiel n° ${i}`));
  return (
    <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Poids des indices par hypothèse">
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">Poids de −3, contre, à +3, pour</caption>
        <thead className="text-petit">
          <tr>
            <th scope="col" className="min-w-36 bg-white pr-2 pb-1 align-bottom font-semibold max-md:sticky max-md:left-0 max-md:z-10 md:min-w-52">Indice clé</th>
            {noms.map((nom, i) => (
              <th key={i} scope="col" className={cx("w-20 min-w-20 px-1 pb-1 align-bottom font-semibold hyphens-auto break-words", i === 0 && "text-bleu")}>
                {nom}
              </th>
            ))}
            <th scope="col" className="w-8"><span className="sr-only">Action</span></th>
          </tr>
        </thead>
        <tbody>
          {indices_cles.map((indice, i) => (
            <tr key={indice.id} className="border-t border-filet align-top [&>td]:py-1.5">
              <td className="bg-white pr-2 max-md:sticky max-md:left-0 max-md:z-10">
                <ChampCas chemin={`solution.indices_cles.${i}.libelle`} libelle="Indice clé" nom={`Indice clé n° ${i + 1}`} masque />
                <Origine champ={`solution.indices_cles.${i}`} />
              </td>
              {indice.poids.map(({ valeur }, j) => (
                <td key={j} className="px-1">
                  <select
                    aria-label={`Poids de l’indice n° ${i + 1} pour ${noms[j]}`}
                    value={valeur}
                    onChange={(e) => changer((b) => changerPoids(b, i, j, Number(e.target.value)))}
                    className={cx(
                      "commande w-full rounded-commande border px-1 text-center font-semibold disabled:opacity-60",
                      valeur > 0 && "border-bleu bg-bleu-pale text-bleu-fonce",
                      valeur < 0 && "border-rouge bg-rouge-pale text-rouge-fonce",
                      valeur === 0 && "border-bord bg-white text-encre-2",
                    )}
                  >
                    {VALEURS.map((v) => (
                      <option key={v} value={v} className="bg-white text-encre">
                        {signe(v)}
                      </option>
                    ))}
                  </select>
                </td>
              ))}
              <td>
                <BoutonRetirer liste="solution.indices_cles" rang={i} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
