# Bascule — suivi du poids et programme sportif

Appli web gratuite (téléphone et ordinateur) avec connexion par e-mail et mot de passe :
suivi du poids, programme sportif, repas et calories, rappels par notification et import
des données de la montre (app Santé).

- **Hébergement des pages** : GitHub Pages (gratuit)
- **Comptes + données + rappels** : Supabase (offre gratuite)
- **Modification du code** : directement sur github.com, ou Working Copy sur iPhone/iPad

| Fichier | Rôle |
|---|---|
| `supabase/installation.sql` | Crée ou met à jour toute la base (un seul script) |
| `supabase/fonction-rappels.ts` | Fonction « rappels » : notifications + import Santé |
| `js/config.js` | Clés Supabase, inscription, réglages du programme |

---

## 0. Tester tout de suite (mode démo)

Si `js/config.js` ne contient pas les clés Supabase (`SUPABASE_URL` et `SUPABASE_ANON_KEY` vides),
l'appli tourne en **mode démo** : les comptes et les données restent dans le navigateur de
l'appareil. C'est pratique pour essayer, mais rien n'est partagé ni sauvegardé en ligne, et les
notifications ne marchent pas.

---

## 1. Mettre le code sur GitHub

1. Crée un compte gratuit sur https://github.com
2. Crée un dépôt : **New repository** → nom `bascule` → **Public** → *Create*.
   (GitHub Pages gratuit exige un dépôt public. Seul le code est visible ; tes données, elles,
   sont dans Supabase et protégées par mot de passe.)
3. Envoie les fichiers dans le dépôt : sur github.com, *Add file* → *Upload files*, puis glisse
   tous les fichiers et dossiers. (Working Copy sur iPhone/iPad marche aussi : *Commit* puis *Push*.)

## 2. Mettre l'appli en ligne (GitHub Pages)

Dans le dépôt : **Settings → Pages → Branch : `main` / `(root)` → Save**.
Après une minute, l'appli est disponible à l'adresse `https://TON-PSEUDO.github.io/bascule/`.

Sur iPhone : ouvre l'adresse dans Safari → *Partager* → **Sur l'écran d'accueil**. L'appli
s'ouvre alors comme une vraie appli (c'est aussi obligatoire pour recevoir les notifications).

## 3. Créer la base de données (Supabase)

1. Crée un compte sur https://supabase.com → **New project** (région Europe, par exemple
   Paris ou Francfort).
2. Ouvre `supabase/installation.sql` et modifie les 2 lignes marquées ★ :
   - **★1** : ton code d'invitation, en MAJUSCULES (voir l'étape 5). Mets `''` pour une
     inscription libre. Change-le seulement dans la copie que tu colles dans Supabase :
     le dépôt est public, n'y enregistre jamais ton vrai code.
   - **★2** : l'adresse de ton projet, sous la forme
     `https://TON-PROJET.supabase.co/functions/v1/rappels`.
3. Menu **SQL Editor** → *New query* → colle **tout** `supabase/installation.sql` → **Run**.
   Le script crée toutes les tables, les règles de sécurité et le planificateur des rappels.
   Tu peux le relancer sans risque : il ne recrée que ce qui manque et ne supprime aucune donnée.
4. Menu **Project Settings → API** : copie **Project URL** et la clé **anon / publishable**.
5. Colle ces deux valeurs dans `js/config.js` :
   ```js
   SUPABASE_URL: "https://xxxx.supabase.co",
   SUPABASE_ANON_KEY: "sb_publishable_...",
   ```
   Cette clé peut être publique sans risque : les règles de sécurité empêchent chaque
   utilisateur de voir les données des autres.
   **Ne colle jamais la clé `service_role` / `secret`.**
