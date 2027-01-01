"use client";

import { Plus } from "lucide-react";
import { Bouton, Champ, Selecteur } from "@/composants/ui";
import type { Pertinence } from "@/contrats";
import { DIFFICULTES } from "@/lib/libelles";
import { ListeObjets, ListeTextes, Provenance, Retirer, Section, Texte, useEditeur } from "./contexte";
import * as m from "./modele";

const PERTINENCES: Record<Pertinence, string> = { indispensable: "Indispensable", pertinent: "Pertinent", inutile: "Inutile" };
const AIDES = ["Orientation : quelle rubrique explorer", "Focalisation : quel élément observer", "Interprétation : ce que l’élément suggère", "Explication : la réponse justifiée"];
const POIDS = [
  [3, "+3, très en faveur"],
  [2, "+2, en faveur"],
  [1, "+1, un peu en faveur"],
  [0, "0, neutre"],
  [-1, "−1, un peu contre"],
  [-2, "−2, contre"],
  [-3, "−3, très contre"],
] as const;
const PILE = "flex flex-col gap-3 pt-3";

export function VoletDossier() {
  const { b } = useEditeur();
  const obstetrique = "antecedents_medicaux.obstetricaux";
  return (
    <div className={PILE}>
      <Section seul chemin="motif" titre="Motif de consultation">
        <Texte chemin="motif" libelle="Motif" libelleMasque long />
      </Section>
      <Section chemin="donnees_personnelles" titre="Données personnelles" aide="Restez général : une tranche d’âge et une catégorie de métier suffisent.">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Texte chemin="donnees_personnelles.age" libelle="Tranche d’âge" />
          <Texte chemin="donnees_personnelles.sexe" libelle="Sexe" />
          <Texte chemin="donnees_personnelles.etat_civil" libelle="État civil" />
          <Texte chemin="donnees_personnelles.profession" libelle="Profession" />
          <Texte chemin="donnees_personnelles.nombre_enfants" libelle="Nombre d’enfants" />
          <Texte chemin="donnees_personnelles.groupe_sanguin" libelle="Groupe sanguin" />
        </div>
      </Section>
      <ListeObjets
        chemin="symptomes"
        titre="Symptômes"
        singulier="un symptôme"
        creer={() => ({ nom: "", localisation: null, debut: null, frequence: null, duree: null, evolution: null, activite_declenchante: null, degre: null })}
        colonnes={[
          { cle: "nom", libelle: "Nom" },
          { cle: "localisation", libelle: "Localisation" },
          { cle: "debut", libelle: "Début" },
          { cle: "frequence", libelle: "Fréquence" },
          { cle: "duree", libelle: "Durée" },
          { cle: "evolution", libelle: "Évolution" },
          { cle: "activite_declenchante", libelle: "Activité déclenchante" },
          { cle: "degre", libelle: "Degré" },
        ]}
      />
      <Section seul chemin="antecedents_familiaux" titre="Antécédents familiaux">
        <Texte chemin="antecedents_familiaux" libelle="Antécédents familiaux" libelleMasque long />
      </Section>
      <ListeObjets
        chemin="antecedents_medicaux.allergies"
        titre="Allergies"
        singulier="une allergie"
        creer={() => ({ manifestation: null, declencheur: null })}
        colonnes={[
          { cle: "declencheur", libelle: "Déclencheur" },
          { cle: "manifestation", libelle: "Manifestation" },
        ]}
      />
      <ListeObjets
        chemin="antecedents_medicaux.maladies"
        titre="Maladies"
        singulier="une maladie"
        creer={() => ({ nom: "", periode: null, observation: null, traitement: null, traitement_duree: null, traitement_posologie: null })}
        colonnes={[
          { cle: "nom", libelle: "Nom" },
          { cle: "periode", libelle: "Période" },
          { cle: "observation", libelle: "Observation" },
          { cle: "traitement", libelle: "Traitement" },
          { cle: "traitement_duree", libelle: "Durée du traitement" },
          { cle: "traitement_posologie", libelle: "Posologie" },
        ]}
      />
      <ListeObjets
        chemin="antecedents_medicaux.chirurgies"
        titre="Chirurgies"
        singulier="une chirurgie"
        creer={() => ({ nom: "", date: null })}
        colonnes={[
          { cle: "nom", libelle: "Nom" },
          { cle: "date", libelle: "Date relative" },
        ]}
      />
      <Section chemin={obstetrique} titre="Antécédents obstétricaux">
        <div className="grid gap-3 sm:grid-cols-2">
          <Texte chemin={`${obstetrique}.nombre_grossesses`} libelle="Nombre de grossesses" />
          <Texte chemin={`${obstetrique}.date`} libelle="Date relative" />
        </div>
      </Section>
      <ListeObjets
        chemin="traitements_en_cours"
        titre="Traitement en cours"
        singulier="un traitement"
        creer={() => ({ nom: "", mode_transmission: null, debut: null, observation: null, efficacite: null })}
        colonnes={[
          { cle: "nom", libelle: "Nom" },
          { cle: "mode_transmission", libelle: "Mode de prise" },
          { cle: "debut", libelle: "Début" },
          { cle: "observation", libelle: "Observation" },
          { cle: "efficacite", libelle: "Efficacité" },
        ]}
      />
      <Section chemin="mode_de_vie" titre="Mode de vie">
        <div className="grid gap-3 sm:grid-cols-3">
          <Texte chemin="mode_de_vie.qualite_eau" libelle="Qualité de l’eau" />
          <Texte chemin="mode_de_vie.moustiquaire" libelle="Moustiquaire" />
          <Texte chemin="mode_de_vie.animal_compagnie" libelle="Animal de compagnie" />
        </div>
      </Section>
      <ListeObjets
        chemin="mode_de_vie.voyages"
        titre="Voyages"
        singulier="un voyage"
        creer={() => ({ lieu: "", frequence: null, duree: null })}
        colonnes={[
          { cle: "lieu", libelle: "Région ou pays" },
          { cle: "frequence", libelle: "Fréquence" },
          { cle: "duree", libelle: "Durée" },
        ]}
      />
      <ListeObjets
        chemin="mode_de_vie.activites_physiques"
        titre="Activité physique"
        singulier="une activité"
        creer={() => ({ nom: "", frequence: null })}
        colonnes={[
          { cle: "nom", libelle: "Nom" },
          { cle: "frequence", libelle: "Fréquence" },
        ]}
      />
      <ListeObjets
        chemin="mode_de_vie.addictions"
        titre="Addictions"
        singulier="une addiction"
        creer={() => ({ nom: "", frequence: null, duree: null })}
        colonnes={[
          { cle: "nom", libelle: "Nom" },
          { cle: "frequence", libelle: "Fréquence" },
          { cle: "duree", libelle: "Durée" },
        ]}
      />
      {b.contenu.symptomes.length === 0 && <p className="text-encre-2">Sans symptôme, l’apprenant n’a presque rien à découvrir en interrogeant.</p>}
    </div>
  );
}

