"use client";

import { ListPlus, MessagesSquare, SendHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Alerte, BoutonIcone, Champ, Panneau } from "@/composants/ui";
import { SaisieMessage, type MessageDialogue } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { cx } from "@/lib/classes";
import { cleTexte, QUESTIONS_TYPES } from "./libelles";
import { Puce } from "./puce";

const AUTEURS: Record<MessageDialogue["auteur"], string> = { apprenant: "Vous", patient: "Patient", tuteur: "Tuteur" };
const BULLES: Record<MessageDialogue["auteur"], string> = {
  apprenant: "self-end bg-bleu-pale",
  patient: "self-start bg-fond",
  tuteur: "self-start border border-filet bg-white",
};

function Message({ auteur, texte, disponible, enEnvoi }: Omit<MessageDialogue, "id"> & { enEnvoi?: boolean }) {
  return (
    <div className={cx("max-w-[85%] rounded-panneau px-2.5 py-1.5", BULLES[auteur])}>
      <p className="text-petit text-encre-2">{enEnvoi ? "Envoi…" : AUTEURS[auteur]}</p>
      <p className={cx("break-words", !disponible && "text-encre-2 italic")}>{texte}</p>
    </div>
  );
}

type Proprietes = { messages: MessageDialogue[]; questionner: (texte: string) => Promise<void>; visible: boolean };

export function Dialogue({ messages, questionner, visible }: Proprietes) {
  const [texte, setTexte] = useState("");
  const [envoi, setEnvoi] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [types, setTypes] = useState(false);
  const fil = useRef<HTMLDivElement>(null);
  const dernier = messages.at(-1);
  const incomprise = dernier?.auteur === "tuteur" && !dernier.disponible;
  const posees = new Set(messages.filter((m) => m.auteur === "apprenant").map((m) => cleTexte(m.texte)));
  const restantes = QUESTIONS_TYPES.filter((q) => !posees.has(cleTexte(q)));
  const montrerTypes = !envoi && restantes.length > 0 && (messages.length === 0 || incomprise || types);

  useEffect(() => {
    if (fil.current) fil.current.scrollTop = fil.current.scrollHeight;
  }, [messages.length, envoi, visible, montrerTypes]);

  const envoyer = async (question: string, saisie: boolean) => {
    const lu = SaisieMessage.safeParse({ texte: question });
    if (!lu.success || envoi) return;
    setEnvoi(lu.data.texte);
    setErreur(null);
    setTypes(false);
    if (saisie) setTexte("");
    else fil.current?.focus({ preventScroll: true });
    try {
      await questionner(lu.data.texte);
    } catch (e) {
      setErreur(messageErreur(e));
      if (saisie) setTexte((suite) => `${lu.data.texte} ${suite}`.trim().slice(0, 300));
    } finally {
      setEnvoi(null);
    }
  };

  return (
    <Panneau titre="Dialogue" icone={MessagesSquare} className="h-full w-full" corps="flex flex-col">
      <div ref={fil} role="log" aria-label="Messages" tabIndex={0} className="relative flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3 -outline-offset-2">
        {messages.length === 0 && !envoi && <p className="m-auto text-encre-2">Interrogez le patient, une question à la fois.</p>}
        {messages.map(({ id, ...message }) => (
          <Message key={id} {...message} />
        ))}
        {envoi && <Message auteur="apprenant" texte={envoi} disponible enEnvoi />}
      </div>
      <div className="flex flex-col gap-2 border-t border-filet p-2">
        {erreur && <Alerte ton="rouge">{erreur}</Alerte>}
        {montrerTypes && (
          <ul aria-label="Questions types" className="flex flex-wrap gap-1.5">
            {restantes.map((question) => (
              <li key={question} className="max-w-full">
                <Puce onClick={() => envoyer(question, false)}>{question}</Puce>
              </li>
            ))}
          </ul>
        )}
        <form
          className="flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            void envoyer(texte, true);
          }}
        >
          {messages.length > 0 && (
            <BoutonIcone libelle="Questions types" cote="haut" icone={ListPlus} aria-expanded={montrerTypes} onClick={() => setTypes(!types)} />
          )}
          <Champ
            libelle="Votre question"
            libelleMasque
            classe="flex-1"
            placeholder="Votre question"
            value={texte}
            maxLength={300}
            autoComplete="off"
            enterKeyHint="send"
            onChange={(e) => setTexte(e.target.value)}
          />
          <BoutonIcone libelle="Envoyer" cote="haut" icone={SendHorizontal} variante="secondaire" type="submit" disabled={texte.trim().length < 2} />
        </form>
      </div>
    </Panneau>
  );
}
