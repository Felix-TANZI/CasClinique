import { z } from "zod";
import { fr } from "zod/locales";
import {
  ActionSeance,
  Bilan,
  CasDetail,
  Connexion,
  CorrectionCas,
  DecisionCas,
  EvenementAudit,
  Extraction,
  FiltreCas,
  Incoherence,
  ModificationUtilisateur,
  PageAudit,
  PageCas,
  Progression,
  SaisieDiagnostic,
  SaisieIncoherence,
  SaisieMessage,
  SaisieSpecialite,
  SaisieUtilisateur,
  Seance,
  SessionOuverte,
  Specialite,
  Utilisateur,
} from "@/contrats";
import type { ReponseSimulee, RequeteSimulee } from "../types";
import { ajouterSpecialite, ajouterUtilisateur, listerSpecialites, modifierSpecialite, modifierUtilisateur } from "./administration";
import { journaliser, lireAudit } from "./audit";
import { fermerSession, identifier, ouvrirSession } from "./authentification";
import { corrigerCas, deciderCas, filtrerCas, listerCas, listerIncoherences, signaler, trouverCas } from "./cas";
import { exigerRole } from "./droits";
import { ErreurMetier } from "./erreurs";
import { dateIso, type DonneesInitiales, type Etat } from "./etat";
import { obtenirEtat } from "./depot";
import { versCsv } from "./export";
import { lancerExtraction, terminerExtractions } from "./extraction";
import { agir, aider, conclure, dialoguer, lireBilan, ouvrirSeance, progression, trouverSeance, vueSeance } from "./seances";

type Contexte = { etat: Etat; requete: RequeteSimulee; id: string };
type Traitement = (c: Contexte, utilisateur: Utilisateur) => ReponseSimulee | Promise<ReponseSimulee>;
type Route = { methode: RequeteSimulee["methode"]; chemin: RegExp; roles: readonly z.infer<typeof Utilisateur>["role"][] | null; traiter: Traitement };

const ModificationSpecialite = SaisieSpecialite.partial().extend({ active: z.boolean().optional() });
const FiltreAudit = z.object({
  action: EvenementAudit.shape.action.optional(),
  page: z.coerce.number().int().min(1).default(1),
  taille: z.coerce.number().int().min(1).max(100).default(20),
});
const FormatExport = z.object({ format: z.enum(["json", "csv"]) });

const messagesFrancais = fr().localeError;

function lire<T extends z.ZodType>(schema: T, donnees: unknown): z.output<T> {
  const lecture = schema.safeParse(donnees, { error: messagesFrancais });
  if (lecture.success) return lecture.data;
  const probleme = lecture.error.issues[0];
  const champ = probleme?.path.join(".");
  throw new ErreurMetier(422, "saisie_invalide", `${champ ? `${champ} : ` : ""}${probleme?.message ?? "Saisie invalide."}`);
}

function corps<T extends z.ZodType>({ requete }: Contexte, schema: T): z.output<T> {
  if (requete.corps === null || typeof requete.corps !== "object" || Array.isArray(requete.corps)) {
    throw new ErreurMetier(400, "requete_invalide", "Le corps de la requête doit être un objet JSON.");
  }
  return lire(schema, requete.corps);
}

function parametres<T extends z.ZodType>({ requete }: Contexte, schema: T): z.output<T> {
  return lire(schema, Object.fromEntries([...requete.parametres].filter(([, valeur]) => valeur !== "")));
}

// La simulation ne montre ni les leurres ni les synonymes ; l'API réelle les envoie à l'expert, qui peut les corriger.
const CasVisible = CasDetail.omit({ conduites_leurres: true, synonymes_diagnostic: true });

/** Le schéma retire tout champ hors contrat, comme les leurres d'un cas. La copie protège l'état. */
function rendre<T extends z.ZodType>(schema: T, donnees: z.input<T>, statut = 200): ReponseSimulee {
  const lecture = schema.safeParse(donnees);
  if (!lecture.success) throw new ErreurMetier(500, "reponse_invalide", "La réponse simulée ne respecte pas le contrat.");
  return { statut, corps: structuredClone(lecture.data) };
}

