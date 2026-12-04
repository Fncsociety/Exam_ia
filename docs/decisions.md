# Décisions d'architecture

- **Django + DRF** pour le MVP (auth, permissions, admin, migrations prêts).
- **SimpleJWT** pour l'authentification (access + refresh).
- **Mobile-first** : autosave local + réessai côté serveur, idempotence de sauvegarde et de soumission.
- **Pas de PWA au MVP**. Le frontend est responsive et résilient à une coupure réseau brève.
- **Surveillance non intrusive** : chronomètre serveur + `EventLog` visible par l'étudiant.
- **IA isolée** : interface `AIProvider`, jamais de note IA appliquée sans `FinalGrade` humain.
- **Pas d'appel IA hors de `grading.services`** : traçabilité et remplaçabilité.
3. Backend
