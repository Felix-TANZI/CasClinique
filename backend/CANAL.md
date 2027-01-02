# Canal COMPUCLINIC

Le canal fait entrer des consultations anonymisées dans CasClinique et renvoie à COMPUCLINIC les incohérences signalées
par les experts. **Pour l'instant, la source est une fausse base** (`agent/fausse_base.py`) : personnes, consultations et
schéma sont inventés. Les cas qui en viennent portent `fictif = vrai`.

## Flux

```
        COMPUCLINIC                               |               CasClinique
                                                  |
 base --(lecture seule)--> agent                  |    canal (8443, mTLS)        API (8000)
                             |                    |        |                         |
                             |--- GET  /agent/ordres ----->|<---- base de données ---|<-- POST /extractions
                             |                    |        |                         |    (administrateur)
        range, anonymise,    |                    |        |
        contrôle, signe      |--- POST /ingestion/cases -->|  revérifie, écarte les doublons, crée EXT-001…
                             |--- POST /agent/extractions/{id}/fin -->|  compteurs, statut
                             |                    |        |
                             |--- GET  /agent/retours ---->|  incohérences à traiter
                             |--- POST /agent/retours/{id} >|  « traité », avec la réponse
```

L'agent est toujours celui qui appelle : COMPUCLINIC n'ouvre aucun port. Il passe toutes les 10 secondes (réglable).
Sans fin d'extraction 5 minutes après le lancement, ou après la prise en charge par l'agent, l'extraction passe à
« échouée » (`agent_injoignable`) et l'administrateur peut relancer.

## Protections et preuves

`python -m outils.demo_securite` lance un canal temporaire et montre une preuve par ligne.

| Protection | Ce qu'elle empêche | Preuve |
|---|---|---|
| TLS 1.3, certificat des deux côtés | Écoute, faux serveur, faux agent | Client sans certificat refusé, TLS 1.2 refusé, octets interceptés illisibles |
| Signature HMAC-SHA256 : méthode, chemin, heure, numéro, corps | Message modifié | `401 signature_invalide` |
| Numéro unique, gardé 15 minutes | Message rejoué | `401 message_rejoue` |
| Heure à 5 minutes près | Ancien message | `401 message_perime` |
| Anonymisation avant l'envoi, puis contrôle final par l'agent | Fuite d'identité | Identifiants de la fausse base cherchés dans les cas reçus : 0 trouvé |
| Second contrôle au serveur (e-mail, téléphone, champs inconnus) | Erreur de l'agent | `tests/test_canal.py::test_cas_refuses_un_par_un` |
| Empreinte à clé secrète de la consultation | Doublons, sans envoyer l'identifiant | Seconde extraction : 0 cas créé |
| Journal d'audit sans contenu | Échange non tracé | Lignes `extraction` et `retour` de `GET /audit`, refus compris |

HMAC a été préféré à Ed25519 : les deux côtés s'authentifient déjà par certificat, et un secret partagé se vérifie avec
la bibliothèque standard.

## Anonymisation

- Nom, téléphone, e-mail, adresse, numéros et âge exact ne sont jamais placés dans le cas.
- Âge en tranche ; dates en « il y a 5 jours » ; voyages en région ou « Hors du Cameroun » ; profession en catégorie, ou
  masquée si elle est peu courante ; nombre d'enfants en tranche.
- Dans les textes : `[NOM MASQUÉ]`, `[DATE MASQUÉE]`, `[LIEU MASQUÉ]`, `[TÉLÉPHONE MASQUÉ]`, `[E-MAIL MASQUÉ]`,
  `[NUMÉRO MASQUÉ]`, `[LIEN MASQUÉ]`. Tout champ touché devient un « champ suspect » que l'expert relit.
- Une combinaison d'indices (profession, famille, voyages, grossesses) est signalée, même après généralisation.

## Lancer

Depuis `backend/`, avec l'environnement Python installé. Sous Windows, remplacer `python` par `.venv\Scripts\python`.

1. Créer les certificats (30 jours) : `python -m outils.certificats`. Pour un serveur sur une autre machine, ajouter son
   nom : `--nom canal.exemple.org`. Pour les refaire : `--remplacer`.
2. Dans `.env`, ajouter `CANAL_SECRET=` suivi d'une valeur créée par
   `python -c "import secrets; print(secrets.token_hex(32))"`.
3. Copier `.env.agent.example` en `.env.agent`. Y mettre le même secret dans `AGENT_SECRET`, et une **autre** valeur dans
   `AGENT_CLE_EMPREINTE`.
4. Créer la fausse base : `python -m agent.fausse_base fausse_compuclinic.db`.
5. Initialiser la base (`python -m app.amorce`), lancer l'API, puis dans deux autres terminaux :
   `python -m app.lancer_canal` et `python -m agent` (ou `python -m agent --une-fois`).
6. Se connecter en administrateur et lancer une extraction.

Ne pas lancer `uvicorn app.canal:app` directement : le certificat client et TLS 1.3 ne seraient plus exigés.

Réglages facultatifs du canal : `CANAL_HOTE` (127.0.0.1), `CANAL_PORT` (8443), `CANAL_CERTIFICAT`, `CANAL_CLE`,
`CANAL_AUTORITE`.

**Chez COMPUCLINIC**, installer seulement : le dossier `agent/`, `httpx`, `agent.crt`, `agent.key`, `autorite.crt` et
`.env.agent`. `AGENT_CLE_EMPREINTE` n'en sort jamais. `autorite.key` ne se copie nulle part : la garder hors ligne.

## Docker

Le service `canal` de `docker-compose.yml` ne démarre qu'à la demande. Après `python -m outils.certificats` et l'ajout de
`CANAL_SECRET` dans `.env` : `docker compose --profile canal up --build -d`.

Sous Linux, `canal.key` n'est lisible que par son propriétaire, alors que l'image tourne avec l'utilisateur `api` : ajouter
`user: "UID:GID"` du propriétaire du fichier. Ce bloc n'a pas été essayé avec Docker.

## Brancher le vrai COMPUCLINIC

Réécrire `agent/lecture.py` : une classe qui rend des `Consultation` et traite les retours, avec `fictive = False` et un
compte de base de données en lecture seule. Le reste ne change pas. Avant toute donnée réelle : ajouter la reconnaissance
d'entités, essayer sur des textes réels sur place, et faire valider le dispositif au regard de la loi n° 2024/017.

## Limites

- **Noms de tiers.** Sans spaCy ni Presidio, un nom absent du dossier, écrit en minuscules et sans indice autour (« vu avec
  ngono hier »), n'est pas repéré ; un mot inconnu en début de phrase peut être seulement signalé. La relecture par
  l'expert reste obligatoire. `anonymiser` accepte un détecteur supplémentaire (`DetecteurEntites`).
- **Trop masquer.** Un terme médical rare avec une majuscule peut être masqué : compléter `agent/lexique.py`.
- **Maladies rares.** Elles ne sont pas reconnues comme indice d'identité : l'expert doit y veiller.
- **Valeurs provisoires.** Difficulté (2), pathologie (« Fièvre à explorer ») et pertinence des examens sont exigées par le
  format : l'expert doit les fixer.
- **Retours sur les cas de démonstration.** Ils sont transmis sans empreinte, car ils ne viennent pas de COMPUCLINIC.
- **Certificats.** Autorité locale, sans liste de révocation : si une clé fuit, tout refaire avec `--remplacer`.
- **Heure.** Les deux machines doivent être à l'heure, à 5 minutes près.
