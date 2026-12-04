# Examens IA — MVP

Application web mobile-first de surveillance et correction assistée par IA.

## Stack
- Backend : Django 5 + Django REST Framework + SimpleJWT
- Base : PostgreSQL 16
- Frontend : Next.js 14 (App Router) + TypeScript + Tailwind
- IA : correction locale avec Ollama, fondée sur les supports importés et validée par l’enseignant

## Démarrage rapide (Docker)

    cp .env.example .env
    ollama pull qwen2.5:3b
    docker compose up --build

- Frontend : http://localhost:3001
- Backend : http://localhost:8000/api/
- Admin : http://localhost:8000/admin/ (superuser créé via `make superuser`)

Installe Ollama sur la machine hôte, démarre son service, puis télécharge le modèle
avec `ollama pull qwen2.5:3b` avant la correction IA. Le backend Docker l’atteint
via `host.docker.internal:11434`. Le fournisseur est local :
les réponses et extraits de cours ne sont pas envoyés à OpenAI. Si Ollama ou le modèle
est indisponible, la correction renvoie une erreur au lieu d’utiliser une note simulée.

Les enseignants peuvent importer des PDF, DOCX, PPTX, TXT et images JPG/PNG/WEBP/TIFF/BMP.
Le fichier original est conservé dans le volume Docker `media_data` pour que les étudiants
des promotions ciblées puissent le télécharger. Le texte extrait (OCR français/anglais pour
les PDF scannés et les images) sert aussi à retrouver des passages pertinents pendant la
correction IA.

## Parcours de la plateforme

1. L’administrateur crée les **filières** puis leurs **promotions** dans Django Admin
   (`/admin/courses/filiere/` et `/admin/courses/promotion/`).
2. L’étudiant crée son compte et choisit sa promotion. Les anciens comptes peuvent la
   compléter une seule fois depuis leur tableau de bord.
3. L’enseignant crée un cours, lui associe une ou plusieurs promotions, puis importe les
   supports. Les étudiants de ces promotions voient le cours et peuvent télécharger les fichiers.
4. L’enseignant crée et publie un examen dans le cours. Les étudiants concernés demandent
   l’autorisation de le passer; l’enseignant approuve ou refuse chaque demande depuis l’examen.
5. Après approbation, l’étudiant peut commencer. À la remise, l’enseignant peut corriger
   manuellement ou lancer une proposition IA. Chaque note finale doit être validée par lui.
   L’étudiant consulte ensuite sa note globale, les notes par question et les commentaires.

Les QCM reçoivent une proposition automatique lors du lancement de la correction; l’enseignant
peut la modifier. La correction manuelle reste disponible sans lancer l’IA.

## Démarrage local sans Docker

Backend :
    # Depuis la racine du projet, démarrer PostgreSQL :
    docker compose up -d db
    cd backend
    python -m venv .venv
    .venv\Scripts\Activate.ps1  # Windows PowerShell
    python -m pip install -r requirements.txt
    python manage.py migrate
    python manage.py createsuperuser
    python manage.py runserver

Frontend :
    cd frontend
    cp .env.local.example .env.local
    npm install
    npm run dev

## Tests

Backend :
    cd backend && pytest

## Rôles
- **admin** : gère tout
- **teacher** : gère ses cours et examens
- **student** : passe les examens et voit ses résultats

## Surveillance
Chronomètre serveur + journal d'événements visibles par l'étudiant.
Aucune caméra, aucune reconnaissance faciale, aucune surveillance cachée.

## Notes
Les suggestions IA ne sont **jamais** appliquées automatiquement.
L'enseignant valide chaque note finale (`FinalGrade`).
