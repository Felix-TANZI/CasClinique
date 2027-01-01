# CasClinique : backend

API du système tuteur intelligent d'apprentissage du diagnostic médical (FastAPI, SQLAlchemy, SQLite ou PostgreSQL).
C'est un outil pédagogique. Les cas livrés sont fictifs et ne doivent pas servir à soigner.

Toutes les commandes se lancent depuis le dossier `backend/`.

## 1. Prérequis

- Python 3.12 ou plus récent (`python --version`) ;
- une connexion Internet pour la première installation ;
- pour relier l'interface : Node.js 22.22.2 ou plus récent ;
- facultatif : Docker avec Compose, pour PostgreSQL.

## 2. Installation locale, avec SQLite

SQLite est un simple fichier : il n'y a aucune base de données à installer.

### Windows (PowerShell)

```powershell
py -3.12 -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

### Linux

```bash
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
cp .env.example .env
```

Dans la suite, sous Linux, remplacez `.venv\Scripts\python` par `.venv/bin/python`.

### Remplir le fichier `.env`

| Variable | Rôle |
| --- | --- |
| `DATABASE_URL` | Laissez `sqlite:///./casclinique.db` pour un essai local. |
| `JWT_SECRET` | Signe les jetons de connexion. 32 caractères au minimum, tirés au hasard. |
| `MOT_DE_PASSE_DEMO` | Mot de passe des comptes de démonstration, choisi par vous. 12 caractères au minimum. |
| `DUREE_JETON_MINUTES` | Facultatif. Durée d'une connexion, 30 minutes par défaut. |

Pour tirer un secret au hasard :

```powershell
.venv\Scripts\python -c "import secrets; print(secrets.token_hex(32))"
```

Ne partagez jamais le fichier `.env` et ne l'ajoutez pas à Git.

### Créer la base, puis lancer l'API