export function VoletExamens({ code }: { code: string }) {
  const { b, changer } = useEditeur();
  const examens = b.contenu.examens_complementaires;
  return (
    <div className={PILE}>
      <ListeObjets
        chemin="constantes"
        titre="Constantes"
        singulier="une constante"
        creer={() => ({ nom: "", valeur: "", unite: null })}
        colonnes={[
          { cle: "nom", libelle: "Nom" },
          { cle: "valeur", libelle: "Valeur" },
          { cle: "unite", libelle: "Unité" },
        ]}
      />
      <ListeObjets
        chemin="examen_physique"
        titre="Examen physique"
        singulier="un examen physique"
        creer={() => ({ nom: "", resultat: null })}
        colonnes={[
          { cle: "nom", libelle: "Partie examinée" },
          { cle: "resultat", libelle: "Résultat", long: true, classe: "min-w-0 sm:col-span-2 xl:col-span-3" },
        ]}
      />
      <ListeObjets
        chemin="examens_complementaires"
        titre="Examens complémentaires"
        singulier="un examen"
        creer={() => ({ id: m.idLibre(examens, code, "examen"), nom: "", resultat: null, anatomie: null, pertinence: "pertinent" })}
        colonnes={[
          { cle: "nom", libelle: "Nom" },
          { cle: "resultat", libelle: "Résultat" },
          { cle: "anatomie", libelle: "Anatomie" },
        ]}
        apres={(base) => {
          const chemin = `${base}.pertinence`;
          return (
            <div className="flex min-w-0 flex-col gap-1">
              <Selecteur libelle="Pertinence" data-champ={chemin} value={m.lire(b.contenu, chemin) as string} onChange={(e) => changer((x) => m.modifier(x, chemin, e.target.value))}>
                {Object.entries(PERTINENCES).map(([valeur, nom]) => (
                  <option key={valeur} value={valeur}>{nom}</option>
                ))}
              </Selecteur>
              <Provenance unite={chemin} />
            </div>
          );
        }}
      />
    </div>
  );
}

