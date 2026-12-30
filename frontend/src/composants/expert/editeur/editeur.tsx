"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Alerte, Bouton, BoutonLien, Chargement, EtatErreur, useAvis } from "@/composants/ui";
import type { CasDetail } from "@/contrats";
import { ErreurRequete, messageErreur } from "@/lib/api";
import { cx } from "@/lib/classes";
import { useCas, useCorrigerCas, useDeciderCas, useSpecialites } from "@/lib/requetes";
import { BarreActions } from "./barre-actions";
import { blocageValidation, estModifie, ouvrir, sectionsModifiees, verifier, versCorrection, type Brouillon } from "./brouillon";
import { LISTE_SOURCES } from "./champ-cas";
import { ContexteEditeur } from "./contexte";
import { FenetreAbandon, FenetreConflit, FenetreRejet, FenetreSignalement } from "./fenetres";
import { useGarde } from "./garde";
import { Historique } from "./historique";
import { Navigation } from "./navigation";
import { PanneauSection } from "./sections";
import { groupeDe, sectionDe, type Section } from "./structure";
import { PanneauSuspects } from "./suspects";

export function EditeurCas({ id, retour }: { id: string; retour: string }) {
  const requete = useCas(id);
  if (requete.data) return <Editeur key={id} recu={requete.data} relire={requete.refetch} retour={retour} />;
  if (requete.isPending) return <Chargement libelle="Ouverture du cas" />;
  const refuse = requete.error instanceof ErreurRequete && [403, 404].includes(requete.error.statut);
  return (
    <>
      <h1 className="sr-only">Cas indisponible</h1>
      <EtatErreur message={messageErreur(requete.error)} reessayer={refuse ? undefined : () => void requete.refetch()} />
      <BoutonLien href={retour} className="ml-3">Retour à la liste</BoutonLien>
    </>
  );
}

const instant = (cas: CasDetail) => Date.parse(cas.modifie_le);
const NEUF = { erreursVisibles: false, commentaire: "" };
type FenetreOuverte = "rejet" | "signalement" | "conflit" | "annulation" | null;
type Lecture = { data?: CasDetail; error: Error | null };

