// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import type {
  Bilan,
  CasDetail,
  Extraction,
  Incoherence,
  PageAudit,
  PageCas,
  Progression,
  Seance,
  SessionOuverte,
  Specialite,
  Utilisateur,
} from "@/contrats";
import type { CasSimule } from "../types";
import { obtenirEtat, reinitialiser } from "./depot";
import { banc, casFactice, contenuFactice, donneesFactices, idDe, MOT_DE_PASSE, ouvrir, type Client } from "./factices";

const JUSTIFICATION = "Le trouble de la conscience et les examens orientent.";
const TOUT_JUSTE = {
  diagnostic: "Syndrome zêta aigu",
  differentiels: ["Maladie êta", "Maladie thêta"],
  justification: JUSTIFICATION,
  confiance: 3,
};
const BONNES = ["Surveiller de près", "Traiter sans délai"];

const examiner = async (c: Client, s: Seance, ...noms: string[]) => {
  for (const nom of noms) await c.poster(`/sessions/${s.id}/actions`, { type: "examen", cible: idDe(s.examens, nom) });
};
const conclure = async (c: Client, s: Seance, reponse: object, conduites: string[]) =>
  c.poster(`/sessions/${s.id}/diagnosis`, { ...reponse, conduites: conduites.map((l) => idDe(s.conduites_proposees, l)) });
const aider = (c: Client, s: Seance) => c.poster(`/sessions/${s.id}/hints`);

const correction = (cas: CasDetail, modifications: object = {}) => ({
  version: cas.version,
  pathologie: cas.pathologie,
  difficulte: cas.difficulte,
  contenu: cas.contenu,
  provenance: cas.provenance,
  champs_suspects_traites: [],
  commentaire: null,
  ...modifications,
});

const suspect: Partial<CasSimule> = {
  id: "cas-s",
  code: "TST-002",
  statut: "a_verifier",
  champs_suspects: [{ id: "x1", champ: "motif", extrait: "Malaise", raison: "À vérifier", traite: false }],
  champs_suspects_restants: 1,
};
const cardio: Partial<CasSimule> = { id: "cas-c", code: "TST-003", specialite_id: "cardiologie", pathologie: "Pathologie lambda", difficulte: 2 };
const plusieurs = () => donneesFactices([casFactice(), casFactice(suspect), casFactice(cardio)]);

