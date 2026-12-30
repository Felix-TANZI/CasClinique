"use client";

import { FileQuestion } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { BoutonLien, Chargement, Difficulte, EtatErreur, EtatVide, Etiquette } from "@/composants/ui";
import type { Rubrique, SaisieDiagnostic, Seance } from "@/contrats";
import { ErreurRequete, messageErreur } from "@/lib/api";
import { cx } from "@/lib/classes";
import { useDiagnostics, useSeance, useSoumettre } from "@/lib/requetes";
import { BarreOnglets, type CleOnglet } from "./barre-onglets";
import { Conclusion, etapesRemplies, SAISIE_VIDE } from "./conclusion";
import { Dialogue } from "./dialogue";
import { Dossier, idRubrique } from "./dossier";
import { Examens } from "./examens";
import { Hypotheses } from "./hypotheses";
import { Indices } from "./indices";
import { useSeanceActive } from "./use-seance-active";

const LARGE = "(min-width: 64rem)";
const suivreLargeur = (prevenir: () => void) => {
  const requete = window.matchMedia(LARGE);
  requete.addEventListener("change", prevenir);
  return () => requete.removeEventListener("change", prevenir);
};
const useOnglets = () => useSyncExternalStore(suivreLargeur, () => !window.matchMedia(LARGE).matches, () => false);

export function EcranSeance({ id }: { id: string }) {
  const routeur = useRouter();
  const { data: seance, error, refetch } = useSeance(id);
  const soumettre = useSoumettre(id);
  const [envoyee, setEnvoyee] = useState(false);
  const terminee = envoyee || seance?.statut === "terminee";

  useEffect(() => {
    if (terminee) routeur.replace(`/apprenant/seance/${encodeURIComponent(id)}/bilan`);
  }, [terminee, id, routeur]);

  if (terminee) return <Chargement libelle="Ouverture du bilan" />;
  if (seance)
    return (
      <SeanceOuverte
        seance={seance}
        soumettre={async (saisie) => {
          await soumettre.mutateAsync(saisie);
          setEnvoyee(true);
        }}
      />
    );
  if (error instanceof ErreurRequete && [403, 404].includes(error.statut))
    return (
      <EtatVide titre="Séance introuvable" icone={FileQuestion}>
        <p className="mb-2">Elle n’existe pas ou appartient à un autre compte.</p>
        <BoutonLien href="/apprenant">Tableau de bord</BoutonLien>
      </EtatVide>
    );
  if (error) return <EtatErreur message={messageErreur(error)} reessayer={() => void refetch()} />;
  return <Chargement libelle="Chargement de la séance" />;
}

function SeanceOuverte({ seance, soumettre }: { seance: Seance; soumettre: (saisie: SaisieDiagnostic) => Promise<void> }) {
  const { cas, decouvertes, messages, examens, examens_physiques: physiques, hypotheses } = seance;
  const etapes = useSeanceActive(seance.id);
  const { data: diagnostics = [] } = useDiagnostics();
  const enOnglets = useOnglets();
  const [onglet, setOnglet] = useState<CleOnglet>("dialogue");
  const [vues, setVues] = useState(decouvertes.length);
  const [saisie, setSaisie] = useState(SAISIE_VIDE);

  const changerOnglet = (cle: CleOnglet) => {
    if (cle === "dossier" || onglet === "dossier") setVues(decouvertes.length);
    setOnglet(cle);
  };
  const montrer = (type: "examen_physique" | "examen", nom: string) => {
    const trouvee = decouvertes.find((d) => d.libelle === nom)?.rubrique;
    const rubrique: Rubrique = trouvee ?? (type === "examen" ? "examens_complementaires" : "constantes");
    flushSync(() => changerOnglet("dossier"));
    document.getElementById(idRubrique(rubrique))?.focus();
  };
  const panneau = (cle: CleOnglet, classe: string) => ({
    id: `panneau-${cle}`,
    className: cx("min-h-0 min-w-0", classe, onglet !== cle && "max-lg:hidden"),
    ...(enOnglets && { role: "tabpanel", "aria-labelledby": `onglet-${cle}` }),
  });
  const demandes = [...physiques, ...examens].filter((e) => e.demande).length;

  return (
    <div className="flex h-full min-h-96 flex-col gap-2">
      <div className="flex shrink-0 items-center gap-2">
        <h1 className="min-w-0 truncate text-titre font-bold" title={cas.motif}>
          {cas.motif}
        </h1>
        <Difficulte niveau={cas.difficulte} />
        {cas.fictif && <Etiquette>Cas fictif</Etiquette>}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <Indices aides={seance.aides} pointsRetires={seance.points_retires} suggeree={seance.aide_suggeree} demander={etapes.aider} />
        </div>
      </div>
      <BarreOnglets
        actif={onglet}
        changer={changerOnglet}
        onglets={[
          { cle: "dossier", libelle: "Dossier", compteur: decouvertes.length, unite: "informations", nouveau: onglet !== "dossier" && decouvertes.length > vues },
          { cle: "dialogue", libelle: "Dialogue", compteur: messages.filter((m) => m.auteur === "apprenant").length, unite: "questions" },
          { cle: "examens", libelle: "Examens", compteur: demandes, unite: "demandés" },
          { cle: "conclure", libelle: "Conclure", compteur: `${etapesRemplies(saisie)}/4`, unite: "champs" },
        ]}
      />
      <p aria-live="polite" className="sr-only">
        {etapes.annonce}
      </p>
      <div className={cx("grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-2 lg:grid-cols-[minmax(0,6fr)_minmax(0,8fr)_minmax(0,7fr)]", onglet === "conclure" && "max-lg:hidden")}>
        <div {...panneau("dossier", "")}>
          <Dossier motif={cas.motif} decouvertes={decouvertes} nouvelles={etapes.nouvelles} />
        </div>
        <div {...panneau("dialogue", "")}>
          <Dialogue messages={messages} questionner={etapes.questionner} visible={onglet === "dialogue"} />
        </div>
        <div {...panneau("examens", "flex flex-col gap-2")}>
          <Examens
            physiques={physiques}
            complementaires={examens}
            decouvertes={decouvertes}
            enAttente={etapes.enAttente}
            demander={(type, cible) => void etapes.agir({ type, cible })}
            montrer={montrer}
          />
          <Hypotheses
            hypotheses={hypotheses}
            diagnostics={diagnostics}
            enAttente={etapes.enAttente}
            ajouter={(cible) => etapes.agir({ type: "ajouter_hypothese", cible })}
            retirer={(cible) => void etapes.agir({ type: "retirer_hypothese", cible })}
          />
        </div>
      </div>
      <div {...panneau("conclure", "max-lg:flex-1 lg:shrink-0")}>
        <Conclusion seance={seance} diagnostics={diagnostics} saisie={saisie} changer={(partie) => setSaisie((s) => ({ ...s, ...partie }))} soumettre={soumettre} />
      </div>
    </div>
  );
}
