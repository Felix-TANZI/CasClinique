import type { Specialite } from "@/contrats";
import type { CasSimule } from "../types";
import { cas as car001 } from "./car-001";
import { cas as car002 } from "./car-002";
import { cas as car003 } from "./car-003";
import { cas as inf001 } from "./inf-001";
import { cas as inf002 } from "./inf-002";
import { cas as inf003 } from "./inf-003";

export const CAS_INITIAUX: CasSimule[] = [inf001, inf002, inf003, car001, car002, car003];

const specialite = (id: string, nom: string): Specialite => {
  const cas = CAS_INITIAUX.filter((c) => c.specialite_id === id);
  return { id, nom, pathologies: [...new Set(cas.map((c) => c.pathologie))], nombre_cas: cas.length, active: true };
};

export const SPECIALITES_INITIALES: Specialite[] = [
  specialite("infectiologie", "Infectiologie"),
  specialite("cardiologie", "Cardiologie"),
];

export const DIAGNOSTICS_GENERAUX: string[] = [
  ...new Set(CAS_INITIAUX.flatMap(({ contenu: { solution: s } }) => [s.diagnostic, ...s.differentiels])),
].sort((a, b) => a.localeCompare(b, "fr"));