function Indices({ code }: { code: string }) {
  const { b, changer, allerA } = useEditeur();
  const { solution } = b.contenu;
  const liste = "solution.indices_cles";
  const hypotheses = [solution.diagnostic, ...solution.differentiels];
  const ajouter = () => {
    changer((x) => m.ajouter(x, liste, { id: m.idLibre(solution.indices_cles, code, "indice"), libelle: "", poids: [] }));
    allerA(`${liste}.${solution.indices_cles.length}.libelle`);
  };
  return (
    <Section chemin={liste} titre="Indices clés" compte={solution.indices_cles.length} aide="Pour chaque indice, indiquez s’il plaide pour ou contre chaque hypothèse." ajouter={{ libelle: "Ajouter un indice", action: ajouter }}>
      <ul className="flex flex-col gap-4">
        {solution.indices_cles.map((indice, i) => {
          const base = `${liste}.${i}`;
          const ligne = b.poids[i]!;
          return (
            <li key={indice.id} className="border-b border-filet pb-3 last:border-0 last:pb-0">
              <div role="group" aria-label={m.libelleChamp(base)} className="flex flex-col gap-2">
              <div className="flex items-end gap-2">
                <Texte chemin={`${base}.libelle`} libelle={`Indice n° ${i + 1}`} classe="flex min-w-0 flex-1 flex-col gap-1" />
                <Retirer libelle={`Retirer l’indice n° ${i + 1}`} action={() => changer((x) => m.retirer(x, liste, i))} />
              </div>
              <div data-champ={`${base}.poids`} tabIndex={-1} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {hypotheses.map((nom, k) => (
                  <Selecteur key={k} libelle={nom || (k === 0 ? "Diagnostic retenu, à nommer" : `Différentiel n° ${k}, à nommer`)} value={ligne.connus[k] ?? 0} onChange={(e) => changer((x) => m.peser(x, i, k, Number(e.target.value)))}>
                    {POIDS.map(([valeur, sens]) => (
                      <option key={valeur} value={valeur}>{sens}</option>
                    ))}
                  </Selecteur>
                ))}
              </div>
              {ligne.autres.length > 0 && (
                <p className="text-petit text-encre-2">Conservé, hors des hypothèses ci-dessus : {ligne.autres.map((p) => `${p.hypothese} (${p.valeur})`).join(", ")}</p>
              )}
              <Provenance unite={`${base}.poids`} />
            </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

export function VoletSolution({ code }: { code: string }) {
  return (
    <div className={PILE}>
      <Section seul chemin="solution.diagnostic" titre="Diagnostic retenu">
        <Texte chemin="solution.diagnostic" libelle="Diagnostic retenu" libelleMasque />
      </Section>
      <ListeTextes chemin="solution.differentiels" titre="Diagnostics différentiels" singulier="un différentiel" />
      <Indices code={code} />
      <ListeTextes chemin="solution.signes_gravite" titre="Signes de gravité" singulier="un signe" />
      <ListeTextes chemin="solution.conduite_a_tenir" titre="Conduite à tenir" singulier="une conduite" long />
      <Section seul chemin="solution.explication" titre="Explication" aide="Montrée à l’apprenant après sa réponse.">
        <Texte chemin="solution.explication" libelle="Explication" libelleMasque long lignes={6} />
      </Section>
      <ListeObjets
        chemin="solution.sources"
        titre="Sources médicales"
        singulier="une source"
        creer={() => ({ titre: "", organisme: "", annee: "", lien: "" })}
        colonnes={[
          { cle: "titre", libelle: "Titre" },
          { cle: "organisme", libelle: "Organisme" },
          { cle: "annee", libelle: "Année" },
          { cle: "lien", libelle: "Lien (https://…)" },
        ]}
      />
    </div>
  );
}

function ListeLibre({ cle, titre, aide, singulier, max }: { cle: "leurres" | "synonymes"; titre: string; aide: string; singulier: string; max: number }) {
  const { b, changer, erreurs, allerA } = useEditeur();
  const liste = b[cle];
  const champ = cle === "leurres" ? "conduites_leurres" : "synonymes_diagnostic";
  if (!liste) return null;
  const ecrire = (f: (l: string[]) => string[]) => changer((x) => ({ ...x, [cle]: f(x[cle] ?? []) }));
  return (
    <Section chemin={champ} titre={titre} aide={aide}>
      <ul className="flex flex-col gap-2">
        {liste.map((texte, i) => (
          <li key={i} className="flex items-start gap-2">
            <Champ
              libelle={`${titre}, n° ${i + 1}`}
              libelleMasque
              classe="flex-1"
              data-champ={`${champ}.${i}`}
              erreur={erreurs[`${champ}.${i}`]}
              value={texte}
              onChange={(e) => ecrire((l) => l.map((t, k) => (k === i ? e.target.value : t)))}
            />
            <Retirer libelle={`Retirer ${titre.toLowerCase()}, n° ${i + 1}`} action={() => ecrire((l) => l.filter((_, k) => k !== i))} />
          </li>
        ))}
      </ul>
      {liste.length < max && (
        <Bouton
          icone={Plus}
          className="self-start"
          onClick={() => {
            ecrire((l) => [...l, ""]);
            allerA(`${champ}.${liste.length}`);
          }}
        >
          Ajouter {singulier}
        </Bouton>
      )}
    </Section>
  );
}

export function VoletPedagogie({ pathologies }: { pathologies: string[] }) {
  const { b, changer, erreurs } = useEditeur();
  return (
    <div className={PILE}>
      <Section chemin="classement" titre="Classement">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Champ
              libelle="Pathologie"
              list="pathologies"
              data-champ="pathologie"
              maxLength={120}
              erreur={erreurs.pathologie}
              value={b.pathologie}
              onChange={(e) => changer((x) => m.modifierEntete(x, "pathologie", e.target.value))}
            />
            <datalist id="pathologies">
              {pathologies.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
            <Provenance unite="pathologie" />
          </div>
          <div className="flex flex-col gap-1">
            <Selecteur libelle="Difficulté" data-champ="difficulte" value={b.difficulte} onChange={(e) => changer((x) => m.modifierEntete(x, "difficulte", Number(e.target.value)))}>
              {Object.entries(DIFFICULTES).map(([n, nom]) => (
                <option key={n} value={n}>{nom}</option>
              ))}
            </Selecteur>
            <Provenance unite="difficulte" />
          </div>
        </div>
      </Section>
      <Section chemin="solution.aides" titre="Les quatre aides" aide="Elles sont données dans cet ordre. Chacune retire 5 points à l’apprenant.">
        {AIDES.map((titre, i) => (
          <Texte key={titre} chemin={`solution.aides.${i}`} libelle={`${i + 1}. ${titre}`} long />
        ))}
      </Section>
      <ListeLibre cle="leurres" titre="Conduites proposées à tort" singulier="une conduite" max={20} aide="Mélangées aux bonnes conduites dans la liste de l’apprenant. Aucune ne doit être une conduite attendue." />
      <ListeLibre cle="synonymes" titre="Synonymes du diagnostic" singulier="un synonyme" max={30} aide="Réponses acceptées comme exactes. Aucune ne doit être un diagnostic différentiel." />
    </div>
  );
}
