"use client";

import { Check, ChevronDown, ChevronUp, CircleAlert, ClipboardCheck, Plus } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Alerte, Bouton, Case, Fenetre, ZoneTexte } from "@/composants/ui";
import { SaisieDiagnostic, type Seance } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { cx } from "@/lib/classes";
import { CONFIANCES } from "@/lib/libelles";
import { ChampSuggestions } from "./champ-suggestions";
import { cleTexte, DIFFERENTIELS_MAX } from "./libelles";
import { Puce } from "./puce";

export const SAISIE_VIDE: SaisieDiagnostic = { diagnostic: "", differentiels: [], justification: "", conduites: [], confiance: 0 };

type Erreurs = Partial<Record<keyof SaisieDiagnostic, string>>;
const lireErreurs = (saisie: SaisieDiagnostic): Erreurs => {
  const lu = SaisieDiagnostic.safeParse(saisie);
  const erreurs: Erreurs = {};
  if (!lu.success) for (const { path, message } of lu.error.issues) erreurs[path[0] as keyof SaisieDiagnostic] ??= message;
  return erreurs;
};
export const etapesRemplies = (saisie: SaisieDiagnostic) => {
  const erreurs = lireErreurs(saisie);
  return (["diagnostic", "justification", "conduites", "confiance"] as const).filter((champ) => !erreurs[champ]).length;
};

function Groupe({ legende, erreur, classe, contenu, children }: { legende: string; erreur?: string; classe?: string; contenu?: string; children: ReactNode }) {
  const id = useId();
  return (
    <fieldset className={cx("min-w-0", classe)} aria-describedby={erreur ? id : undefined} data-erreur={erreur ? "" : undefined}>
      <legend className="text-petit font-semibold">{legende}</legend>
      <div className={contenu}>{children}</div>
      {erreur && (
        <p id={id} className="flex items-center gap-1 text-petit text-rouge">
          <CircleAlert size={12} aria-hidden className="shrink-0" />
          {erreur}
        </p>
      )}
    </fieldset>
  );
}

type Proprietes = {
  seance: Seance;
  diagnostics: string[];
  saisie: SaisieDiagnostic;
  changer: (partie: Partial<SaisieDiagnostic>) => void;
  soumettre: (saisie: SaisieDiagnostic) => Promise<void>;
};

