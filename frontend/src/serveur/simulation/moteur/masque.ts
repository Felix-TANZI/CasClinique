import type { CasSimule } from "../types";

const echapper = (texte: string) => texte.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/['’]/g, "['’]");

/** Un libellé affiché avant la conclusion ne doit pas nommer la maladie cherchée. */
export function masquerDiagnostic(texte: string, cas: CasSimule): string {
  const noms = [cas.contenu.solution.diagnostic, cas.pathologie, ...cas.synonymes_diagnostic]
    .map((nom) => nom.trim())
    .filter((nom) => nom.length >= 3)
    .sort((a, b) => b.length - a.length);
  if (noms.length === 0) return texte;
  const motif = new RegExp(`(?<![\\p{L}\\d])(d['’]|l['’]|une? |l[ae] )?(?:${noms.map(echapper).join("|")})(?![\\p{L}\\d])`, "giu");
  return texte.replace(motif, (_tout, article?: string) => (/^d/i.test(article ?? "") ? "de cette maladie" : "cette maladie"));
}
