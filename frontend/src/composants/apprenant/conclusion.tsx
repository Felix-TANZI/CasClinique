"use client";

import { ClipboardCheck, Plus, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Alerte, Bouton, BoutonIcone, Case, Champ, Fenetre, ZoneTexte } from "@/composants/ui";
import { SaisieDiagnostic, type Seance } from "@/contrats";

export const CONFIANCES = { 1: "Pas sûr", 2: "Peu sûr", 3: "Assez sûr", 4: "Très sûr" } as const;
export type Brouillon = Omit<SaisieDiagnostic, "confiance"> & { confiance: number | null; autre: string };
export const BROUILLON_VIDE: Brouillon = { diagnostic: "", differentiels: [], justification: "", conduites: [], confiance: null, autre: "" };

type Erreurs = Partial<Record<keyof SaisieDiagnostic, string>>;
const meme = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

type Props = {
  seance: Seance;
  brouillon: Brouillon;
  changer: (valeurs: Partial<Brouillon>) => void;
  soumettre: (saisie: SaisieDiagnostic) => void;
  enCours: boolean;
  erreur: string | null;
  listeDiagnostics: string;
};

export function Conclusion({ seance, brouillon, changer, soumettre, enCours, erreur, listeDiagnostics }: Props) {
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [aConfirmer, setAConfirmer] = useState<SaisieDiagnostic | null>(null);
  const formulaire = useRef<HTMLFormElement>(null);
  const { diagnostic, differentiels, justification, conduites, confiance, autre } = brouillon;
  const complet = differentiels.length >= 6;
  const reprises = seance.hypotheses.filter((h) => !meme(h, diagnostic) && !differentiels.some((d) => meme(d, h)));

  const ajouter = (nom: string) => {
    const propre = nom.trim();
    if (propre.length < 2 || complet) return;
    changer({ autre: "", differentiels: differentiels.some((d) => meme(d, propre)) ? differentiels : [...differentiels, propre] });
  };

  const verifier = (e: FormEvent) => {
    e.preventDefault();
    const lu = SaisieDiagnostic.safeParse({ diagnostic, differentiels, justification, conduites, confiance: confiance ?? 0 });
    if (lu.success) {
      setErreurs({});
      setAConfirmer(lu.data);
      return;
    }
    const nouvelles: Erreurs = {};
    for (const { path, message } of lu.error.issues) nouvelles[path[0] as keyof SaisieDiagnostic] ??= message;
    setErreurs(nouvelles);
    const premier = (["diagnostic", "justification", "conduites", "confiance"] as const).find((c) => nouvelles[c]);
    if (premier) formulaire.current?.querySelector<HTMLElement>(`[name="${premier}"]`)?.focus();
  };

  return (
    <form ref={formulaire} noValidate onSubmit={verifier} className="flex flex-col gap-4">
      {erreur && <Alerte ton="rouge">{erreur}</Alerte>}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <Champ
            libelle="Diagnostic retenu"
            name="diagnostic"
            list={listeDiagnostics}
            value={diagnostic}
            onChange={(e) => changer({ diagnostic: e.target.value })}
            maxLength={120}
            autoComplete="off"
            erreur={erreurs.diagnostic}
          />
          <fieldset className="flex min-w-0 flex-col gap-1.5">
            <legend className="mb-1 text-petit font-semibold">Diagnostics différentiels (six au maximum)</legend>
            {differentiels.length > 0 && (
              <ul className="flex flex-col">
                {differentiels.map((d) => (
                  <li key={d} className="flex items-center gap-2 border-b border-filet">
                    <span className="min-w-0 flex-1 break-words">{d}</span>
                    <BoutonIcone libelle={`Retirer le différentiel ${d}`} icone={X} cote="basGauche" onClick={() => changer({ differentiels: differentiels.filter((x) => x !== d) })} />
                  </li>
                ))}
              </ul>
            )}
            {reprises.length > 0 && !complet && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-petit text-encre-2">Reprendre :</span>
                {reprises.map((h) => (
                  <Bouton key={h} icone={Plus} className="max-w-full !whitespace-normal" onClick={() => ajouter(h)}>
                    {h}
                  </Bouton>
                ))}
              </div>
            )}
            <div className="flex items-end gap-2">
              <Champ
                libelle="Autre différentiel"
                classe="flex-1"
                list={listeDiagnostics}
                value={autre}
                onChange={(e) => changer({ autre: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault(); // Entrée ajoute le différentiel au lieu de soumettre le diagnostic.
                  ajouter(autre);
                }}
                maxLength={120}
                autoComplete="off"
                disabled={complet}
              />
              <Bouton icone={Plus} disabled={complet || autre.trim().length < 2} onClick={() => ajouter(autre)}>
                Ajouter
              </Bouton>
            </div>
          </fieldset>
          <ZoneTexte
            libelle="Justification"
            name="justification"
            aide="Quels éléments du dossier soutiennent votre diagnostic ? Lesquels écartent les autres ?"
            rows={4}
            value={justification}
            onChange={(e) => changer({ justification: e.target.value })}
            maxLength={2000}
            erreur={erreurs.justification}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <fieldset aria-describedby={erreurs.conduites ? "erreur-conduites" : undefined}>
            <legend className="mb-1 text-petit font-semibold">Conduite à tenir</legend>
            {seance.conduites_proposees.map(({ id, libelle }) => (
              <Case
                key={id}
                name="conduites"
                libelle={libelle}
                checked={conduites.includes(id)}
                onChange={(e) => changer({ conduites: e.target.checked ? [...conduites, id] : conduites.filter((c) => c !== id) })}
              />
            ))}
            {erreurs.conduites && (
              <p id="erreur-conduites" className="text-petit text-rouge">
                {erreurs.conduites}
              </p>
            )}
          </fieldset>
          <fieldset aria-describedby={erreurs.confiance ? "erreur-confiance" : undefined}>
            <legend className="mb-1 text-petit font-semibold">Êtes-vous sûr de votre diagnostic ?</legend>
            <div className="flex flex-wrap gap-x-4">
              {([1, 2, 3, 4] as const).map((n) => (
                <label key={n} className="flex items-center gap-1.5 py-1 pointer-coarse:py-2.5">
                  <input type="radio" name="confiance" className="size-4 accent-bleu" checked={confiance === n} onChange={() => changer({ confiance: n })} />
                  {CONFIANCES[n]}
                </label>
              ))}
            </div>
            {erreurs.confiance && (
              <p id="erreur-confiance" className="text-petit text-rouge">
                {erreurs.confiance}
              </p>
            )}
          </fieldset>
        </div>
      </div>
      <Bouton type="submit" variante="principal" icone={ClipboardCheck} enCours={enCours} className="self-end">
        Soumettre
      </Bouton>
      <Fenetre
        ouverte={aConfirmer !== null}
        fermer={() => setAConfirmer(null)}
        titre="Terminer la séance ?"
        pied={
          <>
            <Bouton onClick={() => setAConfirmer(null)}>Continuer à chercher</Bouton>
            <Bouton
              variante="principal"
              onClick={() => {
                if (aConfirmer) soumettre(aConfirmer);
                setAConfirmer(null);
              }}
            >
              Terminer et voir le bilan
            </Bouton>
          </>
        }
      >
        <p>
          Votre diagnostic : <strong>{aConfirmer?.diagnostic}</strong>.
        </p>
        <p className="mt-2">Vous ne pourrez plus le modifier ensuite.</p>
      </Fenetre>
    </form>
  );
}