describe("connexion", () => {
  afterEach(() => {
    process.env.SIMULATION_MOT_DE_PASSE = MOT_DE_PASSE;
  });

  it("signale clairement une configuration absente, puis se rétablit", async () => {
    const donnees = donneesFactices();
    delete process.env.SIMULATION_MOT_DE_PASSE;
    await expect(reinitialiser(donnees)).rejects.toThrow("SIMULATION_MOT_DE_PASSE");
    process.env.SIMULATION_MOT_DE_PASSE = MOT_DE_PASSE;
    await expect(obtenirEtat(donnees)).resolves.toBeDefined();
  });

  it("rend le même refus pour un compte inconnu, un mauvais mot de passe ou un compte désactivé", async () => {
    const { appeler, client } = await banc();
    const admin = await client("admin");
    await admin.modifier("/users/compte-apprenant2", { actif: false });
    const refus = await Promise.all([
      appeler("POST", "/auth/login", { corps: { identifiant: "personne", mot_de_passe: MOT_DE_PASSE } }),
      appeler("POST", "/auth/login", { corps: { identifiant: "apprenant1", mot_de_passe: "erreur" } }),
      appeler("POST", "/auth/login", { corps: { identifiant: "apprenant2", mot_de_passe: MOT_DE_PASSE } }),
    ]);
    expect(refus.map((r) => r.statut)).toEqual([401, 401, 401]);
    expect(refus[1]?.corps).toEqual(refus[0]?.corps);
    expect(refus[2]?.corps).toEqual(refus[0]?.corps);
    const audit = (await admin.lire("/audit", { action: "connexion" })).corps as PageAudit;
    expect(audit.elements.filter((e) => e.resultat === "refus")).toHaveLength(3);
    expect(JSON.stringify(audit)).not.toContain("personne");
  });

  it("ouvre une session de 30 minutes que la déconnexion ferme", async () => {
    const { appeler, client, temps, etat } = await banc();
    const { jeton, expire_le } = (
      await appeler("POST", "/auth/login", { corps: { identifiant: "apprenant1", mot_de_passe: MOT_DE_PASSE } })
    ).corps as SessionOuverte;
    expect(jeton.length).toBeGreaterThanOrEqual(43);
    expect(Date.parse(expire_le) - temps.maintenant).toBe(30 * 60_000);
    expect([...etat.jetons.keys()]).not.toContain(jeton);
    expect((await appeler("GET", "/me", { jeton })).statut).toBe(200);
    temps.maintenant += 30 * 60_000;
    expect((await appeler("GET", "/me", { jeton })).statut).toBe(401);

    const autre = await client("apprenant1");
    expect((await autre.poster("/auth/logout")).statut).toBe(204);
    expect((await autre.lire("/me")).statut).toBe(401);
  });

  it("ferme aussitôt les sessions d'un compte désactivé", async () => {
    const { client } = await banc();
    const [admin, apprenant] = [await client("admin"), await client("apprenant1")];
    await admin.modifier("/users/compte-apprenant1", { actif: false });
    expect((await apprenant.lire("/me")).statut).toBe(401);
  });

  it("ne conserve ni ne renvoie de mot de passe", async () => {
    const { client, etat } = await banc();
    const admin = await client("admin");
    expect(JSON.stringify(etat.comptes)).not.toContain(MOT_DE_PASSE);
    expect(JSON.stringify((await admin.lire("/users")).corps)).not.toMatch(/empreinte|"sel"/);
  });
});

describe("droits", () => {
  it("TU11 - un expert d'une autre spécialité ne peut ni lire, ni corriger, ni valider", async () => {
    const { client, etat } = await banc(plusieurs());
    const expert = await client("expert.cardio");
    const [cas] = etat.cas;
    if (!cas) throw new Error("Cas attendu.");
    const reponses = await Promise.all([
      expert.poster("/cases/cas-1/validation", { version: 1, decision: "valide", commentaire: null }),
      expert.lire("/cases/cas-1"),
      expert.modifier("/cases/cas-1", correction(cas)),
      expert.poster("/cases/cas-1/issues", { champ: "motif", description: "Description assez longue" }),
    ]);
    expect(reponses.map((r) => r.statut)).toEqual([403, 403, 403, 403]);
    const page = (await expert.lire("/cases", { specialite_id: "infectiologie" })).corps as PageCas;
    expect(page.total).toBe(0);
    const exportes = (await expert.lire("/exports", { format: "json" })).corps as CasDetail[];
    expect(exportes.map((c) => c.code)).toEqual(["TST-003"]);
  });

  it("limite les incohérences à la spécialité de l'expert", async () => {
    const { client } = await banc(plusieurs());
    const infectio = await client("expert.infectio");
    await infectio.poster("/cases/cas-1/issues", { champ: "motif", description: "Description assez longue" });
    expect((await infectio.lire("/issues")).corps).toHaveLength(1);
    expect((await (await client("expert.cardio")).lire("/issues")).corps).toHaveLength(0);
    expect((await (await client("admin")).lire("/issues")).corps).toHaveLength(1);
  });

  it("refuse chaque route aux rôles non prévus", async () => {
    const { client, appeler } = await banc();
    const [apprenant, expert, admin] = [await client("apprenant1"), await client("expert.infectio"), await client("admin")];
    const interdites = [
      ...["/cases", "/cases/cas-1", "/issues", "/exports", "/users", "/extractions", "/audit"].map((c) => apprenant.lire(c)),
      ...["/users", "/extractions", "/audit", "/me/progress", "/diagnostics"].map((c) => expert.lire(c)),
      ...["/sessions", "/extractions", "/users", "/specialties"].map((c) => expert.poster(c, {})),
      admin.lire("/me/progress"),
      admin.poster("/sessions"),
      admin.modifier("/cases/cas-1", {}),
      admin.poster("/cases/cas-1/validation", {}),
    ];
    for (const r of await Promise.all(interdites)) expect(r.statut).toBe(403);
    for (const c of ["/me", "/cases", "/inconnue"]) expect((await appeler("GET", c)).statut).toBe(401);
    expect((await admin.lire("/inconnue")).statut).toBe(404);
  });

  it("réserve une séance à son propriétaire", async () => {
    const { client } = await banc();
    const s = await ouvrir(await client("apprenant1"));
    const autre = await client("apprenant2");
    const reponses = await Promise.all([
      autre.lire(`/sessions/${s.id}`),
      autre.lire(`/sessions/${s.id}/report`),
      autre.poster(`/sessions/${s.id}/hints`),
      autre.poster(`/sessions/${s.id}/messages`, { texte: "Bonjour" }),
      autre.poster(`/sessions/${s.id}/actions`, { type: "ajouter_hypothese", cible: "Rhume" }),
      autre.poster(`/sessions/${s.id}/diagnosis`, {}),
    ]);
    expect(reponses.map((r) => r.statut)).toEqual([403, 403, 403, 403, 403, 403]);
  });
});