export function Conclusion({ seance, diagnostics, saisie, changer, soumettre }: Proprietes) {
  const id = useId();
  const formulaire = useRef<HTMLFormElement>(null);
  const [ouverte, setOuverte] = useState(false);
  const [tentee, setTentee] = useState(false);
  const [ajout, setAjout] = useState("");
  const [aConfirmer, setAConfirmer] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [echec, setEchec] = useState<string | null>(null);

  const cleDiagnostic = cleTexte(saisie.diagnostic);
  const reponse = { ...saisie, differentiels: saisie.differentiels.filter((d) => cleTexte(d) !== cleDiagnostic) };
  const erreurs = tentee ? lireErreurs(reponse) : {};
  const candidats = [...new Set([...seance.hypotheses, ...saisie.differentiels])].filter((h) => cleTexte(h) !== cleDiagnostic);
  const complet = saisie.differentiels.length >= DIFFERENTIELS_MAX;
  const sansExamen = !seance.examens.some((e) => e.demande);
  const envisagees = new Set([...seance.hypotheses, reponse.diagnostic, ...reponse.differentiels].map(cleTexte));
  const uneSeule = envisagees.size <= 1;

  const basculer = <T,>(liste: T[], valeur: T) => (liste.includes(valeur) ? liste.filter((v) => v !== valeur) : [...liste, valeur]);
  const ajouterDifferentiel = (texte: string) => {
    const nom = texte.trim();
    if (nom.length < 2 || complet) return;
    if (![...saisie.differentiels, saisie.diagnostic].some((d) => cleTexte(d) === cleTexte(nom))) changer({ differentiels: [...saisie.differentiels, nom] });
    setAjout("");
  };
  const verifier = () => {
    flushSync(() => setTentee(true));
    if (SaisieDiagnostic.safeParse(reponse).success) {
      setEchec(null);
      setAConfirmer(true);
    } else formulaire.current?.querySelector<HTMLElement>("[aria-invalid=true], [data-erreur] input")?.focus();
  };
  const envoyer = async () => {
    setEnCours(true);
    setEchec(null);
    try {
      await soumettre(SaisieDiagnostic.parse(reponse));
    } catch (e) {
      setEchec(messageErreur(e));
      setEnCours(false);
    }
  };

  return (
    <section aria-label="Conclusion" className="flex min-w-0 flex-col rounded-panneau border border-filet bg-white max-lg:h-full">
      <h2 className="max-lg:hidden">
        <button
          type="button"
          aria-expanded={ouverte}
          aria-controls={id}
          onClick={() => setOuverte(!ouverte)}
          className="flex h-10 w-full items-center gap-2 rounded-panneau px-3 text-left -outline-offset-2 hover:bg-bleu-pale"
        >
          <ClipboardCheck size={16} aria-hidden className="text-bleu" />
          <span className="font-semibold">Conclusion</span>
          <span className="min-w-0 flex-1 truncate text-encre-2">{!ouverte && saisie.diagnostic}</span>
          <span className="text-petit text-encre-2">{etapesRemplies(saisie)}/4 champs</span>
          {ouverte ? <ChevronDown size={16} aria-hidden /> : <ChevronUp size={16} aria-hidden />}
        </button>
      </h2>
      <form
        id={id}
        ref={formulaire}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          verifier();
        }}
        className={cx("flex min-h-0 flex-1 flex-col lg:border-t lg:border-filet", !ouverte && "lg:hidden")}
      >
        <div className="relative grid min-h-0 flex-1 gap-4 p-3 max-lg:auto-rows-max max-lg:overflow-y-auto lg:min-h-60 lg:grid-cols-[5fr_5fr_7fr]">
          <div className="flex min-w-0 flex-col gap-2">
            <ChampSuggestions
              libelle="Diagnostic"
              placeholder="Diagnostic retenu"
              erreur={erreurs.diagnostic}
              valeur={saisie.diagnostic}
              changer={(diagnostic) => changer({ diagnostic })}
              choisir={(diagnostic) => changer({ diagnostic })}
              options={diagnostics}
              versLeBasSurMobile
            />
            {seance.hypotheses.length > 0 && (
              <div role="group" aria-label="Reprendre une hypothèse" className="flex flex-wrap gap-1">
                {seance.hypotheses.map((nom) => (
                  <Puce key={nom} title={nom} aria-pressed={cleTexte(nom) === cleDiagnostic} onClick={() => changer({ diagnostic: nom })}>
                    {nom}
                  </Puce>
                ))}
              </div>
            )}
            <Groupe legende={`Différentiels (${reponse.differentiels.length}/${DIFFERENTIELS_MAX})`} erreur={erreurs.differentiels} contenu="mt-1 flex flex-col gap-1.5">
              {candidats.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {candidats.map((nom) => {
                    const retenu = saisie.differentiels.includes(nom);
                    return (
                      <Puce
                        key={nom}
                        title={nom}
                        icone={retenu ? Check : Plus}
                        aria-pressed={retenu}
                        disabled={!retenu && complet}
                        onClick={() => changer({ differentiels: basculer(saisie.differentiels, nom) })}
                      >
                        {nom}
                      </Puce>
                    );
                  })}
                </div>
              )}
              {!complet && (
                <ChampSuggestions
                  libelle="Ajouter un différentiel"
                  libelleMasque
                  placeholder="Ajouter un différentiel"
                  valeur={ajout}
                  changer={setAjout}
                  choisir={ajouterDifferentiel}
                  options={diagnostics.filter((d) => cleTexte(d) !== cleDiagnostic && !saisie.differentiels.includes(d))}
                  versLeBasSurMobile
                />
              )}
            </Groupe>
          </div>
          <ZoneTexte
            libelle="Justification"
            aide="Dites ce qui soutient votre diagnostic et ce qui le contredit."
            erreur={erreurs.justification}
            maxLength={2000}
            rows={5}
            className="lg:flex-1 lg:resize-none"
            value={saisie.justification}
            onChange={(e) => changer({ justification: e.target.value })}
          />
          <div className="relative min-w-0">
            <Groupe
              legende={`Conduites à tenir (${saisie.conduites.length})`}
              erreur={erreurs.conduites}
              classe="lg:absolute lg:inset-0 lg:flex lg:flex-col"
              contenu="relative min-h-0 flex-1 lg:mt-1 lg:overflow-y-auto lg:rounded-commande lg:border lg:border-filet lg:px-2"
            >
              {seance.conduites_proposees.map(({ id: cible, libelle }) => (
                <Case key={cible} libelle={libelle} checked={saisie.conduites.includes(cible)} onChange={() => changer({ conduites: basculer(saisie.conduites, cible) })} />
              ))}
            </Groupe>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-end justify-between gap-x-4 gap-y-2 border-t border-filet px-3 py-2">
          <Groupe legende="Confiance dans ce diagnostic" erreur={erreurs.confiance} contenu="flex flex-wrap gap-x-4">
            {CONFIANCES.map((nom, i) => (
              <label key={nom} className="flex items-center gap-1.5 py-0.5 pointer-coarse:py-2">
                <input type="radio" name={`${id}-confiance`} className="size-4 accent-bleu" checked={saisie.confiance === i + 1} onChange={() => changer({ confiance: i + 1 })} />
                {nom}
              </label>
            ))}
          </Groupe>
          <Bouton type="submit" variante="principal" className="max-sm:w-full">
            Soumettre
          </Bouton>
        </div>
      </form>
      <Fenetre
        ouverte={aConfirmer}
        fermer={() => !enCours && setAConfirmer(false)}
        titre="Soumettre la conclusion ?"
        pied={
          <>
            <Bouton onClick={() => setAConfirmer(false)} disabled={enCours}>
              Revenir au cas
            </Bouton>
            <Bouton variante="principal" enCours={enCours} onClick={envoyer}>
              Soumettre
            </Bouton>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {echec && <Alerte ton="rouge">{echec}</Alerte>}
          <p>
            Diagnostic : <strong>{saisie.diagnostic}</strong>. Vous ne pourrez plus le modifier.
          </p>
          {(sansExamen || uneSeule) && (
            <Alerte>
              <p className="font-semibold">Qu’est-ce qui pourrait contredire votre diagnostic ?</p>
              <p>{[sansExamen && "Aucun examen complémentaire demandé.", uneSeule && "Une seule hypothèse envisagée."].filter(Boolean).join(" ")}</p>
            </Alerte>
          )}
        </div>
      </Fenetre>
    </section>
  );
}
