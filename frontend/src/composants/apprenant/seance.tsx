"use client";

import { ChevronDown, ChevronUp, ClipboardCheck } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { BoutonLien, Chargement, Difficulte, EnTete, EtatErreur, Etiquette, Onglets, Panneau, useAvis } from "@/composants/ui";
import type { SaisieDiagnostic, Seance } from "@/contrats";
import { ErreurRequete, messageErreur } from "@/lib/api";
import { useAgir, useDemanderAide, useDiagnostics, useQuestionner, useSeance, useSoumettre } from "@/lib/requetes";
import { BROUILLON_VIDE, Conclusion, type Brouillon } from "./conclusion";
import { Dialogue } from "./dialogue";
import { Dossier } from "./dossier";
import { Examens, Hypotheses, Indices } from "./explorer";

const LARGE = "(min-width: 64rem)";
function useGrandEcran() {
  return useSyncExternalStore(
    (prevenir) => {
      const requete = window.matchMedia(LARGE);
      requete.addEventListener("change", prevenir);
      return () => requete.removeEventListener("change", prevenir);
    },
    () => window.matchMedia(LARGE).matches,
    () => true,
  );
}

export function EcranSeance({ id }: { id: string }) {
  const routeur = useRouter();
  const { data, error, refetch } = useSeance(id);
  const terminee = data?.statut === "terminee";
  useEffect(() => {
    if (terminee) routeur.replace(`/apprenant/seance/${id}/bilan`);
  }, [terminee, id, routeur]);

  if (terminee) return <Chargement libelle="Ouverture du bilan" />;
  if (data) return <SeanceOuverte id={id} seance={data} />;
  if (!error) return <Chargement libelle="Ouverture du dossier" />;
  return (
    <>
      <EtatErreur message={messageErreur(error)} reessayer={() => void refetch()} />
      <div className="px-3">
        <BoutonLien href="/apprenant">Retour au tableau de bord</BoutonLien>
      </div>
    </>
  );
}

type Zone = "dossier" | "dialogue" | "explorer" | "conclure";

function SeanceOuverte({ id, seance }: { id: string; seance: Seance }) {
  const routeur = useRouter();
  const client = useQueryClient();
  const annoncer = useAvis();
  const grand = useGrandEcran();
  const listeDiagnostics = useId();
  const diagnostics = useDiagnostics();
  const agir = useAgir(id);
  const questionner = useQuestionner(id);
  const aider = useDemanderAide(id);
  const conclure = useSoumettre(id);
  // Les saisies vivent ici : changer d'onglet ou tourner le téléphone ne les efface pas.
  const [question, setQuestion] = useState("");
  const [brouillon, setBrouillon] = useState<Brouillon>(BROUILLON_VIDE);
  const [zone, setZone] = useState<Zone>("dialogue");
  const [deplie, setDeplie] = useState(false);

  // Une action à la fois : deux envois simultanés seraient refusés par le serveur.
  const occupe = agir.isPending || questionner.isPending || aider.isPending || conclure.isPending || conclure.isSuccess;
  const echec = (e: unknown) => {
    annoncer(messageErreur(e), "erreur");
    // 409 : la séance a changé ailleurs (autre onglet, séance terminée). On la relit.
    if (e instanceof ErreurRequete && e.statut === 409) void client.invalidateQueries({ queryKey: ["seance", id] });
  };

  const envoyer = (texte: string) => questionner.mutate({ texte }, { onSuccess: () => setQuestion(""), onError: echec });
  const faire: Parameters<typeof Examens>[0]["agir"] = (action, reussite) => agir.mutate(action, { onSuccess: reussite, onError: echec });
  const soumettre = (saisie: SaisieDiagnostic) =>
    conclure.mutate(saisie, { onSuccess: () => routeur.replace(`/apprenant/seance/${id}/bilan`), onError: echec });

  const dossier = <Dossier seance={seance} />;
  const dialogue = (
    <Dialogue
      messages={seance.messages}
      texte={question}
      changer={setQuestion}
      envoyer={envoyer}
      attente={questionner.isPending ? questionner.variables.texte : null}
      occupe={occupe}
    />
  );
  const explorer = (
    <div className="flex h-full flex-col gap-3 overflow-y-auto [&>*]:shrink-0">
      <Examens seance={seance} agir={faire} occupe={occupe} />
      <Hypotheses seance={seance} agir={faire} occupe={occupe} listeDiagnostics={listeDiagnostics} />
      <Indices seance={seance} demander={() => aider.mutate(undefined, { onError: echec })} enCours={aider.isPending} occupe={occupe} />
    </div>
  );
  const conclusion = (
    <Conclusion
      seance={seance}
      brouillon={brouillon}
      changer={(valeurs) => setBrouillon((b) => ({ ...b, ...valeurs }))}
      soumettre={soumettre}
      enCours={occupe}
      erreur={conclure.error ? messageErreur(conclure.error) : null}
      listeDiagnostics={listeDiagnostics}
    />
  );
  const onglet = (cle: Zone, libelle: string, contenu: ReactNode, compteur?: number) => ({
    cle,
    libelle,
    compteur: compteur || undefined,
    contenu: <div className="h-full pt-3">{contenu}</div>,
  });

  return (
    <div className="flex h-full min-h-96 flex-col">
      <EnTete
        titre={`Cas ${seance.cas.code}`}
        detail={
          <div className="flex flex-wrap items-center gap-2">
            <Etiquette>{seance.cas.specialite}</Etiquette>
            <Difficulte niveau={seance.cas.difficulte} />
            {seance.cas.fictif && <Etiquette ton="bleu">Cas fictif</Etiquette>}
            <span className="max-xl:hidden">{seance.raison_du_choix}</span>
          </div>
        }
      />
      <datalist id={listeDiagnostics}>
        {diagnostics.data?.map((d) => <option key={d} value={d} />)}
      </datalist>
      {grand ? (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="grid min-h-40 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] gap-3">
            {dossier}
            {dialogue}
            {explorer}
          </div>
          <section className="flex max-h-[60%] shrink-0 flex-col rounded-panneau border border-filet bg-white">
            <h2>
              <button
                type="button"
                aria-expanded={deplie}
                onClick={() => setDeplie(!deplie)}
                className="flex h-10 w-full items-center gap-2 px-3 text-left font-semibold hover:bg-bleu-pale"
              >
                <ClipboardCheck size={16} aria-hidden className="text-bleu" />
                Conclure : diagnostic, justification et conduite à tenir
                {deplie ? <ChevronDown size={16} aria-hidden className="ml-auto" /> : <ChevronUp size={16} aria-hidden className="ml-auto" />}
              </button>
            </h2>
            {deplie && <div className="min-h-0 overflow-y-auto border-t border-filet p-3">{conclusion}</div>}
          </section>
        </div>
      ) : (
        <Onglets<Zone>
          libelle="Zones de la séance"
          className="flex-1"
          actif={zone}
          changer={setZone}
          onglets={[
            onglet("dossier", "Dossier", dossier, seance.decouvertes.length),
            onglet("dialogue", "Dialogue", dialogue),
            onglet("explorer", "Explorer", explorer),
            onglet("conclure", "Conclure", <Panneau className="h-full" corps="overflow-y-auto p-3">{conclusion}</Panneau>),
          ]}
        />
      )}
    </div>
  );
}
