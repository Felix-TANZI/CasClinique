"""Listes utilisées par l'anonymisation, en minuscules et sans accent. À compléter à l'usage : un mot clinique absent de
VOCABULAIRE et écrit avec une majuscule au milieu d'une phrase est masqué par prudence."""

VILLES = {  # ville du Cameroun -> région
    "Adamaoua": "banyo meiganga ngaoundal ngaoundere tibati tignere",
    "Centre": "akonolinga ayos bafia eseka mbalmayo mbandjock mfou monatele nanga-eboko ngoumou nkoteng obala soa "
              "yaounde",
    "Est": "abong-mbang batouri belabo bertoua garoua-boulai lomie yokadouma",
    "Extrême-Nord": "blangoua kaele kousseri maroua mokolo mora waza yagoua",
    "Littoral": "bonaberi douala edea loum manjo mbanga melong nkongsamba penja yabassi",
    "Nord": "figuil garoua guider pitoa poli tchollire",
    "Nord-Ouest": "bamenda batibo fundong kumbo mbengwi ndop nkambe wum",
    "Ouest": "bafang bafoussam baham bandja bandjoun bangangte bangou batie dschang foumban foumbot mbouda tonga",
    "Sud": "ambam campo djoum ebolowa kribi lolodorf mvangan sangmelima zoetele",
    "Sud-Ouest": "buea ekondo-titi idenau kumba limbe mamfe mundemba muyuka tiko",
}
REGION_DE = {ville: region for region, villes in VILLES.items() for ville in villes.split()}
PAYS = tuple(
    "afrique-du-sud algerie allemagne angola belgique benin burkina-faso burundi canada centrafrique chine congo "
    "cote-d-ivoire egypte espagne etats-unis ethiopie france gabon ghana guinee-equatoriale guinee inde italie kenya "
    "liberia libye madagascar mali maroc mauritanie niger nigeria ouganda rdc royaume-uni rwanda senegal suisse tchad "
    "togo tunisie turquie".split()
)

# Début de mot -> catégorie large. Un métier absent d'ici est masqué : il peut suffire à reconnaître la personne.
PROFESSIONS = {
    "commerc": "Commerce", "vendeu": "Commerce", "cultivat": "Agriculture", "agricult": "Agriculture",
    "eleveu": "Agriculture", "enseignant": "Enseignement", "instituteur": "Enseignement", "eleve": "Élève ou étudiant",
    "etudiant": "Élève ou étudiant", "menager": "Au foyer", "femme au foyer": "Au foyer", "chauffeur": "Transport",
    "moto-taxi": "Transport", "mecanicien": "Artisanat ou bâtiment", "macon": "Artisanat ou bâtiment",
    "menuisier": "Artisanat ou bâtiment", "coutur": "Artisanat ou bâtiment", "artisan": "Artisanat ou bâtiment",
    "infirmi": "Santé", "fonctionnaire": "Administration", "secretaire": "Administration",
    "sans emploi": "Sans emploi", "sans profession": "Sans emploi", "retraite": "Retraite",
}

# Mots qui ne sont jamais un nom, même après « Mme » ou « Dr ».
GRAMMAIRE = set("""
a ai ait alors apres as au aucun aucune aussi aux avait avant avec avoir c ce cela ces cet cette ceux chez comme
contre d
dans de depuis des des deux donc du durant elle elles en encore ensuite entre envers environ est et etait ete etre
eu fait
hors il ils j jusque jusqu l la le les leur leurs lors lorsque lui m ma mais malgre meme mes moins mon n ne ni non
nos notre
nous on ont ou par parfois pas pendant peu plus plusieurs pour pourtant puis quand que quel quelle quelques qui rien
s sa
sans se selon sera ses si soit son sont sous suite sur surtout t ta tandis tous tout toute toutes tres trop trois un
une vers
via voici vos votre vous y ainsi afin car ca lequel laquelle dont autre autres chaque dit dite souffre souhaite
presente
rapporte signale consulte vient venu venue revient refuse habite vit travaille prend tousse vomit declare decrit
""".split())

