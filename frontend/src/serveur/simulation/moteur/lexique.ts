import { normaliser } from "./texte";

// Expressions courantes et leur équivalent dans un dossier, sur texte normalisé.
const EQUIVALENCES: [RegExp, string][] = [
  [/\b(mal|maux|douleurs?) (a |de |dans )?(la |votre |sa )?tete\b|\bmigraine/, "cephalees"],
  [/\bcephalee/, "cephalees"],
  [/\bventre|\bestomac|\babdom/, "abdominale abdomen"],
  [/\bpoitrine|\bthora/, "thoracique thorax etau"],
  [/\bsouffle\b|\bessouffl|\brespire[rz]?\b|\bdyspnee/, "essoufflement dyspnee"],
  [/\bvomi/, "vomissements"],
  [/\bnausee|\becoeur|\benvie de vomir/, "nausees"],
  [/\bfievre|\bfebrile|\bchaud\b/, "fievre"],
  [/\bfatigu|\basthenie|\bepuise/, "fatigue asthenie"],
  [/\bgonfl|\boedeme|\benfl/, "gonflement oedemes"],
  [/\bcourbatur|\bmuscl|\bmal partout/, "courbatures myalgies"],
  [/\bfrisson|\btrembl/, "frissons"],
  [/\bsueur|\btranspir/, "sueurs"],
  [/\bconstip|\bselles?\b/, "constipation"],
  [/\bdiarrh|\bselles?\b/, "diarrhee"],
  [/\bconvuls|\bcrises?\b/, "convulsions"],
  [/\bconscience|\bconnaissance|\bevanoui|\brepond\b|\bsomnol|\bconfus/, "conscience somnolence confusion"],
  [/\bvision|\bvue\b|\bvoir\b|\bvoyez|\byeux\b/, "vision"],
  [/\bboire\b|\bboit\b/, "refus boire"],
  [/\btouss/, "toux"],
  [/\basthmat/, "asthme"],
  [/\bhypertendu/, "hypertension"],
  [/\bpalu/, "paludisme palustre"],
];

export function enrichir(question: string): string {
  const q = normaliser(question);
  // « Trouble » est trop général pour désigner un symptôme à lui seul.
  return [q.replace(/\btroubles?\b/g, ""), ...EQUIVALENCES.filter(([motif]) => motif.test(q)).map(([, ajout]) => ajout)].join(" ");
}

/** Symptômes courants : permet de dire qu'un signe est absent du dossier. */
export const SYMPTOMES_CONNUS =
  /\b(toux|touss|fievre|diarrh|vomi|nausee|frisson|cephalee|migraine|douleur|mal (a|au|aux|dans)|saign|convuls|crises?\b|fatigu|essouffl|palpit|vertig|oedeme|gonfl|eruption|bouton|demange|constip|urin|sueur|transpir|appetit|maigri|perdu du poids|vision|vue\b|somnol|confus|connaissance|vomissement|crach|brulure|raideur)/;

export const MALADIES_CONNUES =
  /\b(diabet|hypertens|hypertendu|asthm|drepano|vih\b|sida|epilep|tubercul|palu|typhoid|hepatit|cancer|cardiaque|avc\b|ulcere|arthrose|vaccin|migraineu|insuffisance|anemi|cholesterol)/;

