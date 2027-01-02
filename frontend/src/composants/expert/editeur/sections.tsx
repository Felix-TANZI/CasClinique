"use client";

import type { ReactNode } from "react";
import { Champ, Panneau, Selecteur, ZoneTexte } from "@/composants/ui";
import { Pertinence, type Difficulte, type Specialite } from "@/contrats";
import { DIFFICULTES } from "@/lib/libelles";
import { changerPertinence } from "./brouillon";
import { ChampCas, MarqueProvenance, Origine } from "./champ-cas";
import { useEditeur } from "./contexte";
import { GrillePoids } from "./grille-poids";
import { BoutonAjouter, Lignes, SousTitre } from "./lignes";
import { DONNEES_PERSONNELLES, HABITUDES, NIVEAUX_AIDE, OBSTETRICAUX, PERTINENCES, SECTIONS, type CheminListe, type Section } from "./structure";

function PertinenceExamen({ rang }: { rang: number }) {
  const { brouillon, changer } = useEditeur();
  const chemin = `examens_complementaires.${rang}.pertinence`;
  return (
    <div className="min-w-0">
      <div className="relative">
        <Selecteur
          libelle="Pertinence"
          value={brouillon.contenu.examens_complementaires[rang]?.pertinence}
          data-chemin={chemin}
          onChange={(e) => changer((b) => changerPertinence(b, rang, Pertinence.parse(e.target.value)))}
        >
          {Pertinence.options.map((p) => (
            <option key={p} value={p}>{PERTINENCES[p]}</option>
          ))}
        </Selecteur>
        <MarqueProvenance chemin={chemin} classe="absolute top-0 right-0" />
      </div>
      <Origine champ={chemin} />
    </div>
  );
}

function Classement({ specialite }: { specialite?: Specialite }) {
  const { brouillon, changer, erreurs } = useEditeur();
  return (
    <div className="grid gap-x-3 gap-y-2 sm:grid-cols-2">
      <div>
        <Champ
          libelle="Pathologie de classement"
          list="pathologies-connues"
          maxLength={80}
          value={brouillon.pathologie}
          erreur={erreurs.pathologie}
          data-chemin="pathologie"
          onChange={(e) => changer((b) => ({ ...b, pathologie: e.target.value }))}
        />
        <datalist id="pathologies-connues">{specialite?.pathologies.map((p) => <option key={p} value={p} />)}</datalist>
      </div>
      <div>
        <Selecteur
          libelle="Difficulté"
          value={brouillon.difficulte}
          data-chemin="difficulte"
          onChange={(e) => changer((b) => ({ ...b, difficulte: Number(e.target.value) as Difficulte }))}
        >
          {Object.entries(DIFFICULTES).map(([n, nom]) => (
            <option key={n} value={n}>{`${n} sur 3, ${nom.toLowerCase()}`}</option>
          ))}
        </Selecteur>
        <Origine champ="difficulte" />
      </div>
    </div>
  );
}

// Réglages du STI hors du dossier : une valeur par ligne.
function ListeLibre({ cle, libelle, aide }: { cle: "conduites_leurres" | "synonymes_diagnostic"; libelle: string; aide: string }) {
  const { brouillon, changer } = useEditeur();
  const valeur = brouillon[cle];
  if (valeur === null) return null;
  return <ZoneTexte libelle={libelle} aide={aide} rows={3} value={valeur} data-chemin={cle} onChange={(e) => changer((b) => ({ ...b, [cle]: e.target.value }))} />;
}

const Corps = ({ children }: { children: ReactNode }) => <div className="flex flex-col gap-3">{children}</div>;

// Listes placées seules dans leur panneau : le bouton d'ajout va dans l'en-tête.
const LISTES_SEULES: Partial<Record<Section, CheminListe>> = {
  symptomes: "symptomes",
  traitement_en_cours: "traitements_en_cours",
  constantes: "constantes",
  examen_physique: "examen_physique",
  examens_complementaires: "examens_complementaires",
};