VOCABULAIRE = set("""
patient patiente personne enfant nourrisson bebe garcon fille fils homme femme mere pere frere soeur parent oncle
tante
cousin voisin ami epoux epouse mari grand petit jeune adulte famille docteur medecin professeur infirmier infirmiere
monsieur madame mademoiselle dr pr mr mme mlle major urgence urgences service hopital clinique centre sante
pharmacie
quartier village ville rue avenue carrefour marche route region pays domicile maison ecole lycee travail eglise
nord sud est ouest littoral adamaoua extreme cameroun camerounais camerounaise afrique
janvier fevrier mars avril mai juin juillet aout septembre octobre novembre decembre lundi mardi mercredi jeudi
vendredi
samedi dimanche jour journee semaine mois an annee heure minute seconde matin midi soir nuit hier demain aujourd hui
veille
fievre febrile toux tousse frisson sueur douleur douloureux douloureuse mal maux tete cephalee poitrine thorax
thoracique
abdomen abdominal abdominale ventre diarrhee vomissement nausee constipation brulure urine urinaire urinant dysurie
selle
sang saignement gorge nez oreille oeil yeux vue vision peau eruption cutane cutanee demangeaison plaie bouton
rougeur
palpitation essoufflement dyspnee effort repos fatigue asthenie faiblesse vertige malaise perte connaissance
conscience
convulsion confusion raideur nuque jambe bras avant main pied genou cheville dos lombaire articulation musculaire
courbature
oedeme gonflement gonfle poids taille appetit amaigrissement anorexie sommeil insomnie paleur pale conjonctive
ictere jaune
deshydratation hydratation langue pli gencive dent ganglion foie rate rein coeur cardiaque poumon pulmonaire
respiratoire
respiration souffle bruit rale sibilant crepitant murmure vesiculaire auscultation palpation percussion inspection
temperature tension arterielle pression pouls frequence saturation oxygene glycemie glasgow score diurese constante
systolique diastolique imc indice masse corporelle perimetre
paludisme palu falciparum plasmodium typhoide tuberculosis mycobacterium tuberculose hepatite grippe covid rougeole
varicelle
meningite pneumonie bronchite angine cholera dengue sida infection infectieux hypertension hypertendu hypertendue
diabete
diabetique asthme asthmatique drepanocytose drepanocytaire epilepsie infarctus avc insuffisance cancer ulcere
gastrite
anemie allergie allergique maladie syndrome signe symptome crise antecedent chronique aigu aigue severe grave leger
legere
legerement modere moderee modere intense faible normal normale normaux anormal anormale regulier reguliere
irregulier
irreguliere irregulierement stable bon bonne mauvais mauvaise absent absente present positif positive negatif
negative
partiel partielle total complet complete diffus diffuse localise localisee bilateral bilaterale droit droite gauche
haut bas superieur inferieur central quelque plusieurs fluctuant fluctuante progressif progressive brutal brutale
continu
continue intermittent intermittente persistant persistante croissant augmente augmentation diminue diminution
ameliore
amelioration aggravation aggrave stationnaire rapide lent lente sec seche gras grasse clair propre rouge blanc
blanche noir
examen examens clinique physique general neurologique analyse bilan resultat radiographie radio echographie
echocardiographie
scanner electrocardiogramme goutte epaisse frottis hemoculture uroculture coproculture ponction prelevement
numeration
leucocyte plaquette hemoglobine creatinine uree ionogramme troponine biopsie serologie test tdr nfs crp vs ecg irm
hta vih
vhb vhc ist mst bpco orl spo ph pco po o2 co2 hba1c asat alat gaj inr tp tca bnp ldl hdl tsh psa ta fc fr tas tad ab
iv im sc
vd vg ii iii vi oms msf bcg vat dtc ains iec ara
traitement medicament comprime gelule sirop perfusion injection dose posologie prise orale oral intraveineuse
intramusculaire
voie antibiotique antipaludique antalgique antihypertenseur vaccin vaccination ordonnance automedication efficace
efficacite
paracetamol doliprane efferalgan ibuprofene aspirine amoxicilline augmentin ceftriaxone ciprofloxacine metronidazole
cotrimoxazole bactrim penicilline artemether lumefantrine coartem artesunate quinine amlodipine captopril enalapril
losartan
furosemide lasix bisoprolol atenolol hydrochlorothiazide metformine insuline omeprazole salbutamol ventoline fer
zinc sro
vitamine tradipraticien traditionnel tisane
chirurgie operation appendicectomie cesarienne hernie fracture accident hospitalisation hospitalise grossesse
accouchement
enceinte regles menstruation avortement menopause contraception
eau robinet puits forage source moustiquaire utilise utilisee impregnee chien chat animal voyage retour sejour
football
course marche sport velo natation danse tabac alcool cafe biere vin cigarette tasse verre paquet drogue escalier
escaliers
montee debut fin duree evolution motif controle suivi suivie visite rendez consultation renseigne renseignee precise
connu
connue note notee aucune aucun oui neant ras rare rares frequent frequente souvent toujours jamais permanent
permanente
occasionnel occasionnelle quotidien quotidienne premier premiere deuxieme troisieme dernier derniere fois moitie
marie mariee celibataire veuf veuve divorce divorcee separe separee concubinage union libre oui commerce agriculture
transport administration retraite enseignement artisanat batiment foyer emploi
accompagne accompagnee adresse adressee amene amenee envoye envoyee refere referee transfere transferee sensible
sensibilite
mobile souple tendu ballonne deux trois quatre cinq six sept huit neuf dix cote cotes chaud froid tiede bassin
hanche epaule
coude poignet doigt orteil visage bouche levre cou ongle cheveux muqueuse pharynx amygdale tympan nasal nasale
ecoulement
expectoration crachat glaire glaireuse liquide aqueuse sanglante purulent purulente oppression serrement irradiation
ui hb ht cd vgm pam ves tcmh ccmh hcg pcr gcs eva traite traitee debute apparait apparu apparue associe associee
isole isolee
pa sus cni tel contact joignable vu vue pris prise note recherche acheter achete arrete arretee ne nee opere operee
compatible
widal kernig brudzinski babinski blantyre lasegue murphy wells holter doppler gram salmonella typhi paratyphi
escherichia
coli streptocoque staphylocoque hrp di dii diii avf avl avr st qrs qt fevg rythme sinusal hypertrophie ventriculaire
hypokinesie turgescent turgescente somnolent somnolente desoriente desorientee hemorragie nodule symetrique proteine
extremite globule gros grosse eleve elevee vomit azithromycine clopidogrel statine heparine warfarine digoxine
spironolactone
orthopnee syncope tachycardie bradycardie arythmie hepatomegalie splenomegalie adenopathie
""".split()) - {"marie", "fin", "source", "rose"}

MOIS = "janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre"