export const DOMAINES = {
  famille: /\b(famil|parents?\b|pere\b|mere\b|freres?\b|soeurs?\b|heredit|fratrie|entourage)/,
  etat_civil: /\b(marie|celibataire|etat civil|situation (familiale|matrimoniale)|conjoint|divorce|veuf|veuve|en couple)/,
  allergies: /\ballerg/,
  chirurgies: /\b(chirurg|operee?s?\b|operations?\b|interventions?\b)/,
  obstetricaux: /\b(grossesse|enceinte|accouch|obstetri|gyneco|fausse couche)/,
  maladies: /\b(antecedents?\b|maladies?\b|deja (eu|ete|souffert|malade)|hospitalis|chronique|problemes? de sante)/,
  traitement: /\b(traitements?\b|medicaments?\b|comprimes?\b|remedes?\b|automedic|posologie|ordonnance|pilule|tisane|sirop|soign|prenez vous (du|de|des|un|une)\b)/,
  eau: /\b(eau\b|puits\b|forage\b|robinet\b)/,
  moustiquaire: /\bmoustiqu/,
  animal: /\b(animal|animaux|chiens?\b|chats?\b|betail|volaille)/,
  voyages: /\b(voyag|deplacements?\b|sejour|etranger\b)/,
  sport: /\b(sport|activites? physiques?|exercices? physiques?)/,
  addictions: /\b(tabac|fum(e|ez|er|eur|euse)\b|alcool|drogue|addict|cigarette|stupefiant)/,
  mode_de_vie: /\b(modes? de vie|habitudes?\b|hygiene|quotidien\b|logement|alimentation|ou (vivez|habitez|vit|habite))/,
  age: /\b(quel age|age\b)/,
  sexe: /\b(sexe\b|homme ou (une )?femme|garcon ou (une )?fille)/,
  profession: /\b(metier|profession|travail|emploi\b|dans la vie\b)/,
  enfants: /\b(combien d enfants?|avez vous des enfants|nombre d enfants)/,
  groupe_sanguin: /\b(groupe sanguin|rhesus)/,
  identite: /\b(presentez vous|qui etes vous|identite|parlez (moi )?de vous)/,
  motif: /\b(amene|motif\b|pourquoi (venez|consultez|etes|avez)|que puis je|ne va pas|vous plaignez|quel est (le|votre) probleme|qu avez vous\b$)/,
  examen: /\b(examen (physique|clinique)|examiner?\b|auscult|palp|inspect)/,
  complementaire:
    /\b(analyses?\b|radio|scanner|echograph|irm\b|prise de sang|bilan (sanguin|biologique)|hemocultur|coprocultur|tdr\b|ecg\b|electrocard|electroenceph|laboratoire|tests?\b|troponine|glycemie|goutte epaisse|ponction|widal)/,
  constantes: /\b(constantes?\b|signes vitaux|parametres vitaux)/,
} as const;

export const CONSTANTES: { question: RegExp; nom: RegExp; libelle: string; facultative?: true }[] = [
  { question: /\btemperature/, nom: /temperature|^t$/, libelle: "Température" },
  { question: /\b(tension|pression arterielle|ta\b)/, nom: /tension|pression|^ta$/, libelle: "Tension artérielle" },
  { question: /\b(frequence cardiaque|pouls|rythme cardiaque|fc\b)/, nom: /cardiaque|pouls|^fc$/, libelle: "Fréquence cardiaque" },
  { question: /\b(frequence respiratoire|rythme respiratoire|fr\b)/, nom: /respiratoire|^fr$/, libelle: "Fréquence respiratoire" },
  { question: /\b(saturation|spo2|oxygene)/, nom: /saturation|spo2|oxygene/, libelle: "Saturation en oxygène" },
  { question: /\b(combien pes|quel (est )?(votre |son |le )?poids|poids (actuel|du patient)|pesez)/, nom: /^poids/, libelle: "Poids" },
  { question: /\b(prise de poids|pris du poids|grossi)/, nom: /^prise de poids/, libelle: "Prise de poids", facultative: true },
  { question: /\bconscience\b/, nom: /^conscience/, libelle: "Conscience", facultative: true },
  { question: /\b(taille\b|mesurez vous)/, nom: /^taille/, libelle: "Taille" },
];

/** Demande directe de la réponse, quel que soit le diagnostic cité. */
export function demandeDiagnostic(question: string, diagnostics: readonly string[]): boolean {
  const q = normaliser(question);
  if (/\b(diagnostic|solution|reponse|pathologie)\b/.test(q)) return true;
  if (/\bquelle (est (la|ma|votre|sa) )?maladie (ai je|a t (il|elle)|est ce|s agit)|\bnom de (la|ma|votre|sa) maladie|\bquelle est (la|ma|votre|sa) maladie\b/.test(q)) return true;
  if (/\bqu est ce que (j ai|il a|elle a|le patient a|la patiente a)\b/.test(q)) return true;
  if (!/^(est ce (que c est |bien )?(un|une|le|la|l|du|de la)\b|c est |s agit il|serait ce|pensez vous a)/.test(q)) return false;
  return MALADIES_CONNUES.test(q) || diagnostics.some((d) => q.includes(normaliser(d)));
}
