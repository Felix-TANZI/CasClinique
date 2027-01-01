"use client";

import { MessagesSquare, SendHorizontal } from "lucide-react";
import { useEffect, useRef, type FormEvent } from "react";
import { Bouton, Champ, Panneau } from "@/composants/ui";
import { SaisieMessage, type Seance } from "@/contrats";
import { cx } from "@/lib/classes";

const AUTEURS = { apprenant: "Vous", patient: "Patient", tuteur: "Tuteur" };
const SUGGESTIONS = ["Depuis quand avez-vous ces symptômes ?", "Avez-vous des maladies connues ?", "Prenez-vous un traitement ?", "Avez-vous voyagé récemment ?"];

type Props = {
  messages: Seance["messages"];
  texte: string;
  changer: (texte: string) => void;
  envoyer: (texte: string) => void;
  /** Question en cours d'envoi, affichée tout de suite. */
  attente: string | null;
  occupe: boolean;
};

export function Dialogue({ messages, texte, changer, envoyer, attente, occupe }: Props) {
  const fil = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (fil.current) fil.current.scrollTop = fil.current.scrollHeight;
  }, [messages.length, attente]);

  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    const lu = SaisieMessage.safeParse({ texte });
    if (lu.success && !occupe) envoyer(lu.data.texte);
  };

  return (
    <Panneau titre="Dialogue avec le patient" icone={MessagesSquare} className="h-full" corps="flex flex-col">
      <div ref={fil} role="log" aria-label="Dialogue" tabIndex={0} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
        {messages.length === 0 && !attente && (
          <div className="flex flex-col items-start gap-2">
            <p className="text-encre-2">Posez vos questions avec vos mots. Pour commencer, par exemple :</p>
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                disabled={occupe}
                onClick={() => envoyer(s)}
                className="rounded-full border border-bleu-moyen bg-bleu-pale px-3 py-1 text-left text-bleu-fonce hover:border-bleu disabled:opacity-50 pointer-coarse:py-2.5"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={cx(
              "max-w-[85%] rounded-panneau border px-3 py-1.5 break-words",
              m.auteur === "apprenant" ? "self-end border-bleu bg-bleu text-white" : "self-start border-filet bg-fond",
              !m.disponible && "italic",
            )}
          >
            <p className={cx("text-petit font-semibold not-italic", m.auteur === "apprenant" ? "text-white" : "text-encre-2")}>{AUTEURS[m.auteur]}</p>
            <p className="whitespace-pre-line">{m.texte}</p>
          </div>
        ))}
        {attente && (
          <>
            <p className="max-w-[85%] self-end rounded-panneau border border-bleu bg-bleu px-3 py-1.5 break-words text-white">{attente}</p>
            <p className="self-start text-encre-2">Le patient réfléchit…</p>
          </>
        )}
      </div>
      <form onSubmit={soumettre} className="flex items-end gap-2 border-t border-filet p-2">
        <Champ
          libelle="Votre question"
          libelleMasque
          classe="flex-1"
          placeholder="Votre question au patient"
          value={texte}
          onChange={(e) => changer(e.target.value)}
          maxLength={300}
          autoComplete="off"
        />
        <Bouton type="submit" variante="principal" icone={SendHorizontal} disabled={occupe || texte.trim().length < 2}>
          Envoyer
        </Bouton>
      </form>
    </Panneau>
  );
}