function Editeur({ recu, relire, retour }: { recu: CasDetail; relire: () => Promise<Lecture>; retour: string }) {
  const annoncer = useAvis();
  const specialites = useSpecialites();
  const correction = useCorrigerCas(recu.id);
  const decision = useDeciderCas(recu.id);
  const [etat, setEtat] = useState(() => ({ cas: recu, brouillon: ouvrir(recu), ...NEUF }));
  const [section, setSection] = useState<Section>("motif");
  const [cible, setCible] = useState<{ chemin: string } | null>(null);
  const [fenetre, setFenetre] = useState<FenetreOuverte>(null);
  const formulaire = useRef<HTMLDivElement>(null);

  const { cas, brouillon, commentaire } = etat;
  const origine = useMemo(() => ouvrir(cas), [cas]);
  const modifie = useMemo(() => estModifie(brouillon, origine), [brouillon, origine]);
  const sections = useMemo(() => sectionsModifiees(brouillon, origine), [brouillon, origine]);
  const erreurs = useMemo(() => (etat.erreursVisibles ? verifier(brouillon) : {}), [brouillon, etat.erreursVisibles]);
  const garde = useGarde(modifie);

  const charger = (nouveau: CasDetail) => setEtat({ cas: nouveau, brouillon: ouvrir(nouveau), ...NEUF });
  const perime = instant(recu) > instant(cas);
  // Une version plus récente ne remplace jamais une saisie en cours.
  if (perime && !modifie) charger(recu);

  useEffect(() => {
    if (!cible) return;
    const zone = formulaire.current;
    const element = zone?.querySelector<HTMLElement>(`[data-chemin=${JSON.stringify(cible.chemin)}]`) ?? zone?.querySelector<HTMLElement>(`[data-chemin^=${JSON.stringify(cible.chemin)}]`);
    element?.scrollIntoView({ block: "center" });
    element?.focus({ preventScroll: true });
  }, [cible]);

  const changer = (etape: (b: Brouillon) => Brouillon) => setEtat((e) => ({ ...e, brouillon: etape(e.brouillon) }));
  const aller = (chemin: string) => {
    setSection(sectionDe(chemin.replace("#source", "")));
    setCible({ chemin });
  };
  const choisir = (s: Section) => {
    setSection(s);
    formulaire.current?.querySelector(`[data-section=${s}]`)?.scrollIntoView({ block: "nearest" });
  };
  const surErreur = (cause: unknown) => {
    if (cause instanceof ErreurRequete && cause.statut === 409) setFenetre("conflit");
    else annoncer(messageErreur(cause), "erreur");
  };

  const enregistrer = () => {
    const chemins = Object.keys(verifier(brouillon));
    if (chemins[0]) {
      setEtat((e) => ({ ...e, erreursVisibles: true }));
      aller(chemins[0]);
      return annoncer(chemins.length > 1 ? `${chemins.length} champs à corriger avant d’enregistrer.` : "Un champ à corriger avant d’enregistrer.", "erreur");
    }
    correction.mutate(versCorrection(brouillon, cas.version, commentaire), {
      onSuccess: (nouveau) => {
        charger(nouveau);
        annoncer("Modifications enregistrées.");
      },
      onError: surErreur,
    });
  };
  const decider = (choix: "valide" | "rejete", motif: string | null) =>
    decision.mutate(
      { version: cas.version, decision: choix, commentaire: motif },
      {
        onSuccess: (nouveau) => {
          charger(nouveau);
          setFenetre(null);
          annoncer(choix === "valide" ? "Cas validé." : "Cas rejeté.");
        },
        onError: surErreur,
      },
    );
  const recharger = async () => {
    setFenetre(null);
    const { data, error } = await relire();
    if (error || !data) return annoncer(messageErreur(error), "erreur");
    charger(data);
    annoncer("Dernière version affichée.");
  };

  const occupe = correction.isPending || decision.isPending;
  const blocage = blocageValidation(cas, modifie);
  const calage = modifie ? "lg:top-21" : blocage ? "lg:top-17" : "lg:top-11";
  const suspects = cas.champs_suspects.filter((s) => !s.traite && !brouillon.traites.includes(s.id));
  return (
    <ContexteEditeur value={{ brouillon, changer, erreurs, suspects, aller }}>
      <div className="relative">
      <BarreActions
        cas={cas}
        retour={retour}
        modifie={modifie}
        blocage={blocage}
        enCours={correction.isPending ? "enregistrer" : decision.isPending ? "decider" : null}
        commentaire={commentaire}
        commenter={(texte) => setEtat((e) => ({ ...e, commentaire: texte }))}
        enregistrer={enregistrer}
        valider={() => decider("valide", null)}
        rejeter={() => setFenetre("rejet")}
        signaler={() => setFenetre("signalement")}
        annuler={() => setFenetre("annulation")}
      />
      {perime && modifie && !occupe && (
        <div className="mb-3">
          <Alerte ton="rouge" action={<Bouton onClick={() => setFenetre("conflit")}>Voir les choix</Bouton>}>
            Une version plus récente de ce cas existe. Votre saisie ne pourra pas être enregistrée.
          </Alerte>
        </div>
      )}
      <div className="grid items-start gap-3 lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_18rem]">
        <div className={cx("lg:sticky", calage)}>
          <Navigation active={section} choisir={choisir} />
        </div>
        <fieldset disabled={occupe} className="min-w-0 max-lg:order-last lg:max-xl:row-span-2">
          <legend className="sr-only">Contenu du cas</legend>
          <div ref={formulaire} className="flex flex-col gap-3">
            {groupeDe(section).map((s) => (
              <div key={s} data-section={s} className="scroll-mt-28">
                <PanneauSection section={s} specialite={specialites.data?.find((x) => x.id === cas.specialite_id)} />
              </div>
            ))}
          </div>
          <datalist id={LISTE_SOURCES}>
            {brouillon.contenu.solution.sources.map((s, i) => <option key={i} value={[s.titre, s.organisme, s.annee].filter(Boolean).join(", ")} />)}
          </datalist>
        </fieldset>
        <fieldset disabled={occupe} className={cx("flex min-w-0 flex-col gap-3 max-lg:order-first xl:sticky", calage)}>
          <legend className="sr-only">Relecture</legend>
          <PanneauSuspects suspects={cas.champs_suspects} />
          <div className="max-lg:hidden">
            <Historique versions={cas.historique} />
          </div>
        </fieldset>
      </div>
      <div className="mt-3 lg:hidden">
        <Historique versions={cas.historique} />
      </div>
      </div>
      <FenetreRejet ouverte={fenetre === "rejet"} fermer={() => setFenetre(null)} version={cas.version} enCours={decision.isPending} rejeter={(motif) => decider("rejete", motif)} />
      <FenetreSignalement ouverte={fenetre === "signalement"} fermer={() => setFenetre(null)} casId={cas.id} contenu={cas.contenu} />
      <FenetreConflit ouverte={fenetre === "conflit"} fermer={() => setFenetre(null)} sections={sections} recharger={() => void recharger()} />
      <FenetreAbandon
        ouverte={fenetre === "annulation"}
        fermer={() => setFenetre(null)}
        titre="Annuler les modifications ?"
        sections={sections}
        action="Annuler les modifications"
        confirmer={() => {
          charger(cas);
          setFenetre(null);
        }}
      />
      <FenetreAbandon ouverte={garde.demande} fermer={garde.rester} titre="Quitter sans enregistrer ?" sections={sections} action="Quitter" confirmer={garde.quitter} />
    </ContexteEditeur>
  );
}
