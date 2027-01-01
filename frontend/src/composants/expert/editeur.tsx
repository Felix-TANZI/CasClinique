"use client";

import { ArrowLeft, Check, FlagTriangleRight, History, LocateFixed, RotateCcw, Save, ScanSearch, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alerte, Bouton, BoutonLien, Case, Chargement, EnTete, EtatErreur, Etiquette, Fenetre, Onglets, Panneau, useAvis, ZoneTexte } from "@/composants/ui";
import type { CasDetail, VersionCas } from "@/contrats";
import { ErreurRequete, messageErreur } from "@/lib/api";
import { dateHeure, RUBRIQUES } from "@/lib/libelles";
import { useCas, useCorrigerCas, useSpecialites } from "@/lib/requetes";
import { EtiquetteStatut } from "./commun";
import { FournisseurEditeur } from "./contexte";
import { FenetreDecision, FenetreIncoherence } from "./fenetres";
import { useGardeSaisie } from "./garde";
import * as m from "./modele";
import { VoletDossier, VoletExamens, VoletPedagogie, VoletSolution } from "./volets";

const ACTIONS: Record<VersionCas["action"], string> = { creation: "Création", correction: "Correction", validation: "Validation", rejet: "Rejet" };

export function EditeurCas({ id }: { id: string }) {
  const requete = useCas(id);
  if (requete.data)
    return (
      <Editeur
        cas={requete.data}
        recharger={async () => {
          const { data, error } = await requete.refetch();
          if (error || !data) throw error ?? new Error("Cas illisible");
          return data;
        }}
      />
    );
  if (requete.error)
    return (
      <>
        <BoutonLien href="/expert" variante="discret" icone={ArrowLeft}>Retour aux cas</BoutonLien>
        <EtatErreur message={messageErreur(requete.error)} reessayer={() => void requete.refetch()} />
      </>
    );
  return <Chargement libelle="Chargement du cas" />;
}

const plusRecent = (a: CasDetail, b: CasDetail) => a.version > b.version || Date.parse(a.modifie_le) > Date.parse(b.modifie_le);

const ouvrirEtat = (cas: CasDetail) => {
  const depart = m.ouvrir(cas);
  return { cas, depart, b: depart };
};

// Le champ visé, sinon le premier champ qu'il contient, sinon la section qui le contient.
function trouverChamp(champ: string): HTMLElement | null {
  const chercher = (selecteur: string) => document.querySelector<HTMLElement>(selecteur);
  for (let c = champ; c; c = c.slice(0, Math.max(0, c.lastIndexOf(".")))) {
    const exact = `[data-champ="${CSS.escape(c)}"]`;
    const trouve = chercher(`:is(input, textarea, select)${exact}`) ?? chercher(exact) ?? chercher(`[data-champ^="${CSS.escape(c)}."]`);
    if (trouve) return trouve;
  }
  return null;
}

