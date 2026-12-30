import type { CasDetail } from "@/contrats";

const SEPARATEUR = ";"; // Attendu par les tableurs réglés en français.

/** Neutralise les formules de tableur, y compris leurs variantes pleine chasse. */
export function celluleCsv(valeur: string | number | boolean | null): string {
  const texte = String(valeur ?? "");
  const sure = /^\s*[=+\-@＝＋－＠]|^[\t\r\n]/.test(texte) ? `'${texte}` : texte;
  return `"${sure.replace(/"/g, '""')}"`;
}

const COLONNES: [string, (c: CasDetail) => string | number | boolean | null][] = [
  ["code", (c) => c.code],
  ["fictif", (c) => (c.fictif ? "oui" : "non")],
  ["statut", (c) => c.statut],
  ["specialite", (c) => c.specialite_id],
  ["pathologie", (c) => c.pathologie],
  ["difficulte", (c) => c.difficulte],
  ["version", (c) => c.version],
  ["modifie_le", (c) => c.modifie_le],
  ["motif", (c) => c.contenu.motif],
  ["age", (c) => c.contenu.donnees_personnelles.age],
  ["sexe", (c) => c.contenu.donnees_personnelles.sexe],
  ["symptomes", (c) => c.contenu.symptomes.map((s) => s.nom).join(" | ")],
  ["constantes", (c) => c.contenu.constantes.map((k) => `${k.nom} : ${k.valeur} ${k.unite ?? ""}`.trim()).join(" | ")],
  ["examen_physique", (c) => c.contenu.examen_physique.map((e) => `${e.nom} : ${e.resultat ?? "Non disponible"}`).join(" | ")],
  ["examens", (c) => c.contenu.examens_complementaires.map((e) => `${e.nom} [${e.pertinence}] : ${e.resultat ?? "Non disponible"}`).join(" | ")],
  ["diagnostic", (c) => c.contenu.solution.diagnostic],
  ["differentiels", (c) => c.contenu.solution.differentiels.join(" | ")],
  ["conduite_a_tenir", (c) => c.contenu.solution.conduite_a_tenir.join(" | ")],
  ["explication", (c) => c.contenu.solution.explication],
  ["sources", (c) => c.contenu.solution.sources.map((s) => `${s.titre} (${s.organisme}, ${s.annee}) ${s.lien}`).join(" | ")],
  ["rubriques_manquantes", (c) => c.rubriques_manquantes.join(" | ")],
];

export function versCsv(cas: readonly CasDetail[]): string {
  const lignes = [
    COLONNES.map(([titre]) => celluleCsv(titre)),
    ...cas.map((c) => COLONNES.map(([, lire]) => celluleCsv(lire(c)))),
  ];
  return `\uFEFF${lignes.map((l) => l.join(SEPARATEUR)).join("\r\n")}\r\n`;
}
