"use client";

import { Lightbulb } from "lucide-react";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Alerte, Bouton, Fenetre } from "@/composants/ui";
import type { Aide } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { INDICES } from "@/lib/libelles";
import { POINTS_PAR_INDICE, TYPES_INDICE } from "./libelles";

type Proprietes = { aides: Aide[]; pointsRetires: number; suggeree: boolean; demander: () => Promise<void> };

export function Indices({ aides, pointsRetires, suggeree, demander }: Proprietes) {
  const [ouverte, setOuverte] = useState(false);
  const [aConfirmer, setAConfirmer] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const liste = useRef<HTMLOListElement>(null);
  const niveau = aides.length + 1;
  const type = TYPES_INDICE[aides.length];

  const fermer = () => {
    setOuverte(false);
    setAConfirmer(false);
    setErreur(null);
  };
  // Le focus passe sur l'indice reçu : un double clic n'en consomme pas deux.
  const obtenir = async () => {
    if (enCours) return;
    setEnCours(true);
    setErreur(null);
    try {
      await demander();
      setTimeout(() => {
        flushSync(() => {
          setAConfirmer(false);
          setEnCours(false);
        });
        (liste.current?.lastElementChild as HTMLElement | null)?.focus();
      }, 600);
    } catch (e) {
      setErreur(messageErreur(e));
      setAConfirmer(false);
      setEnCours(false);
    }
  };
  const cout = `(−${POINTS_PAR_INDICE} points)`;

  return (
    <>
      <span role="status" className="text-petit text-bleu max-md:sr-only">
        {suggeree && "Un indice peut vous aider"}
      </span>
      <Bouton icone={Lightbulb} onClick={() => setOuverte(true)} className="relative max-sm:px-2">
        <span className="max-sm:sr-only">Indices</span> {aides.length}/4
        {suggeree && <span aria-hidden className="absolute -top-1 -right-1 size-2.5 rounded-full border-2 border-white bg-bleu" />}
      </Bouton>
      <Fenetre
        ouverte={ouverte}
        fermer={fermer}
        titre="Indices"
        pied={
          type &&
          (aConfirmer ? (
            <>
              <Bouton onClick={() => setAConfirmer(false)} disabled={enCours}>
                Annuler
              </Bouton>
              <Bouton variante="danger" enCours={enCours} onClick={obtenir}>
                Obtenir la réponse {cout}
              </Bouton>
            </>
          ) : (
            <Bouton icone={Lightbulb} enCours={enCours} onClick={() => (niveau === 4 ? setAConfirmer(true) : obtenir())}>
              Obtenir l’indice {niveau} {cout}
            </Bouton>
          ))
        }
      >
        <div className="flex flex-col gap-3">
          {erreur && <Alerte ton="rouge">{erreur}</Alerte>}
          {aides.length === 0 && !erreur && <p className="text-encre-2">Aucun indice lu. Les quatre niveaux s’ouvrent dans l’ordre.</p>}
          {aides.length > 0 && (
            <ol ref={liste} className="flex flex-col gap-2">
              {aides.map((aide) => (
                <li key={aide.niveau} tabIndex={-1} className="rounded-commande border border-filet px-3 py-2 outline-none focus:border-bleu">
                  <p className="text-petit font-semibold text-bleu">
                    {aide.niveau}. {INDICES[aide.type]}
                  </p>
                  <p>{aide.texte}</p>
                </li>
              ))}
            </ol>
          )}
          {pointsRetires > 0 && <p className="text-petit text-encre-2">Points retirés : {pointsRetires}</p>}
          {type === "explication" && (
            <Alerte ton={aConfirmer ? "rouge" : "bleu"}>
              L’indice 4 donne la réponse et annule les points du diagnostic.{aConfirmer && " Voulez-vous vraiment l’obtenir ?"}
            </Alerte>
          )}
        </div>
      </Fenetre>
    </>
  );
}