6. **Authentication → URL Configuration** : dans *Site URL*, mets l'adresse GitHub Pages
   (nécessaire pour l'e-mail « mot de passe oublié »).
7. Envoie `js/config.js` modifié sur GitHub.

### Mettre à jour une base existante

Quand une nouvelle version de l'appli demande une « mise à jour SQL », relance simplement
`supabase/installation.sql` (SQL Editor → *Run*). Ton code d'invitation déjà enregistré n'est
pas écrasé.

## 4. Installer la fonction « rappels » (notifications + montre)

Cette fonction envoie les rappels (sport, pesée, repas) et reçoit les données de la montre.
Sans elle, l'appli marche mais sans notifications ni synchronisation Santé.

1. Dans Supabase : **Edge Functions → Deploy a new function → Via Editor**.
2. Nom de la fonction : **`rappels`** (exactement).
3. Efface le code d'exemple, colle **tout** `supabase/fonction-rappels.ts`, puis **Deploy**.
4. Dans les réglages de la fonction, **désactive « Verify JWT »** (« Enforce JWT verification »).
   Le planificateur et le raccourci iPhone n'envoient pas de jeton de connexion : avec ce
   réglage actif, ils seraient refusés. La fonction vérifie elle-même ses appels
   (secret du planificateur, clé personnelle Santé, connexion pour la notification de test).
5. Rien d'autre à copier : la fonction crée ses clés de notification au premier appel et
   les garde dans la table privée `reglages_prives`.

Test : dans l'appli, **Profil → Rappels & notifications** → active les notifications sur
l'appareil, puis envoie une notification de test.

Le planificateur (créé par `installation.sql`) appelle la fonction toutes les 5 minutes.
Un rappel est envoyé dans les heures qui suivent l'heure choisie, et jamais si la séance est
déjà faite, la pesée ou le repas déjà noté.

## 5. Comptes : inscription ouverte avec code d'invitation

Dans `js/config.js`, `inscriptionOuverte: true` : l'écran de connexion propose
**Créer un compte**. Pour s'inscrire, il faut le **code d'invitation** que tu as mis à
la ligne ★1 (à donner à tes proches). Un code faux affiche « Code d'invitation incorrect ».
Chacun complète ensuite son profil (poids, objectif, matériel…) à la première connexion.

- **Changer le code** : SQL Editor →
  ```sql
  update public.reglages_prives set valeur = 'NOUVEAUCODE' where cle = 'code_invitation';
  ```
  (en MAJUSCULES : l'appli met en majuscules ce que tape la personne).
- **Inscription libre, sans code** : mets `valeur = ''` avec la même commande, et ajoute
  `demanderCodeInvitation: false,` dans `js/config.js` pour masquer le champ.
- **Inscription fermée** : mets `inscriptionOuverte: false` dans `js/config.js`, puis crée
  les comptes toi-même dans **Authentication → Users → Add user → Create new user**
  (coche *Auto Confirm User*).

## 6. Montre et app Santé (raccourci iPhone)

Bascule récupère chaque jour les **pas**, les **minutes d'exercice** et les **calories
actives** de l'app Santé, grâce à un raccourci iPhone nommé **« Bascule Santé »**. Il faut
que la fonction « rappels » soit installée (étape 4).

1. Dans l'appli : **Profil → Montre & app Santé → Créer ma clé personnelle**. La page
   affiche ta clé et l'**adresse d'envoi** (`https://TON-PROJET.supabase.co/functions/v1/rappels`),
   avec un bouton *Copier* pour chacune.
2. Suis le guide pas à pas affiché sur cette même page pour créer le raccourci dans l'app
   **Raccourcis**. Il envoie, en **POST** et en **JSON** :
   ```json
   {"action":"sante","cle":"TA_CLÉ","date":"2026-12-08",
    "pas":8100,"minutes":35,"kcal":420}
   ```
   Les pas sont lus avec **Regrouper par › Jour** et sans filtre Source : l'app Santé
   fusionne alors la montre et l'iPhone sans compter deux fois (la source en tête de liste
   dans Santé › Pas › Sources gagne). Une simple somme des échantillons, elle, additionne
   les deux et double les pas. Les anciens champs `pas_montre` / `pas_iphone` restent
   acceptés (Bascule garde le plus grand).
3. Lance le raccourci une fois et autorise l'accès à Santé. La notification de confirmation
   affiche « Bascule : … pas, … min d'exercice, … kcal actives enregistrés ».
4. Pour l'automatiser : Raccourcis → **Automatisation** → **+** → **Heure de la journée**
   (par exemple 13 h, 19 h et 22 h) → **Exécuter immédiatement** → *Bascule Santé*.
   Chaque envoi remplace celui du même jour. L'iPhone doit être déverrouillé pour lire Santé.

Le bouton **Synchroniser** de l'appli lance ce raccourci directement. Android, Garmin,
Samsung et les autres montres : voir le guide « Autres téléphones et montres » sur la même page.

Si la clé est perdue ou partagée par erreur, **Créer une nouvelle clé** désactive
l'ancienne (il faut alors la recoller dans le raccourci).

## 7. Garmin Connect (synchro directe, voie non officielle)

Garmin ne donne pas d'accès officiel aux particuliers : la fonction **« garmin »**
(`supabase/fonction-garmin.ts`) se connecte comme l'appli Garmin Connect du téléphone.

- Installation : crée la fonction **garmin** dans Supabase (Edge Functions, *Verify JWT*
  désactivé) avec le contenu de `supabase/fonction-garmin.ts`, puis relance
  `installation.sql` (table protégée `garmin_comptes` + planificateur de 23 h 59).
- Dans l'appli : **Profil → Garmin Connect**, e-mail et mot de passe Garmin, puis le code
  reçu par e-mail si Garmin en demande un. Le mot de passe n'est **jamais enregistré** :
  seuls des jetons d'accès le sont, dans `garmin_comptes`, que l'appli ne peut pas lire.
- Importé : activités (type, durée, distance, calories, fréquence cardiaque) et totaux du
  jour (pas, calories actives, minutes intensives). Bouton **Synchroniser maintenant**
  (7 derniers jours) et synchro automatique chaque soir à **23 h 59** heure de Paris.
- **Garmin l'emporte** : un jour synchronisé par Garmin n'est plus modifié par le raccourci
  Santé, qui reste en secours. Les calories d'une activité Garmin sont celles de la montre,
  moins le métabolisme de repos pendant l'activité. Une muscu enregistrée sur la montre le
  jour où la séance du programme est validée n'est pas comptée en plus.

---

## Modifier l'appli facilement

| Je veux… | Fichier |
|---|---|
| Changer le nom, les minutes de cardio, le seuil d'IMC « sans sauts », l'inscription | `js/config.js` |
| Changer le calcul des calories ou la liste des activités libres | `js/calories.js` |
| Modifier l'écran des repas | `js/repas.js` |
| Améliorer la lecture des tickets de caisse (mots reconnus pour chaque ingrédient) | `js/tickets.js` (tableau `ALIAS`, en haut) |
| Ajouter, retirer ou modifier un exercice ou un matériel | `js/exercices.js` |
| Changer les séries, répétitions et temps de repos par niveau | `js/programme.js` (tableau `RENFO`, en haut) |
| Changer la vitesse de progression (répétitions, kilos, semaine allégée) | `js/progression.js` (tableaux `R` et `CHARGES`, en haut) |
| Changer les couleurs | `css/style.css` (variables en haut) |
| Modifier les écrans | `js/app.js` |

Après chaque modification : envoie les fichiers sur GitHub. GitHub Pages se met à jour en
1 à 2 minutes. Plus besoin de numéros `?v=…` : avec du réseau, l'appli va chercher toute
seule la dernière version (service worker `sw.js`) et garde une copie pour l'utiliser hors
ligne. Ferme et rouvre l'appli pour voir la nouvelle version. Si tu ajoutes un nouveau
fichier JS, ajoute-le aussi à la liste `FICHIERS` en haut de `sw.js`.

Si tu modifies `supabase/fonction-rappels.ts`, recolle-le dans Supabase
(**Edge Functions → rappels → Code → Deploy**) : GitHub ne met pas la fonction à jour.

## Fonctionnement du programme sportif

- **Endurance** : on commence doucement (60 min par semaine pour un profil sédentaire), puis
  on ajoute 10 min chaque semaine jusqu'à 250 min. L'OMS recommande 150 à 300 min d'activité
  modérée par semaine, et l'ACSM conseille de monter progressivement jusqu'à environ 250 min
  pour une perte de poids nette.
- **Renforcement** : au moins 2 séances par semaine, en circuit, avec des séries et des
  répétitions adaptées au niveau (de 0 à 4).
- **Articulations** : avec un IMC ≥ 35, ou une gêne aux genoux ou au dos, l'appli ne propose
  que des exercices à faible impact (pas de sauts ni de course). C'est conforme à la HAS, qui
  conseille de privilégier les activités en décharge ou à faible impact, comme le vélo ou la
  natation.
- **Adaptation automatique** :
  - 3 séances d'affilée jugées « trop facile » ou « facile » → niveau +1.
  - 2 séances « trop dur » d'affilée, ou une douleur signalée → niveau −1.
- **Lieu** : on choisit *Maison* ou *Salle* chaque jour. Seuls les exercices compatibles avec
  le matériel coché dans le profil sont proposés.
- **Séances** : la même date donne toujours la même séance, et les exercices changent d'un
  jour à l'autre.

⚠️ Cette appli ne remplace pas un avis médical. Avec un IMC ≥ 35, la HAS conseille de
consulter avant de pratiquer une activité intense.

Sources : HAS, « Surpoids et obésité de l'adulte — prescription d'activité physique » (2022) ;
OMS, lignes directrices sur l'activité physique (2020) ; ACSM Position Stand (2009).
