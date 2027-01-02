# CasClinique

Application web d'entraînement au diagnostic médical. L'apprenant interroge un patient simulé, demande des examens, pose un diagnostic et reçoit un bilan. L'expert valide les cas de sa spécialité. L'administrateur gère les comptes, les spécialités et le journal.

Les cas fournis sont fictifs et servent uniquement à la formation.

Ce dépôt contient :

- `frontend/` : les écrans (Next.js, React, TypeScript) et une API simulée pour travailler sans backend ;
- `backend/` : la vraie API (FastAPI), le système tuteur intelligent et le canal d'extraction. Voir [backend/README.md](backend/README.md) et [backend/CANAL.md](backend/CANAL.md).

COMPUCLINIC est remplacé pour l'instant par une base fictive.

## Installation

Prérequis : Node.js 22.22.2 ou plus récent (22.24.0 conseillé) et npm.

```bash
cd frontend
npm ci
cp .env.example .env.local
```

Complétez ensuite `frontend/.env.local` :

| Variable | Rôle |
|---|---|
| `API_MODE` | `simulation` (API factice en mémoire) ou `distante` (FastAPI) |
| `API_URL` | Adresse de FastAPI, si `API_MODE=distante` |
| `SESSION_SECRET` | Clé de chiffrement du cookie, 32 caractères au minimum |
| `SIMULATION_MOT_DE_PASSE` | Mot de passe commun des comptes de démonstration, à choisir |
| `COOKIE_SECURISE` | `true`, sauf cas décrit dans le dépannage |

Pour créer un secret :

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Évitez le caractère `$` dans les valeurs. Ce fichier est ignoré par git : ne le publiez jamais.

## Lancement

```bash
npm run dev
```

Ouvrez http://localhost:3210.

| Identifiant | Rôle |
|---|---|
| `apprenant1`, `apprenant2` | Apprenant |
| `expert.infectio`, `expert.cardio` | Expert |
| `admin` | Administrateur |

Le mot de passe est celui que vous avez choisi dans `SIMULATION_MOT_DE_PASSE`. La simulation garde tout en mémoire : un redémarrage remet les données de départ et ferme les sessions.

## Tests

Depuis `frontend/` :

```bash
npm run lint
npm run types
npm test
npm run test:e2e
```

`test:e2e` lance les parcours et les contrôles d'accessibilité avec Google Chrome. L'application doit déjà tourner sur le port 3210. GitHub Actions les relance sur la version compilée et analyse le code, les secrets, les dépendances et l'image Docker.

## Déploiement avec Docker

Depuis la racine du dépôt :

```bash
docker compose --env-file frontend/.env.local up --build -d
docker compose --env-file frontend/.env.local ps
docker compose --env-file frontend/.env.local down
```

L'application répond sur http://localhost:3210, depuis cette machine seulement. Arrêtez d'abord `npm run dev`, ou choisissez un autre port avec `PORT_HOTE=3211` dans l'environnement. En ligne, placez devant elle un serveur HTTPS (Caddy, Nginx ou celui de l'hébergeur) qui conserve l'en-tête `Host`.

Avec la simulation, lancez une seule instance : chaque instance aurait ses propres données.

## Utiliser la vraie API

1. Installez et configurez le backend avec [backend/README.md](backend/README.md).
2. Dans `frontend/.env.local`, mettez `API_MODE=distante` et l'adresse de FastAPI dans `API_URL`. Depuis Docker, `localhost` désigne le conteneur : utilisez `http://host.docker.internal:8000` avec Docker Desktop, ou le nom du service.
3. Redémarrez l'interface.

Sous Windows, une fois l'installation faite, `demarrer.cmd` lance l'API, le canal, l'agent et l'interface, puis ouvre le navigateur.

Le mot de passe des comptes de démonstration est alors `MOT_DE_PASSE_DEMO`, dans `backend/.env`. Pour lancer `npm run test:e2e` sur la vraie API, donnez la même valeur à `SIMULATION_MOT_DE_PASSE` et utilisez une base d'essai : les parcours modifient les données.

Les échanges suivent les schémas de `frontend/src/contrats/index.ts`. FastAPI vérifie elle-même les droits à chaque requête.

Le navigateur ne contacte jamais FastAPI : il appelle `/api`, et le serveur Next.js ajoute le jeton.

## Dépannage

| Problème | Solution |
|---|---|
| `npm ci` signale une version de Node | Installez Node 22.24.0 |
| « Le service ne répond pas » à la connexion | Vérifiez `API_MODE`, puis `API_URL` en mode `distante` |
| Erreur citant `SIMULATION_MOT_DE_PASSE` ou `SESSION_SECRET` | Complétez `.env.local`, puis redémarrez |
| La connexion réussit, puis revient au formulaire | Le navigateur refuse le cookie sécurisé en HTTP. Utilisez Chrome sur `localhost`, ou HTTPS. En dernier recours, pour un essai local, mettez `COOKIE_SECURISE=false` |
| Déconnexion après un redémarrage | Normal avec la simulation |
| Port 3210 occupé | `npx next dev -p 3211` ou `PORT_HOTE=3211` avec Docker |