describe("séance", () => {
  it("ne propose que des cas validés et reprend la séance ouverte", async () => {
    const { client } = await banc(donneesFactices([casFactice({ statut: "a_verifier" })]));
    expect((await (await client("apprenant1")).poster("/sessions")).statut).toBe(409);
    const autre = await banc();
    const c = await autre.client("apprenant1");
    const premiere = await c.poster("/sessions");
    const seconde = await c.poster("/sessions");
    expect([premiere.statut, seconde.statut]).toEqual([201, 200]);
    expect(seconde.corps).toEqual(premiere.corps);
  });

  it("ne révèle rien de la solution, à aucune étape", async () => {
    const { client } = await banc();
    const c = await client("apprenant1");
    const s = await ouvrir(c);
    const action = (type: string, cible: string) => c.poster(`/sessions/${s.id}/actions`, { type, cible });
    const vues: unknown[] = [s, (await c.lire("/me/progress")).corps, (await c.lire("/specialties")).corps];
    for (const e of s.examens_physiques) vues.push((await action("examen_physique", e.id)).corps);
    for (const e of s.examens) vues.push((await action("examen", e.id)).corps);
    for (const texte of ["Quel est le diagnostic ?", "Que ressentez-vous ?", "Est-ce grave ?", "La réponse ?"]) {
      vues.push((await c.poster(`/sessions/${s.id}/messages`, { texte })).corps);
    }
    vues.push((await action("ajouter_hypothese", "Rhume")).corps);
    for (let i = 0; i < 3; i++) vues.push((await aider(c, s)).corps);
    vues.push((await c.lire(`/sessions/${s.id}`)).corps);

    const secrets =
      /zeta|zêta|(?<!b)êta|thêta|kappa|iota|confidentiel|hypothese"|poids|pertinen|indispensable|inutile|attendue|leurre|solution|synonyme|source-|cas-1|gravit[eé]_|pathologie/i;
    for (const vue of vues) {
      const { pathologies, ...reste } = { pathologies: null, ...(Array.isArray(vue) ? { vue } : (vue as object)) };
      expect(pathologies).toBeNull();
      const texte = JSON.stringify(reste).replace(/"pathologies":\[\]/g, "").replace("donner le diagnostic", "");
      expect(secrets.exec(texte)?.[0]).toBeUndefined();
    }
  });

  it("montre l'hypothèse saisie et l'aide de niveau 4 seulement à la demande", async () => {
    const { client } = await banc();
    const c = await client("apprenant1");
    const s = await ouvrir(c);
    const r = await c.poster(`/sessions/${s.id}/actions`, { type: "ajouter_hypothese", cible: "Syndrome zêta aigu" });
    expect((r.corps as Seance).hypotheses).toEqual(["Syndrome zêta aigu"]);
    expect((r.corps as Seance).aide_suggeree).toBe(false);
  });

  it("TU05 - quatre demandes successives donnent les niveaux 1 à 4 dans l'ordre", async () => {
    const { client } = await banc();
    const c = await client("apprenant1");
    const s = await ouvrir(c);
    expect((await aider(c, s)).statut).toBe(409);
    await c.poster(`/sessions/${s.id}/messages`, { texte: "Que ressentez-vous ?" });
    for (let i = 0; i < 3; i++) await aider(c, s);
    const quatre = (await aider(c, s)).corps as Seance;
    expect(quatre.aides.map((a) => [a.niveau, a.type])).toEqual([
      [1, "orientation"],
      [2, "focalisation"],
      [3, "interpretation"],
      [4, "explication"],
    ]);
    expect(quatre.points_retires).toBe(20);
    expect((await aider(c, s)).statut).toBe(409);
  });

  it("suggère une aide après deux erreurs distinctes, jusqu'à la prochaine aide", async () => {
    const { client } = await banc();
    const c = await client("apprenant1");
    const s = await ouvrir(c);
    const action = async (type: string, cible: string) =>
      ((await c.poster(`/sessions/${s.id}/actions`, { type, cible })).corps as Seance).aide_suggeree;
    const inutile = idDe(s.examens, "Bilan delta");
    expect(await action("examen", inutile)).toBe(false);
    expect(await action("examen", inutile)).toBe(false);
    expect(await action("ajouter_hypothese", "Rhume")).toBe(true);
    expect(((await aider(c, s)).corps as Seance).aide_suggeree).toBe(false);
    expect(await action("ajouter_hypothese", "Entorse")).toBe(false);
    expect(await action("ajouter_hypothese", "Otite")).toBe(true);
  });

  it("rend « Non disponible » pour un résultat absent et lit les constantes", async () => {
    const { client } = await banc();
    const c = await client("apprenant1");
    const s = await ouvrir(c);
    await examiner(c, s, "Mesure gamma");
    const cible = idDe(s.examens_physiques, "Constantes");
    const vue = (await c.poster(`/sessions/${s.id}/actions`, { type: "examen_physique", cible })).corps as Seance;
    expect(vue.decouvertes[0]).toMatchObject({ libelle: "Mesure gamma", valeur: "Non disponible", disponible: false });
    expect(vue.decouvertes.filter((d) => d.rubrique === "constantes")).toHaveLength(2);
  });

  it("garde le cas tel qu'il était à l'ouverture", async () => {
    const { client, etat } = await banc();
    const c = await client("apprenant1");
    const s = await ouvrir(c);
    const [cas] = etat.cas;
    if (cas) cas.contenu.motif = "Changé";
    expect(((await c.lire(`/sessions/${s.id}`)).corps as Seance).cas.motif).toBe("Malaise depuis hier");
  });
});