```powershell
.venv\Scripts\python -m app.amorce
.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

La première commande crée les tables, les spécialités, les cas et les comptes. On peut la relancer sans risque : elle ne
modifie pas ce qui existe déjà.

Pour vérifier, ouvrez <http://127.0.0.1:8000/sante> : la réponse est `{"etat":"ok"}`. La liste des routes est sur
<http://127.0.0.1:8000/docs>.

## 3. Installation avec Docker et PostgreSQL

1. Copiez `.env.example` vers `.env`, puis remplissez `JWT_SECRET` et `MOT_DE_PASSE_DEMO`.
2. Remplissez aussi `BDD_MOT_DE_PASSE`, avec un secret tiré comme ci-dessus. N'y mettez que des lettres et des chiffres. Évitez aussi le signe `$` dans les autres valeurs : Compose l'interprète.
3. Lancez :

```bash
docker compose up --build -d
docker compose logs -f api
```

L'API répond sur <http://127.0.0.1:8000>, depuis cette machine seulement. `DATABASE_URL` est ignorée dans ce cas :
Compose fournit l'adresse de PostgreSQL.

| Besoin | Commande |
| --- | --- |
| Arrêter, en gardant les données | `docker compose down` |
| Sauvegarder la base | `docker compose exec bdd pg_dump -U casclinique casclinique > sauvegarde.sql` |
| Tout effacer, **données comprises** | `docker compose down -v` |

## 4. Comptes de démonstration

Ils ont tous le mot de passe `MOT_DE_PASSE_DEMO`.

| Identifiant | Rôle |
| --- | --- |
| `apprenant1`, `apprenant2` | Apprenant |
| `expert.infectio` | Expert en infectiologie |
| `expert.cardio` | Expert en cardiologie |
| `admin` | Administrateur |

Changer `MOT_DE_PASSE_DEMO` après la création des comptes ne change pas leur mot de passe. Avant une mise en service
réelle, créez vos propres comptes, puis désactivez ceux-ci depuis l'espace administrateur.

## 5. Lancer les tests

```powershell
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m pytest
```

Les tests utilisent une base temporaire en mémoire. Ils ne touchent pas à `casclinique.db`.

Pour les lancer sur PostgreSQL, créez une base vide dont le nom finit par `_test`, puis donnez son adresse dans la
variable d'environnement `TEST_DATABASE_URL`. **Ses tables sont effacées à chaque test.**

## 6. Relier le frontend

Dans `frontend/`, copiez `.env.example` vers `.env.local`, puis réglez :

```ini
API_MODE=distante
API_URL=http://127.0.0.1:8000
# 32 caractères au minimum, différent de JWT_SECRET
SESSION_SECRET=
# Seulement pour un essai local sans HTTPS
COOKIE_SECURISE=false
```

Sous Windows, une fois `.env`, `.env.agent` (voir `CANAL.md`), `.env.local` et `npm ci` en place, un double-clic sur
`demarrer.cmd`, à la racine du projet, lance l'API, le canal, l'agent et l'interface.

Sinon, lancez l'API, puis, dans `frontend/` :

```bash
npm ci
npm run dev
```

L'interface est sur <http://localhost:3210>. Le navigateur ne parle jamais directement à l'API : le serveur du frontend
fait le relais. Relancez-le après toute modification de `.env.local`.

## 7. Canal COMPUCLINIC

Les extractions passent par un agent, qui tourne côté COMPUCLINIC et envoie des cas déjà anonymisés par un canal chiffré.
Pour l'instant, il lit une **fausse base** fournie avec le projet. L'installation complète est dans [CANAL.md](CANAL.md).

Sans agent, tout le reste fonctionne ; une extraction lancée finit seulement « échouée » après 5 minutes.

Pour montrer que la communication est sûre, sans rien configurer :

```powershell
.venv\Scripts\python -m outils.demo_securite
```

## 8. Sécurité à connaître

- Après 5 échecs de connexion en 15 minutes, un identifiant est bloqué jusqu'à ce que les échecs aient plus de
  15 minutes (code `trop_d_essais`). Quelqu'un peut donc bloquer volontairement la connexion d'un autre ; les sessions
  déjà ouvertes continuent.
- Ce compteur est gardé en mémoire. **Lancez un seul processus** : n'utilisez pas l'option `--workers` d'uvicorn, sinon
  chaque processus aurait son propre compteur. Redémarrer l'API le remet à zéro.
- Sur un réseau, placez le frontend derrière HTTPS, laissez `COOKIE_SECURISE=true` et n'exposez pas le port 8000.

## 9. Dépannage

| Problème | Solution |
| --- | --- |
| `jwt_secret Field required` ou `at least 32 characters` | Remplissez `JWT_SECRET` dans `.env` et lancez la commande depuis `backend/`. |
| `MOT_DE_PASSE_DEMO doit compter 12 caractères` | Choisissez un mot de passe plus long dans `.env`. |
| `no such table` | Lancez `python -m app.amorce`. |
| `No module named 'fastapi'` | Utilisez le Python de `.venv` et refaites l'installation des paquets. |
| Le port 8000 est occupé | Ajoutez `--port 8001` et changez `API_URL` dans le frontend. |
| « Le service ne répond pas » dans l'interface | L'API est arrêtée, ou `API_URL` est fausse. |
| « Identifiant ou mot de passe incorrect » | Le mot de passe est celui du **premier** lancement de l'amorce. Pour repartir de zéro en local, arrêtez l'API, supprimez `casclinique.db` (toutes les données sont perdues) et relancez l'amorce. |
| « Trop d'essais de connexion » | Attendez 15 minutes. |
| Docker : `à définir dans .env` | Il manque la variable nommée dans le message. |
| Docker : `password authentication failed` | `BDD_MOT_DE_PASSE` a changé après la création de la base. Remettez l'ancienne valeur. |
| L'installation des paquets s'interrompt | Relancez-la avec `--timeout 120 --retries 10`. |