function Editeur({ cas: recu, recharger }: { cas: CasDetail; recharger: () => Promise<CasDetail> }) {
  const [etat, setEtat] = useState(() => ouvrirEtat(recu));
  const { cas, depart, b } = etat;
  const corriger = useCorrigerCas(cas.id);
  const specialites = useSpecialites();
  const annoncer = useAvis();
  const [volet, setVolet] = useState<m.Volet | "historique">("dossier");
  const [cible, setCible] = useState<{ champ: string } | null>(null);
  const [defauts, setDefauts] = useState<m.Defaut[]>([]);
  const [fenetre, setFenetre] = useState<"enregistrer" | "valide" | "rejete" | "incoherence" | "recharger" | null>(null);
  const [commentaire, setCommentaire] = useState("");
  const [rappel, setRappel] = useState<{ champ: string; valeur: string }[]>([]);
  const [rechargement, setRechargement] = useState(false);

  const modifie = useMemo(() => m.estModifie(depart, b), [depart, b]);
  const perime = plusRecent(recu, cas);
  // Rien à perdre : la version plus récente remplace celle affichée.
  if (perime && !modifie && !corriger.isPending) setEtat(ouvrirEtat(recu));
  useGardeSaisie(modifie);

  useEffect(() => {
    if (!cible) return;
    const element = trouverChamp(cible.champ);
    element?.scrollIntoView({ block: "center" });
    element?.focus({ preventScroll: true });
  }, [cible]);

  const allerA = useCallback((champ: string) => {
    setVolet(m.voletDe(champ));
    setCible({ champ });
  }, []);
  const changer = useCallback((f: (b: m.Brouillon) => m.Brouillon) => setEtat((e) => ({ ...e, b: f(e.b) })), []);
  const erreurs = useMemo(() => Object.fromEntries(defauts.map((d) => [d.champ, d.message])), [defauts]);
  const contexte = useMemo(() => ({ b, changer, erreurs, allerA }), [b, changer, erreurs, allerA]);

  const preparer = () => {
    const trouves = m.controler(m.composer(b));
    setDefauts(trouves);
    if (trouves[0]) allerA(trouves[0].champ);
    else {
      corriger.reset();
      setFenetre("enregistrer");
    }
  };
  const conflit = (erreur: unknown) => {
    if (!(erreur instanceof ErreurRequete) || erreur.code !== "version_perimee") return;
    setFenetre(null);
    annoncer(erreur.message, "erreur");
    recharger().catch((e) => annoncer(messageErreur(e), "erreur"));
  };
  const enregistrer = () =>
    corriger.mutate(m.composer(b, commentaire), {
      onSuccess: (resultat) => {
        setEtat(ouvrirEtat(resultat));
        setCommentaire("");
        setFenetre(null);
        annoncer(`Version ${resultat.version} enregistrée.`);
      },
      onError: conflit,
    });
  const reprendre = async () => {
    setRechargement(true);
    try {
      const dernier = await recharger();
      setRappel(m.resumerSaisie(depart, b));
      setEtat(ouvrirEtat(dernier));
      setDefauts([]);
      setFenetre(null);
    } catch (e) {
      annoncer(messageErreur(e), "erreur");
    } finally {
      setRechargement(false);
    }
  };

  const suspects = cas.champs_suspects;
  const restants = suspects.filter((s) => !s.traite && !b.traites.includes(s.id)).length;
  const refus = modifie
    ? "Enregistrez vos modifications avant de décider."
    : cas.champs_suspects_restants > 0
      ? "Relisez tous les champs suspects avant de valider."
      : null;
  const anonymes = m.sansSource(b);

  return (
    <FournisseurEditeur value={contexte}>
      <EnTete
        titre={`Cas ${cas.code}`}
        detail={
          <span className="flex flex-wrap items-center gap-2">
            <EtiquetteStatut statut={cas.statut} />
            {cas.fictif && <Etiquette>Cas fictif</Etiquette>}
            <span>Version {cas.version}</span>
            {modifie && <strong className="text-bleu-fonce">Modifications non enregistrées</strong>}
          </span>
        }
        actions={
          <>
            <BoutonLien href="/expert" variante="discret" icone={ArrowLeft}>Retour aux cas</BoutonLien>
            <Bouton icone={FlagTriangleRight} onClick={() => setFenetre("incoherence")}>Signaler</Bouton>
            {cas.statut !== "rejete" && <Bouton variante="danger" icone={X} disabled={modifie} onClick={() => setFenetre("rejete")}>Rejeter</Bouton>}
            {cas.statut !== "valide" && <Bouton icone={Check} disabled={!!refus} aria-describedby={refus ? "refus-validation" : undefined} onClick={() => setFenetre("valide")}>Valider</Bouton>}
            <Bouton variante="principal" icone={Save} disabled={!modifie} onClick={preparer}>Enregistrer</Bouton>
          </>
        }
      />
      <div className="mb-3 flex flex-col gap-2 empty:hidden">
        {refus && cas.statut !== "valide" && <p id="refus-validation" className="text-encre-2">{refus}</p>}
        {perime && modifie && !corriger.isPending && (
          <Alerte ton="rouge" action={<Bouton icone={RotateCcw} onClick={() => setFenetre("recharger")}>Recharger le cas</Bouton>}>
            Ce cas a été modifié entre-temps. Votre saisie est toujours là, mais elle ne peut plus être enregistrée telle quelle.
          </Alerte>
        )}
        {defauts.length > 0 && (
          <Alerte ton="rouge">
            <p className="font-semibold">À corriger avant d’enregistrer :</p>
            <ul>
              {defauts.map((d) => (
                <li key={d.champ}>
                  <button type="button" className="text-left underline" onClick={() => allerA(d.champ)}>{m.libelleChamp(d.champ)}</button> : {d.message}
                </li>
              ))}
            </ul>
          </Alerte>
        )}
        {rappel.length > 0 && (
          <Alerte action={<Bouton onClick={() => setRappel([])}>J’ai fini</Bouton>}>
            <p className="font-semibold">Votre saisie avant le rechargement, à reporter si elle reste utile :</p>
            <Resume lignes={rappel} />
          </Alerte>
        )}
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 max-lg:order-2">
          <Onglets
            libelle="Parties du cas"
            actif={volet}
            changer={setVolet}
            onglets={[
              { cle: "dossier", libelle: "Dossier", contenu: <VoletDossier /> },
              { cle: "examens", libelle: "Examens", contenu: <VoletExamens code={cas.code} /> },
              { cle: "solution", libelle: "Solution", contenu: <VoletSolution code={cas.code} /> },
              { cle: "pedagogie", libelle: "Pédagogie", contenu: <VoletPedagogie pathologies={specialites.data?.find((s) => s.id === cas.specialite_id)?.pathologies ?? []} /> },
              { cle: "historique", libelle: "Historique", icone: History, contenu: <Historique versions={cas.historique} /> },
            ]}
          />
        </div>
        <aside aria-label="Relecture" className="flex flex-col gap-3 lg:sticky lg:top-0">
          <Panneau titre="Champs suspects" icone={ScanSearch} actions={<Etiquette ton={restants ? "rouge" : "neutre"}>{restants ? `${restants} à relire` : "Aucun à relire"}</Etiquette>}>
            {suspects.length === 0 ? (
              <p className="text-encre-2">Aucun passage douteux n’a été repéré. Relisez quand même le dossier : aucun nom ne doit y rester.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {suspects.map((s) => (
                  <li key={s.id} className="border-b border-filet pb-2 last:border-0 last:pb-0">
                    <p className="font-semibold wrap-anywhere">{m.libelleChamp(s.champ)}</p>
                    <p className="text-encre-2">{s.raison}</p>
                    <blockquote className="my-1 border-l-2 border-bleu-moyen pl-2 wrap-anywhere">{s.extrait}</blockquote>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Case
                        libelle="Relu et traité"
                        aria-label={`Relu et traité : ${m.libelleChamp(s.champ)}`}
                        checked={s.traite || b.traites.includes(s.id)}
                        disabled={s.traite}
                        onChange={(e) => changer((x) => ({ ...x, traites: e.target.checked ? [...x.traites, s.id] : x.traites.filter((t) => t !== s.id) }))}
                      />
                      <Bouton variante="discret" icone={LocateFixed} aria-label={`Voir le champ : ${m.libelleChamp(s.champ)}`} onClick={() => allerA(s.champ)}>Voir</Bouton>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panneau>
          <Panneau titre="Rubriques manquantes">
            {cas.rubriques_manquantes.length === 0 ? (
              <p className="text-encre-2">Toutes les rubriques sont renseignées.</p>
            ) : (
              <>
                <ul className="flex flex-wrap gap-1.5">
                  {cas.rubriques_manquantes.map((r) => (
                    <li key={r}>
                      <Bouton onClick={() => allerA(r === "traitement_en_cours" ? "traitements_en_cours" : r)}>{RUBRIQUES[r]}</Bouton>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-petit text-encre-2">Une rubrique laissée vide est permise : l’apprenant lira « non disponible ». N’inventez rien sans source.</p>
              </>
            )}
          </Panneau>
        </aside>
      </div>

      {fenetre === "enregistrer" && (
        <Fenetre
          ouverte
          fermer={() => setFenetre(null)}
          titre="Enregistrer la correction"
          pied={
            <>
              <Bouton onClick={() => setFenetre(null)}>Annuler</Bouton>
              <Bouton variante="principal" enCours={corriger.isPending} onClick={enregistrer}>Enregistrer la version {cas.version + 1}</Bouton>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            {corriger.error && <Alerte ton="rouge">{messageErreur(corriger.error)}</Alerte>}
            {cas.statut === "valide" && <Alerte>Ce cas est validé. Il repassera « À vérifier » et ne sera plus proposé aux apprenants tant qu’il n’est pas validé de nouveau.</Alerte>}
            {anonymes.length > 0 && (
              <Alerte>
                Sans source : {anonymes.slice(0, 5).map(m.libelleChamp).join(" ; ")}
                {anonymes.length > 5 && ` et ${anonymes.length - 5} autres`}. Vous pouvez enregistrer, mais une information ajoutée devrait citer sa source.
              </Alerte>
            )}
            <ZoneTexte libelle="Ce que vous avez corrigé (facultatif)" maxLength={500} value={commentaire} onChange={(e) => setCommentaire(e.target.value)} />
          </div>
        </Fenetre>
      )}
      {(fenetre === "valide" || fenetre === "rejete") && (
        <FenetreDecision cas={cas} decision={fenetre} fermer={() => setFenetre(null)} reussi={(c) => setEtat(ouvrirEtat(c))} echoue={conflit} />
      )}
      {fenetre === "incoherence" && <FenetreIncoherence cas={cas} fermer={() => setFenetre(null)} />}
      {fenetre === "recharger" && (
        <Fenetre
          ouverte
          fermer={() => setFenetre(null)}
          titre="Recharger la dernière version"
          pied={
            <>
              <Bouton onClick={() => setFenetre(null)}>Garder ma saisie à l’écran</Bouton>
              <Bouton variante="principal" enCours={rechargement} onClick={() => void reprendre()}>Recharger</Bouton>
            </>
          }
        >
          <p className="mb-2">La version enregistrée va remplacer votre saisie. La liste ci-dessous restera affichée pour que vous puissiez la reporter :</p>
          <Resume lignes={m.resumerSaisie(depart, b)} />
        </Fenetre>
      )}
    </FournisseurEditeur>
  );
}

function Resume({ lignes }: { lignes: { champ: string; valeur: string }[] }) {
  return (
    <ul className="mt-1 max-h-60 overflow-y-auto" tabIndex={0} aria-label="Votre saisie">
      {lignes.map((l, i) => (
        <li key={i} className="wrap-anywhere">
          <strong>{l.champ}</strong> : {l.valeur}
        </li>
      ))}
    </ul>
  );
}

function Historique({ versions }: { versions: VersionCas[] }) {
  return (
    <Panneau titre="Historique des versions" className="mt-3">
      <ol className="flex flex-col gap-3">
        {versions.toReversed().map((v, i) => (
          <li key={i} className="border-b border-filet pb-2 last:border-0 last:pb-0">
            <p>
              <strong>{ACTIONS[v.action]}</strong>, version {v.version}
            </p>
            <p className="text-encre-2">
              {v.auteur}, <time dateTime={v.date}>{dateHeure(v.date)}</time>
            </p>
            {v.commentaire && <p className="wrap-anywhere">{v.commentaire}</p>}
          </li>
        ))}
      </ol>
    </Panneau>
  );
}
