import { Check, CircleX, Eye, PencilLine } from "lucide-react";
import { Etiquette } from "@/composants/ui";
import type { StatutCas } from "@/contrats";
import { STATUTS_CAS } from "@/lib/libelles";

const ASPECTS = {
  brouillon: { ton: "neutre", icone: PencilLine },
  a_verifier: { ton: "bleu", icone: Eye },
  valide: { ton: "plein", icone: Check },
  rejete: { ton: "rouge", icone: CircleX },
} as const;

export const EtiquetteStatut = ({ statut }: { statut: StatutCas }) => <Etiquette {...ASPECTS[statut]}>{STATUTS_CAS[statut]}</Etiquette>;
