import { ChevronLeft, ChevronRight } from "lucide-react";
import { BoutonIcone, Etiquette } from "@/composants/ui";
import type { StatutCas } from "@/contrats";
import { STATUTS_CAS } from "@/lib/libelles";

const TONS = { brouillon: "neutre", a_verifier: "bleu", valide: "plein", rejete: "rouge" } as const;
export const EtiquetteStatut = ({ statut }: { statut: StatutCas }) => <Etiquette ton={TONS[statut]}>{STATUTS_CAS[statut]}</Etiquette>;

export function Pagination({ page, taille, total, changer }: { page: number; taille: number; total: number; changer: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / taille));
  if (pages === 1 && page === 1) return null;
  return (
    <nav aria-label="Pages" className="flex items-center justify-end gap-2 border-t border-filet px-3 py-1.5">
      <BoutonIcone libelle="Page précédente" icone={ChevronLeft} cote="haut" disabled={page <= 1} onClick={() => changer(Math.min(page - 1, pages))} />
      <span>
        Page {page} sur {pages}
      </span>
      <BoutonIcone libelle="Page suivante" icone={ChevronRight} cote="haut" disabled={page >= pages} onClick={() => changer(page + 1)} />
    </nav>
  );
}