function exporter(c: Contexte, utilisateur: Utilisateur): ReponseSimulee {
  const { format } = parametres(c, FormatExport);
  // Ni cas à l'anonymisation douteuse, ni extraits suspects : ils peuvent citer le texte d'origine.
  const retenus = filtrerCas(c.etat, utilisateur, { ...parametres(c, FiltreCas), anonymise: "oui" });
  const cas = z.array(CasVisible).parse(retenus).map((x) => ({ ...x, champs_suspects: [] }));
  const nom = `cas-cliniques-${dateIso(c.etat).slice(0, 10)}.${format}`;
  journaliser(c.etat, { acteur: utilisateur.identifiant, role: utilisateur.role, action: "export", cible: `${format}, ${cas.length} cas`, resultat: "succes" });
  return {
    statut: 200,
    corps: format === "csv" ? versCsv(cas) : structuredClone(cas),
    entetes: {
      "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nom}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  };
}

const ADMIN = ["administrateur"] as const;
const APPRENANT = ["apprenant"] as const;
const EXPERT = ["expert"] as const;
const LECTEURS = ["expert", "administrateur"] as const;

const route = (methode: Route["methode"], modele: string, roles: Route["roles"], traiter: Traitement): Route => ({
  methode,
  chemin: new RegExp(`^${modele.replace("{id}", "([^/]+)")}$`),
  roles,
  traiter,
});

const ROUTES: readonly Route[] = [
  route("GET", "/me", null, (_c, u) => rendre(Utilisateur, u)),
  route("GET", "/me/progress", APPRENANT, (c, u) => rendre(Progression, progression(c.etat, u))),
  route("GET", "/specialties", null, (c, u) => rendre(z.array(Specialite), listerSpecialites(c.etat, u))),
  route("POST", "/specialties", ADMIN, (c, u) => rendre(Specialite, ajouterSpecialite(c.etat, u, corps(c, SaisieSpecialite)), 201)),
  route("PATCH", "/specialties/{id}", ADMIN, (c, u) => rendre(Specialite, modifierSpecialite(c.etat, u, c.id, corps(c, ModificationSpecialite)))),
  route("GET", "/users", ADMIN, (c) => rendre(z.array(Utilisateur), c.etat.comptes.map((x) => x.utilisateur))),
  route("POST", "/users", ADMIN, async (c, u) => rendre(Utilisateur, await ajouterUtilisateur(c.etat, u, corps(c, SaisieUtilisateur)), 201)),
  route("PATCH", "/users/{id}", ADMIN, (c, u) => rendre(Utilisateur, modifierUtilisateur(c.etat, u, c.id, corps(c, ModificationUtilisateur)))),
  route("GET", "/cases", LECTEURS, (c, u) => rendre(PageCas, listerCas(c.etat, u, parametres(c, FiltreCas)))),
  route("GET", "/cases/{id}", LECTEURS, (c, u) => rendre(CasVisible, trouverCas(c.etat, u, c.id))),
  route("PATCH", "/cases/{id}", EXPERT, (c, u) => rendre(CasVisible, corrigerCas(c.etat, u, c.id, corps(c, CorrectionCas)))),
  route("POST", "/cases/{id}/validation", EXPERT, (c, u) => rendre(CasVisible, deciderCas(c.etat, u, c.id, corps(c, DecisionCas)))),
  route("POST", "/cases/{id}/issues", EXPERT, (c, u) => rendre(Incoherence, signaler(c.etat, u, c.id, corps(c, SaisieIncoherence)), 201)),
  route("GET", "/issues", LECTEURS, (c, u) => rendre(z.array(Incoherence), listerIncoherences(c.etat, u))),
  route("GET", "/exports", LECTEURS, exporter),
  route("POST", "/extractions", ADMIN, (c, u) => rendre(Extraction, lancerExtraction(c.etat, u), 202)),
  route("GET", "/extractions", ADMIN, (c) => rendre(z.array(Extraction), c.etat.extractions.map((e) => e.vue).reverse())),
  route("GET", "/audit", ADMIN, (c) => rendre(PageAudit, lireAudit(c.etat, parametres(c, FiltreAudit)))),
  route("GET", "/diagnostics", APPRENANT, (c) => rendre(z.array(z.string()), c.etat.diagnostics)),
  route("POST", "/sessions", APPRENANT, (c, u) => {
    const { seance, nouvelle } = ouvrirSeance(c.etat, u);
    return rendre(Seance, seance, nouvelle ? 201 : 200);
  }),
  route("GET", "/sessions/{id}", APPRENANT, (c, u) => rendre(Seance, vueSeance(trouverSeance(c.etat, u, c.id)))),
  route("POST", "/sessions/{id}/actions", APPRENANT, (c, u) => rendre(Seance, agir(trouverSeance(c.etat, u, c.id), corps(c, ActionSeance)))),
  route("POST", "/sessions/{id}/messages", APPRENANT, (c, u) => rendre(Seance, dialoguer(c.etat, trouverSeance(c.etat, u, c.id), corps(c, SaisieMessage).texte))),
  route("POST", "/sessions/{id}/hints", APPRENANT, (c, u) => rendre(Seance, aider(trouverSeance(c.etat, u, c.id)))),
  route("POST", "/sessions/{id}/diagnosis", APPRENANT, (c, u) => rendre(Bilan, conclure(c.etat, u, trouverSeance(c.etat, u, c.id), corps(c, SaisieDiagnostic)))),
  route("GET", "/sessions/{id}/report", APPRENANT, (c, u) => rendre(Bilan, lireBilan(trouverSeance(c.etat, u, c.id)))),
];

async function aiguiller(etat: Etat, requete: RequeteSimulee): Promise<ReponseSimulee> {
  const chemin = requete.chemin.replace(/(.)\/+$/, "$1");
  if (requete.methode === "POST" && chemin === "/auth/login") {
    return rendre(SessionOuverte, await ouvrirSession(etat, corps({ etat, requete, id: "" }, Connexion)));
  }
  if (requete.methode === "POST" && chemin === "/auth/logout") {
    fermerSession(etat, requete.jeton);
    return { statut: 204, corps: null };
  }
  const utilisateur = identifier(etat, requete.jeton);
  for (const r of ROUTES) {
    const trouve = r.methode === requete.methode ? r.chemin.exec(chemin) : null;
    if (!trouve) continue;
    if (r.roles) exigerRole(utilisateur, ...r.roles);
    return r.traiter({ etat, requete, id: trouve[1] ?? "" }, utilisateur);
  }
  throw new ErreurMetier(404, "route_inconnue", "Cette ressource n'existe pas.");
}

export async function traiter(donnees: DonneesInitiales, requete: RequeteSimulee): Promise<ReponseSimulee> {
  try {
    const etat = await obtenirEtat(donnees);
    terminerExtractions(etat);
    return await aiguiller(etat, requete);
  } catch (erreur) {
    if (erreur instanceof ErreurMetier) return { statut: erreur.statut, corps: { code: erreur.code, message: erreur.message } };
    return { statut: 500, corps: { code: "erreur_interne", message: "L'API simulée a rencontré une erreur." } };
  }
}
