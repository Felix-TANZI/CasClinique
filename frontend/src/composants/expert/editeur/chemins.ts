import type { ContenuCas } from "@/contrats";

type Relier<P extends string, S extends string> = S extends "" ? P : `${P}.${S}`;
type Textes<T> = T extends string
  ? ""
  : T extends number | boolean | null
    ? never
    : T extends readonly (infer E)[]
      ? Relier<`${number}`, Textes<E>>
      : { [K in keyof T & string]: Relier<K, Textes<T[K]>> }[keyof T & string];

// Chemins pointés vers les textes du cas, vérifiés à la compilation.
export type CheminTexte = Textes<ContenuCas>;

export const lire = (contenu: ContenuCas, chemin: string): unknown =>
  chemin.split(".").reduce<unknown>((noeud, cle) => (noeud === null || typeof noeud !== "object" ? undefined : (noeud as Record<string, unknown>)[cle]), contenu);

export const lireTexte = (contenu: ContenuCas, chemin: string): string => {
  const valeur = lire(contenu, chemin);
  return typeof valeur === "string" ? valeur : "";
};

function placer(noeud: unknown, [tete, ...reste]: string[], valeur: unknown): unknown {
  if (tete === undefined) return valeur;
  if (Array.isArray(noeud)) return noeud.map((e: unknown, i) => (i === Number(tete) ? placer(e, reste, valeur) : e));
  const objet = noeud as Record<string, unknown>;
  return { ...objet, [tete]: placer(objet[tete], reste, valeur) };
}
export const ecrire = (contenu: ContenuCas, chemin: string, valeur: unknown) => placer(contenu, chemin.split("."), valeur) as ContenuCas;

export function estVide(valeur: unknown): boolean {
  if (valeur === null || valeur === undefined) return true;
  if (typeof valeur === "string") return valeur.trim() === "";
  if (Array.isArray(valeur)) return valeur.every(estVide);
  return typeof valeur === "object" && Object.values(valeur).every(estVide);
}