describe("bilan", () => {
  it("TU02 - tout juste avec deux aides donne 90", async () => {
    const { client } = await banc();
    const c = await client("apprenant1");
    const s = await ouvrir(c);
    await examiner(c, s, "Dosage alpha", "Imagerie bêta");
    await aider(c, s);
    await aider(c, s);
    expect((await c.lire(`/sessions/${s.id}/report`)).statut).toBe(409);
    const bilan = (await conclure(c, s, TOUT_JUSTE, BONNES)).corps as Bilan;
    expect(bilan).toMatchObject({ score: 90, points_retires: 10, aides_utilisees: 2, classement: "exact", erreurs: [] });
    expect((await c.lire(`/sessions/${s.id}/report`)).corps).toEqual(bilan);
  });

  it("TU03 - seul le diagnostic juste, sans aide, donne 40 et relève les erreurs", async () => {
    const { client } = await banc();
    const c = await client("apprenant1");
    const s = await ouvrir(c);
    await examiner(c, s, "Bilan delta");
    const reponse = { ...TOUT_JUSTE, differentiels: [], justification: "Une justification sans rapport utile." };
    const bilan = (await conclure(c, s, reponse, ["Ne rien faire"])).corps as Bilan;
    expect(bilan.score).toBe(40);
    expect(bilan.bareme.map((b) => b.points)).toEqual([40, 0, 0, 0]);
    expect(bilan.erreurs.map((e) => e.type)).toEqual([
      "conclusion_prematuree",
      "differentiel_oublie",
      "examen_inutile",
      "signe_gravite_ignore",
    ]);
  });

  it("annule le diagnostic et le raisonnement après l'aide de niveau 4", async () => {
    const { client } = await banc();
    const c = await client("apprenant1");
    const s = await ouvrir(c);
    await examiner(c, s, "Dosage alpha", "Imagerie bêta");
    for (let i = 0; i < 4; i++) await aider(c, s);
    const bilan = (await conclure(c, s, TOUT_JUSTE, BONNES)).corps as Bilan;
    expect(bilan.score).toBe(40);
    expect(bilan.bareme[0]?.points).toBe(0);
    const de = (nom: string) => bilan.maitrises.find((m) => m.competence === nom);
    expect(de("raisonnement")?.apres).toBeLessThan(0.2);
    expect(de("choix_examens")?.apres).toBeGreaterThan(0.2);
  });

  it("ne descend jamais sous zéro", async () => {
    const { client } = await banc();
    const c = await client("apprenant1");
    const s = await ouvrir(c);
    await examiner(c, s, "Bilan delta");
    await aider(c, s);
    const faux = { ...TOUT_JUSTE, diagnostic: "Rhume", differentiels: [] };
    expect((await conclure(c, s, faux, ["Ne rien faire"])).corps).toMatchObject({ score: 0, classement: "faux" });
  });

  it("observe l'interrogatoire et l'examen physique à partir de 60 %", async () => {
    const { client } = await banc();
    const c = await client("apprenant1");
    const s = await ouvrir(c);
    const questions = ["Quel âge avez-vous ?", "Que ressentez-vous ?", "Avez-vous des allergies ?", "Fumez-vous ?", "Quelle est la température ?"];
    for (const texte of questions) await c.poster(`/sessions/${s.id}/messages`, { texte });
    for (const nom of ["Abdomen", "Peau"]) {
      await c.poster(`/sessions/${s.id}/actions`, { type: "examen_physique", cible: idDe(s.examens_physiques, nom) });
    }
    const bilan = (await conclure(c, s, TOUT_JUSTE, BONNES)).corps as Bilan;
    const montees = bilan.maitrises.filter((m) => m.apres > m.avant).map((m) => m.competence);
    expect(montees).toEqual(["interrogatoire", "examen_physique", "raisonnement", "conduite"]);
  });

  it("refuse une conduite inconnue et toute action après la conclusion", async () => {
    const { client } = await banc();
    const c = await client("apprenant1");
    const s = await ouvrir(c);
    expect((await c.poster(`/sessions/${s.id}/diagnosis`, { ...TOUT_JUSTE, conduites: ["inconnue"] })).statut).toBe(422);
    expect((await conclure(c, s, TOUT_JUSTE, BONNES)).statut).toBe(200);
    expect((await conclure(c, s, TOUT_JUSTE, BONNES)).statut).toBe(409);
    expect((await c.poster(`/sessions/${s.id}/messages`, { texte: "Encore ?" })).statut).toBe(409);
    expect((await aider(c, s)).statut).toBe(409);
  });

  it("met à jour la progression de ce seul apprenant", async () => {
    const { client } = await banc();
    const c = await client("apprenant1");
    const avant = (await c.lire("/me/progress")).corps as Progression;
    expect(avant.competences.every((x) => x.palier === "non_evalue" && x.observations === 0)).toBe(true);
    const s = await ouvrir(c);
    expect(((await c.lire("/me/progress")).corps as Progression).seance_en_cours).toBe(s.id);
    await conclure(c, s, TOUT_JUSTE, BONNES);
    const apres = (await c.lire("/me/progress")).corps as Progression;
    expect(apres.historique).toHaveLength(1);
    expect(apres.seance_en_cours).toBeNull();
    expect(apres.maitrises).toHaveLength(5);
    expect(apres.erreurs).toContainEqual({ type: "conclusion_prematuree", nombre: 1 });
    const autre = (await (await client("apprenant2")).lire("/me/progress")).corps as Progression;
    expect(autre.historique).toEqual([]);
  });
});

