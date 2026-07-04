# Tracklist — PRD

## Concept
Application compagnon **privée à 2 joueurs** pour un jeu de tir photo en vrai. Chacun prend en photo l'autre avec un viseur, l'adversaire valide ses tirs, et l'appli gère automatiquement les PV / bouclier / munitions / objets.

## Stack
- **Frontend**: Expo Router + React Native (SDK 54), expo-camera, expo-image-manipulator, expo-image-picker, MaterialCommunityIcons, AsyncStorage.
- **Backend**: FastAPI + MongoDB (motor). Polling toutes les 2.5s (pas de WebSocket).
- **Communication**: internet, code de partie partagé (min 3 caractères).

## Écrans
1. **Accueil (index)**: pseudo + avatar, code de partie, bouton JOUER.
2. **Onglet Accueil**: PV, Bouclier, Morts, Éliminations, statut adversaire, bouton **Réinitialiser** (PV+bouclier uniquement).
3. **Caméra**: fullscreen expo-camera, crosshair Valorant (rond rouge + 4 traits), bouton snapchat rond, bouton recharger, chip munitions spéciales, toggle distance <4m/>4m (ou <20m/>20m sniper), zoom (1x/2x/4x/6x) pour armes avec loupe. Preview snapchat avant envoi (annuler = balle perdue). Overlay plein écran pendant le rechargement avec compteur.
4. **Inventaire**: 1 arme + 2 slots objets + couteau (permanent) + 7 types de munitions. Bouton UTILISER pour objets, RECHARGER pour l'arme.
5. **Attaques reçues**: photos une par une avec crosshair superposé, choix Raté/Corps/Tête, dégâts calculés côté serveur.
6. **Localisateur**: message obligatoire de l'adversaire + photo si "précis".
7. **Réglages**: toggles Sons / Vibrations, quitter le salon.

## Backend (routes /api)
- `GET /game-data` — armes, objets, munitions
- `POST /rooms/join` — code + pseudo → player_id
- `GET /rooms/{code}/state?player_id=...` — état complet
- `POST /rooms/{code}/profile` — MAJ pseudo/avatar
- `POST /rooms/{code}/add-inventory` — ajouter arme/objet/munition
- `POST /rooms/{code}/remove-item` — retirer objet/arme
- `POST /rooms/{code}/switch-weapon` — changer d'arme (recharge auto)
- `POST /rooms/{code}/reload` — recharger arme (bloque `reload_s` secondes)
- `POST /rooms/{code}/attack` — envoyer photos (décrémente chargeur, munitions spéciales OK)
- `POST /rooms/{code}/validate-attack` — validation photo par photo → dégâts auto
- `POST /rooms/{code}/use-item` — utiliser objet (potions, kits, gilet, jésus, localisateur, etc.)
- `POST /rooms/{code}/locator-respond` — répondre au localisateur avec message + photo
- `POST /rooms/{code}/reset` — reset PV/bouclier/morts/éliminations (garde inventaire)

## Règles clés
- **Chargeur** : décrémenté par photo. Ammo pool séparé par type (cartouches/normales/lourdes/légères).
- **Rechargement** : bloque tir/objets pendant `reload_s` secondes (overlay plein écran).
- **Distance** : shotguns divisent dégâts par 2 si >4m; sniper x2 si >20m.
- **Viper** : streak progressive [20,30,40,60] + 10 tête, reset au miss.
- **Agent Double vampire** : +10 PV lanceur par tête touchée.
- **Mort** : automatique à 0 PV → hp=200, shield=0, +1 mort cible, +1 kill sender.
- **Balles spéciales** : `stun` (stun 15s), `anti_shield` (+40 si shield, -20 sinon), `thief` (détruit un objet).
- **Vest** : absorbe intégralement les prochains dégâts (une fois).

## Testing
- Backend : 27/27 tests pytest passent (`/app/backend/tests/test_tracklist_backend.py`).
- Frontend : screenshot manuel de l'écran d'accueil validé.

## Restrictions techniques utilisateur
- Uniquement français.
- Uniquement Android (les 2 amis ont Android).
- Pas de comptes, pas de publication publique.
- Pas de push notification (à ajouter plus tard via Emergent + build APK).
