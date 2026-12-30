import { z } from "zod";
import { FiltreCas, StatutCas } from "@/contrats";

export const TAILLE = 20;
const { recherche, pathologie, difficulte, tri, ordre, page } = FiltreCas.shape;

// Adresse lue avec tolérance : une valeur inconnue reprend le réglage par défaut.
const Adresse = z.object({
  recherche: recherche.catch(undefined),
  pathologie: pathologie.catch(undefined),
  difficulte: difficulte.catch(undefined),
  statut: z.union([StatutCas, z.literal("tous")]).catch("a_verifier"),
  tri: tri.catch("modifie_le"),
  ordre: ordre.catch("desc"),
  page: page.catch(1),
});
export type Adresse = z.infer<typeof Adresse>;

export const lireAdresse = (parametres: URLSearchParams): Adresse => Adresse.parse(Object.fromEntries(parametres));

export const versFiltre = ({ statut, ...reste }: Adresse): Partial<FiltreCas> => ({
  ...reste,
  statut: statut === "tous" ? undefined : statut,
  taille: TAILLE,
});

// Un changement de filtre ramène à la première page.
export function modifierAdresse(actuels: URLSearchParams, changements: Partial<Record<keyof Adresse, string>>): string {
  const p = new URLSearchParams(actuels);
  if (!("page" in changements)) p.delete("page");
  for (const [cle, valeur] of Object.entries(changements)) if (valeur) p.set(cle, valeur);
    else p.delete(cle);
  return p.toString();
}