describe("cas", () => {
  it("filtre, cherche, trie et pagine", async () => {
    const { client } = await banc(plusieurs());
    const admin = await client("admin");
    const codes = async (p: Record<string, string>) => ((await admin.lire("/cases", p)).corps as PageCas).elements.map((c) => c.code);
    expect(await codes({ tri: "code", ordre: "asc" })).toEqual(["TST-001", "TST-002", "TST-003"]);
    expect(await codes({ recherche: "LÀMBDA" })).toEqual(["TST-003"]);
    expect(await codes({ statut: "a_verifier" })).toEqual(["TST-002"]);
    expect(await codes({ difficulte: "2" })).toEqual(["TST-003"]);
    expect(await codes({ tri: "code", ordre: "asc", taille: "2", page: "2" })).toEqual(["TST-003"]);
    expect((await admin.lire("/cases", { page: "0" })).statut).toBe(422);
  });

  it("n'envoie ni leurres ni synonymes à l'expert", async () => {
    const { client } = await banc();
    const r = await (await client("expert.infectio")).lire("/cases/cas-1");
    expect(Object.keys(r.corps as object)).not.toEqual(expect.arrayContaining(["conduites_leurres"]));
    expect(JSON.stringify(r.corps)).not.toContain("synonymes_diagnostic");
  });

  it("remet un cas validé à vérifier après correction et refuse une version périmée", async () => {
    const { client } = await banc();
    const expert = await client("expert.infectio");
    const cas = (await expert.lire("/cases/cas-1")).corps as CasDetail;
    const provenance = [{ champ: "motif", statut: "ajoute" as const, auteur: "Quelqu'un d'autre", source: null }];
    const contenu = { ...cas.contenu, antecedents_familiaux: null };
    const corrige = (await expert.modifier("/cases/cas-1", correction(cas, { provenance, contenu }))).corps as CasDetail;
    expect(corrige).toMatchObject({ statut: "a_verifier", version: 2, rubriques_manquantes: ["antecedents_familiaux"] });
    expect(corrige.provenance[0]?.auteur).toBe("Expert infectiologie");
    expect(corrige.historique.at(-1)?.action).toBe("correction");
    expect((await expert.modifier("/cases/cas-1", correction(cas))).statut).toBe(409);
    expect((await expert.poster("/cases/cas-1/validation", { version: 1, decision: "valide", commentaire: null })).statut).toBe(409);
  });

  it("refuse de valider un cas suspect ou incomplet, puis l'accepte", async () => {
    const { client } = await banc(plusieurs());
    const expert = await client("expert.infectio");
    const valider = (version: number) => expert.poster("/cases/cas-s/validation", { version, decision: "valide", commentaire: null });
    expect((await valider(1)).statut).toBe(422);
    const cas = (await expert.lire("/cases/cas-s")).corps as CasDetail;
    const vide = contenuFactice();
    vide.solution = { ...vide.solution, explication: " ", sources: [] };
    await expert.modifier("/cases/cas-s", correction(cas, { contenu: vide, champs_suspects_traites: ["x1"] }));
    const refus = await valider(2);
    expect(refus.statut).toBe(422);
    expect(JSON.stringify(refus.corps)).toContain("l'explication, au moins une source");
    await expert.modifier("/cases/cas-s", correction(cas, { version: 2 }));
    expect((await valider(3)).corps).toMatchObject({ statut: "valide", champs_suspects_restants: 0 });
    const rejet = await expert.poster("/cases/cas-s/validation", { version: 3, decision: "rejete", commentaire: null });
    expect(rejet.statut).toBe(422);
  });

  it("suit une incohérence dans le temps", async () => {
    const { client, temps } = await banc();
    const expert = await client("expert.infectio");
    await expert.poster("/cases/cas-1/issues", { champ: "motif", description: "Description assez longue" });
    const lire = async () => ((await expert.lire("/issues")).corps as Incoherence[])[0];
    expect(await lire()).toMatchObject({ statut: "signalee", reponse: null });
    temps.maintenant += 6_000;
    expect((await lire())?.etapes.map((e) => e.statut)).toEqual(["signalee", "transmise"]);
    temps.maintenant += 20_000;
    const fin = await lire();
    expect(fin?.statut).toBe("traitee");
    expect(fin?.reponse).toBeTruthy();
  });
});