function contenu(section: Section, specialite?: Specialite): ReactNode {
  switch (section) {
    case "motif":
      return <ChampCas chemin="motif" libelle="Motif" />;
    case "donnees_personnelles":
      return (
        <div className="grid grid-cols-2 gap-x-3 gap-y-2 lg:grid-cols-3">
          {DONNEES_PERSONNELLES.map(([cle, libelle]) => <ChampCas key={cle} chemin={`donnees_personnelles.${cle}`} libelle={libelle} />)}
        </div>
      );
    case "antecedents_familiaux":
      return <ChampCas chemin="antecedents_familiaux" libelle="Antécédents familiaux" lignes={2} />;
    case "antecedents_medicaux":
      return (
        <Corps>
          <Lignes liste="antecedents_medicaux.maladies" titre />
          <Lignes liste="antecedents_medicaux.allergies" titre />
          <Lignes liste="antecedents_medicaux.chirurgies" titre />
          <div>
            <SousTitre>Obstétricaux</SousTitre>
            <div className="grid grid-cols-2 gap-x-3">
              {OBSTETRICAUX.map(([cle, libelle]) => <ChampCas key={cle} chemin={`antecedents_medicaux.obstetricaux.${cle}`} libelle={libelle} />)}
            </div>
          </div>
        </Corps>
      );
    case "mode_de_vie":
      return (
        <Corps>
          <div className="grid gap-x-3 gap-y-2 sm:grid-cols-3">
            {HABITUDES.map(([cle, libelle]) => <ChampCas key={cle} chemin={`mode_de_vie.${cle}`} libelle={libelle} />)}
          </div>
          <Lignes liste="mode_de_vie.voyages" titre />
          <Lignes liste="mode_de_vie.activites_physiques" titre />
          <Lignes liste="mode_de_vie.addictions" titre />
        </Corps>
      );
    case "examens_complementaires":
      return <Lignes liste="examens_complementaires" complement={(rang) => <PertinenceExamen rang={rang} />} />;
    case "diagnostic":
      return (
        <Corps>
          <Classement specialite={specialite} />
          <ChampCas chemin="solution.diagnostic" libelle="Diagnostic retenu" />
          <ListeLibre cle="synonymes_diagnostic" libelle="Autres noms acceptés du diagnostic" aide="Un par ligne. Ils comptent comme une bonne réponse." />
          <Lignes liste="solution.differentiels" titre />
          <div>
            <SousTitre action={<BoutonAjouter liste="solution.indices_cles" />}>Indices clés et poids</SousTitre>
            <GrillePoids />
          </div>
        </Corps>
      );
    case "conduite":
      return (
        <Corps>
          <Lignes liste="solution.conduite_a_tenir" titre />
          <ListeLibre cle="conduites_leurres" libelle="Mauvaises conduites proposées" aide="Une par ligne. Elles sont mélangées aux bonnes dans le choix de l’apprenant." />
          <Lignes liste="solution.signes_gravite" titre />
        </Corps>
      );
    case "explication":
      return (
        <Corps>
          <ChampCas chemin="solution.explication" libelle="Explication du raisonnement" lignes={4} />
          <Lignes liste="solution.sources" titre />
        </Corps>
      );
    case "aides":
      return (
        <div className="grid gap-x-3 gap-y-2 lg:grid-cols-2">
          {NIVEAUX_AIDE.map((nom, i) => <ChampCas key={nom} chemin={`solution.aides.${i}`} libelle={`${i + 1}. ${nom}`} lignes={2} />)}
        </div>
      );
    default: {
      const liste = LISTES_SEULES[section];
      return liste && <Lignes liste={liste} />;
    }
  }
}

export function PanneauSection({ section, specialite }: { section: Section; specialite?: Specialite }) {
  const liste = LISTES_SEULES[section];
  return (
    <Panneau titre={SECTIONS[section].libelle} actions={liste && <BoutonAjouter liste={liste} />}>
      {contenu(section, specialite)}
    </Panneau>
  );
}
