export const NON_DISPONIBLE = "Non disponible";

/** Minuscules, sans accent ni ponctuation, espaces réduits. */
export function normaliser(texte: string): string {
  return texte
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const MOTS_VIDES = new Set(
  "a au aux avec ce ces chez d dans de des du elle en est et il je l la le les leur ma mes mon ou par pas plus pour qu que qui sa ses son sur un une vos votre vous y".split(
    " ",
  ),
);

export function motsUtiles(texte: string): string[] {
  return normaliser(texte)
    .split(" ")
    .filter((mot) => mot && !MOTS_VIDES.has(mot));
}

/** Clé de comparaison : indifférente aux articles et aux prépositions. */
export function cle(texte: string): string {
  return motsUtiles(texte).join(" ") || normaliser(texte);
}

const racine = (mot: string) => mot.slice(0, 6).replace(/s$/, "");

export const racines = (texte: string): Set<string> =>
  new Set(
    motsUtiles(texte)
      .filter((mot) => mot.length >= 4)
      .map(racine),
  );

/** Nombre de mots significatifs de `nom` retrouvés dans `question` (comparaison par racine). */
export function motsCommuns(question: string, nom: string): number {
  const presents = racines(question);
  return [...racines(nom)].filter((mot) => presents.has(mot)).length;
}

export const arrondir = (valeur: number, decimales = 1): number => Number(valeur.toFixed(decimales));

export function uniques(valeurs: readonly string[]): string[] {
  const vues = new Set<string>();
  return valeurs.filter((valeur) => {
    const k = cle(valeur);
    if (!k || vues.has(k)) return false;
    vues.add(k);
    return true;
  });
}
