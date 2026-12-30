import type { CasSimule } from "../types";
import { normaliser, racines } from "./texte";

type Fragment = { id: string; texte: string };
const NEGATION = /\b(pas|ni|sans|aucune?|absence|absente?s?|non|normale?s?|normaux|negatif|negative)\b/;

function fragments(cas: CasSimule): Fragment[] {
  const { symptomes, examen_physique, examens_complementaires } = cas.contenu;
  return [
    ...symptomes.map((s, i) => ({ id: `symptomes-${i}`, texte: s.nom })),
    ...examen_physique.map((e, i) => ({ id: `examen_physique-${i}`, texte: e.resultat ?? "" })),
    ...examens_complementaires.map((e) => ({ id: `examens-${e.id}`, texte: e.resultat ?? "" })),
  ].flatMap(({ id, texte }) => texte.split(/[,;.]/).map((morceau) => ({ id, texte: morceau })));
}

const contient = (texte: string, attendus: ReadonlySet<string>) => {
  const presents = racines(texte);
  return attendus.size > 0 && [...attendus].every((mot) => presents.has(mot));
};

/**
 * Détection volontairement prudente : un signe n'est tenu pour présent que si tous ses mots
 * figurent dans un même constat non nié. Un signe seulement chiffré n'est donc pas relevé.
 */
export function signesPresents(cas: CasSimule): { signe: string; preuves: string[] }[] {
  const constats = fragments(cas).filter((f) => !NEGATION.test(normaliser(f.texte)));
  return cas.contenu.solution.signes_gravite.flatMap((signe) => {
    const mots = racines(signe.replace(/\([^)]*\)/g, " "));
    const preuves = constats.filter((f) => contient(f.texte, mots)).map((f) => f.id);
    return preuves.length > 0 ? [{ signe, preuves }] : [];
  });
}

export function signesIgnores(cas: CasSimule, explores: readonly string[], justification: string): string[] {
  const mentionnes = racines(justification);
  return signesPresents(cas)
    .filter(({ signe, preuves }) => {
      const explore = explores.some((id) => preuves.some((p) => id === p || id.startsWith(`${p}-`)));
      return !explore && ![...racines(signe)].some((mot) => mentionnes.has(mot));
    })
    .map(({ signe }) => signe.replace(/\s*\([^)]*\)/g, ""));
}