describe("administration", () => {
  const nouveau = { identifiant: "nouveau", nom_affiche: "Nouveau", role: "apprenant", specialite_id: null, mot_de_passe: "douze-caracteres" };

  it("TU09 - extraire deux fois la même consultation ne crée qu'un seul cas", async () => {
    const { client, temps, etat } = await banc();
    const admin = await client("admin");
    const lancer = async () => {
      const r = await admin.poster("/extractions");
      expect(r.statut).toBe(202);
      expect((await admin.poster("/extractions")).statut).toBe(409);
      temps.maintenant += 4_000;
      return ((await admin.lire("/extractions")).corps as Extraction[])[0];
    };
    expect(await lancer()).toMatchObject({ statut: "reussie", cas_crees: 2, doublons_ignores: 0, champs_suspects: 2 });
    expect(await lancer()).toMatchObject({ statut: "reussie", cas_crees: 0, doublons_ignores: 2, champs_suspects: 0 });
    const extraits = etat.cas.filter((c) => c.code.startsWith("EXT-"));
    expect(extraits).toHaveLength(2);
    expect(extraits.every((c) => c.fictif && c.statut === "a_verifier" && c.rubriques_manquantes.length > 0)).toBe(true);
    expect(JSON.stringify(etat.cas)).not.toContain("consultation-fictive");
  });

  it("crée et modifie un compte, avec ses garde-fous", async () => {
    const { client, appeler } = await banc();
    const admin = await client("admin");
    const cree = await admin.poster("/users", nouveau);
    expect(cree.statut).toBe(201);
    expect((await admin.poster("/users", { ...nouveau, identifiant: "NOUVEAU" })).statut).toBe(409);
    expect((await admin.poster("/users", { ...nouveau, identifiant: "autre", role: "expert" })).statut).toBe(422);
    const { id } = cree.corps as Utilisateur;
    expect((await admin.modifier(`/users/${id}`, { role: "expert" })).statut).toBe(422);
    expect((await admin.modifier(`/users/${id}`, { role: "expert", specialite_id: "cardiologie" })).corps).toMatchObject({ role: "expert" });
    const connexion = await appeler("POST", "/auth/login", { corps: { identifiant: "nouveau", mot_de_passe: "douze-caracteres" } });
    expect(connexion.statut).toBe(200);
  });

  it("empêche un administrateur de se désactiver ou de se rétrograder", async () => {
    const { client } = await banc();
    const admin = await client("admin");
    expect((await admin.modifier("/users/compte-admin", { actif: false })).statut).toBe(409);
    expect((await admin.modifier("/users/compte-admin", { role: "apprenant" })).statut).toBe(409);
    expect((await admin.modifier("/users/compte-admin", { nom_affiche: "Administration" })).statut).toBe(200);
  });

  it("gère les spécialités et masque leurs pathologies aux apprenants", async () => {
    const { client } = await banc();
    const [admin, apprenant] = [await client("admin"), await client("apprenant1")];
    const cree = await admin.poster("/specialties", { nom: "Pédiatrie", pathologies: ["Une", "une"] });
    expect(cree.corps).toMatchObject({ id: "pediatrie", pathologies: ["Une"], nombre_cas: 0, active: true });
    expect((await admin.poster("/specialties", { nom: "pediatrie", pathologies: [] })).statut).toBe(409);
    await admin.modifier("/specialties/infectiologie", { active: false });
    expect((await apprenant.poster("/sessions")).statut).toBe(409);
    const liste = (await apprenant.lire("/specialties")).corps as Specialite[];
    expect(liste.flatMap((s) => s.pathologies)).toEqual([]);
  });

  it("exporte en JSON et en CSV protégé", async () => {
    const { client } = await banc(donneesFactices([casFactice({ pathologie: "=HYPERLINK(1)" })]));
    const expert = await client("expert.infectio");
    const csv = await expert.lire("/exports", { format: "csv" });
    expect(String(csv.corps).startsWith("\uFEFF")).toBe(true);
    expect(csv.corps).toContain(`"'=HYPERLINK(1)"`);
    expect(csv.entetes?.["Content-Disposition"]).toBe('attachment; filename="cas-cliniques-2026-01-10.csv"');
    expect((await expert.lire("/exports", { format: "json" })).corps).toHaveLength(1);
    expect((await expert.lire("/exports", { format: "pdf" })).statut).toBe(422);
  });

  it("n'exporte ni cas à l'anonymisation douteuse, ni extrait suspect", async () => {
    const suspect = (traite: boolean) => [{ id: "s1", champ: "motif", extrait: "Nom en clair", raison: "Nom de personne possible", traite }];
    const { client } = await banc(
      donneesFactices([
        casFactice({ id: "cas-1", code: "TST-001", champs_suspects: suspect(true) }),
        casFactice({ id: "cas-2", code: "TST-002", statut: "a_verifier", champs_suspects: suspect(false), champs_suspects_restants: 1 }),
      ]),
    );
    const expert = await client("expert.infectio");
    const json = (await expert.lire("/exports", { format: "json" })).corps as CasDetail[];
    expect(json.map((c) => c.code)).toEqual(["TST-001"]);
    const csv = (await expert.lire("/exports", { format: "csv" })).corps;
    expect(csv).not.toContain("TST-002");
    expect(JSON.stringify(json) + csv).not.toContain("Nom en clair");
    expect(((await expert.lire("/cases", { anonymise: "oui" })).corps as PageCas).total).toBe(1);
  });

  it("journalise les actions sans donnée de patient", async () => {
    const { client } = await banc();
    const [admin, expert] = [await client("admin"), await client("expert.infectio")];
    const cas = (await expert.lire("/cases/cas-1")).corps as CasDetail;
    await expert.poster("/cases/cas-1/issues", { champ: "motif", description: "Description assez longue" });
    await expert.lire("/exports", { format: "csv" });
    await expert.modifier("/cases/cas-1", correction(cas));
    await expert.poster("/cases/cas-1/validation", { version: 2, decision: "valide", commentaire: null });
    await expert.poster("/cases/cas-1/validation", { version: 2, decision: "rejete", commentaire: "À revoir" });
    await admin.poster("/extractions");
    await admin.poster("/users", nouveau);
    await admin.poster("/specialties", { nom: "Pédiatrie", pathologies: [] });
    const audit = (await admin.lire("/audit", { taille: "50" })).corps as PageAudit;
    expect(new Set(audit.elements.map((e) => e.action)).size).toBe(9);
    expect(JSON.stringify(audit)).not.toMatch(/Malaise|40-49|Description|douze/);
    const page = (await admin.lire("/audit", { taille: "2", page: "2" })).corps as PageAudit;
    expect([page.elements.length, page.page, page.total]).toEqual([2, 2, audit.total]);
  });

  it("rend des erreurs lisibles en français", async () => {
    const { client } = await banc();
    const c = await client("apprenant1");
    const s = await ouvrir(c);
    expect((await c.poster(`/sessions/${s.id}/messages`)).statut).toBe(400);
    const r = await c.poster(`/sessions/${s.id}/messages`, { texte: 3 });
    expect(r).toMatchObject({ statut: 422, corps: { code: "saisie_invalide" } });
    expect(JSON.stringify(r.corps)).toMatch(/invalide/i);
    expect(JSON.stringify(r.corps)).not.toMatch(/expected|invalid input/i);
  });
});
