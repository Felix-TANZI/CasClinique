"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Champ } from "@/composants/ui";
import { cx } from "@/lib/classes";
import { cleTexte } from "./libelles";

type Proprietes = {
  libelle: string;
  libelleMasque?: boolean;
  placeholder?: string;
  erreur?: string;
  valeur: string;
  changer: (valeur: string) => void;
  choisir: (valeur: string) => void;
  options: string[];
  versLeBasSurMobile?: boolean;
  classe?: string;
};

// Champ libre avec suggestions : flèches, Entrée et Échap, sans quitter le champ.
export function ChampSuggestions({ valeur, changer, choisir, options, versLeBasSurMobile, classe, ...champ }: Proprietes) {
  const id = useId();
  const liste = useRef<HTMLUListElement>(null);
  const [ouverte, setOuverte] = useState(false);
  const [rang, setRang] = useState(-1);
  const recherche = cleTexte(valeur);
  const trouvees = options.filter((o) => cleTexte(o).includes(recherche) && o !== valeur);
  const visible = ouverte && trouvees.length > 0;

  useEffect(() => {
    if (rang >= 0) liste.current?.children[rang]?.scrollIntoView({ block: "nearest" });
  }, [rang]);

  const fermer = () => {
    setOuverte(false);
    setRang(-1);
  };
  const retenir = (texte: string) => {
    fermer();
    choisir(texte);
  };
  const clavier = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const pas = e.key === "ArrowDown" ? 1 : -1;
      setOuverte(true);
      setRang((r) => (trouvees.length === 0 ? -1 : r < 0 && pas < 0 ? trouvees.length - 1 : (r + pas + trouvees.length) % trouvees.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      retenir((visible ? trouvees[rang] : undefined) ?? valeur);
    } else if (e.key === "Escape") fermer();
  };

  return (
    <div className={cx("relative min-w-0", classe)}>
      <Champ
        {...champ}
        value={valeur}
        maxLength={120}
        autoComplete="off"
        role="combobox"
        aria-expanded={visible}
        aria-controls={visible ? id : undefined}
        aria-autocomplete="list"
        aria-activedescendant={visible && rang >= 0 ? `${id}-${rang}` : undefined}
        onChange={(e) => {
          changer(e.target.value);
          setOuverte(e.target.value.trim() !== "");
          setRang(-1);
        }}
        onKeyDown={clavier}
        onBlur={fermer}
      />
      {visible && (
        <ul
          ref={liste}
          id={id}
          role="listbox"
          aria-label="Suggestions"
          onPointerDown={(e) => e.preventDefault()}
          className={cx(
            "absolute inset-x-0 z-30 max-h-48 overflow-y-auto rounded-commande border border-bord bg-white py-1 shadow-flottant",
            versLeBasSurMobile ? "max-lg:top-full max-lg:mt-1 lg:bottom-full lg:mb-1" : "bottom-full mb-1",
          )}
        >
          {trouvees.map((option, i) => (
            <li
              key={option}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === rang}
              onClick={() => retenir(option)}
              className={cx("cursor-pointer px-2.5 py-1 pointer-coarse:py-2.5", i === rang ? "bg-bleu text-white" : "hover:bg-bleu-pale")}
            >
              {option}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
