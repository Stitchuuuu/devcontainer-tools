# ChocoFlix — thème « Ranch Chocobo » et passage à Jellyfin 12.4

Serveur : `flix.du.ranchchoco.boo` (Mac mini Furie Éclair, conteneur
`chocoboflix-jellyfin-1` dans la VM Colima), aujourd'hui en **10.11.11** (lu le
2026-12-19 sur `/System/Info/Public`). Dernière stable : **12.4**
(2026-10-26). Jellyfin a abandonné le « 10. » : après 10.11 vient 12.0.

## Fichiers

| Fichier | Rôle |
|---|---|
| [chocoboflix-icon.svg](docs/chocoboflix/chocoboflix-icon.svg) | icône 512×512 retenue : poussin chocobo accroché à une télé du ranch qui affiche un play |
| [chocoboflix-mark.svg](docs/chocoboflix/chocoboflix-mark.svg) | le même dessin sans fond, pour le logo de l'en-tête et de la page de connexion |
| [propals/](docs/chocoboflix/propals/) | les 4 propositions d'icône 512×512 (planche : [planche.svg](docs/chocoboflix/propals/planche.svg)) |
| [chocoboflix-theme.css](docs/chocoboflix/chocoboflix-theme.css) | Custom CSS pour 12.x, posé sur le thème Dark |
| [login-disclaimer.html](docs/chocoboflix/login-disclaimer.html) | slogan affiché sous la page de connexion |
| [chocoboflix-logo-full.png](docs/chocoboflix/chocoboflix-logo-full.png) | logo complet (le C sur la télé + « hocoFlix »), pour la page de connexion |
| [apercus/](docs/chocoboflix/apercus/) | captures d'un Jellyfin 12.4 de test (faux films et séries) : `defaut-*` thème d'origine, `theme-modern-*` et `theme-legacy-*` avec ce thème |
| [propals/logo-c/](docs/chocoboflix/propals/logo-c/) | variantes du logo « C + hocoFlix » ([planche-logo-c.png](docs/chocoboflix/propals/logo-c/planche-logo-c.png)) |
| [propals/mini/](docs/chocoboflix/propals/mini/) | mini-chocobos pour la barre de progression et l'avatar ([planche-mini.png](docs/chocoboflix/propals/mini/planche-mini.png)) |
| [propals/avatar/](docs/chocoboflix/propals/avatar/) | avatars par défaut : l'œuf (`av3-oeuf.svg`) est dans le thème ; profil, de face, lunettes 3D et empreinte gardés en réserve ([planche-avatar.png](docs/chocoboflix/propals/avatar/planche-avatar.png)) |
| [propals/icones-mix/](docs/chocoboflix/propals/icones-mix/) | icônes du thème : ranch, cœur-oiseau, bobine-empreinte, télé à huppe, ▶ à œil ; autres familles dans [propals/icones-v2/](docs/chocoboflix/propals/icones-v2/) |
| [propals/mascotte/](docs/chocoboflix/propals/mascotte/) | 9 idées de mascotte dans l'interface, pas encore intégrées ([planche-mascotte.png](docs/chocoboflix/propals/mascotte/planche-mascotte.png)) |

## Ce qui a changé de 10.11.11 à 12.4

**12.0 (2026-09-08)** — la grosse version, axée performance :

- Thèmes : tous dérivent d'un thème de base en **variables CSS**
  (`--jf-palette-*`). Un Custom CSS de quelques variables recolore toute
  l'interface ; en 10.11, il fallait cibler des dizaines de classes.
- Interface : la mise en page **Modern** devient celle par défaut (l'ancienne
  s'appelle Legacy). Barre de bibliothèque fusionnée dans l'en-tête, liens
  personnalisés dans le menu, onglets Collections et Playlists partout,
  invite « Toujours là ? », filtres par langue audio/sous-titres, `,` et `.`
  pour avancer image par image.
- Serveur : requêtes beaucoup plus rapides (Reprendre, À suivre, Derniers
  ajouts), plusieurs versions par épisode, recommandations, ListenBrainz
  intégré, FFmpeg 8.1.
- Sous-titres : réglages globaux supprimés, ils passent **par bibliothèque** ;
  styles ASS conservés.
- Ruptures : routes `/emby/*` et `/mediabrowser/*` supprimées,
  authentification « legacy » désactivée, EasyPassword (code PIN) supprimé,
  tri par nom recalculé (l'ordre peut bouger), images plus agrandies
  au-delà de leur taille réelle.
- Sécurité : durcissement des chemins (images, plugins, HLS), XSS sur les
  rôles d'acteurs, assistant de démarrage verrouillé.

**12.1 → 12.4** : correctifs uniquement (≈ 100) — scans, versions
alternatives, SyncPlay, mémoire de `/UserViews`, migrations plus sûres,
.NET 10.0.14.

## La migration est-elle simple ?

Oui. 10.11.11 → 12.4 est un saut direct supporté, sans étape
intermédiaire. Côté Docker : changer le tag d'image et relancer. Ce qui
demande de l'attention :

1. **Irréversible** : la base est migrée au premier démarrage. Backup des
   volumes `chocoboflix_jellyfin-config` et `chocoboflix_jellyfin-cache`
   avant. Depuis le passage de Jellyfin dans la VM Colima (geulfor),
   c'est `wtf backup now` puis `wtf backup verify`, depuis le MacBook.
2. **Premier démarrage long** (nettoyage complet de la base) : ne pas
   l'interrompre ; l'URL du serveur affiche la progression.
3. **Plugins externes à retirer avant**, réinstaller après depuis le dépôt
   stable :
   - TheTVDB → version 24.0.0.0 (cible 12.0) dans le catalogue officiel ;
   - InfuseSync → 1.5.3 « Added support for Jellyfin 12 ».
   AudioDB, MusicBrainz, OMDb, TMDb et Studio Images sont intégrés au serveur
   (leur version = celle du serveur) : rien à faire.
4. **Scan complet de toutes les bibliothèques après** : obligatoire, il
   reconstruit les versions alternatives. Il sera plus long que d'habitude,
   et quelques films peuvent réapparaître comme « nouveaux ».
5. **Clients anciens** : ceux qui passent encore par `/emby` ou l'auth legacy
   cessent de marcher (la 12.0 désactive l'auth legacy, activée ici). Clients
   vus du 2026-09-20 au 2026-12-19 : Infuse 8.5.6 à 8.5.12 (compatible
   Jellyfin 12 depuis 8.5.2), Finamp 1.0.2 (compatible depuis 0.9.25),
   Jellyfin Web (mis à jour avec le serveur), et l'appli Jellyfin officielle
   sur iOS (« Jellyfin Web 2.4.6 », un seul appareil) : elle affiche
   l'interface web du serveur, donc passe en 12.4 avec lui ; la mettre à jour
   depuis l'App Store par précaution. Si un client ne se connecte plus :
   le mettre à jour, ou réactiver l'auth legacy dans `system.xml`
   (`EnableLegacyAuthorization`) en attendant.
6. Sous-titres : vérifier les réglages par bibliothèque après la migration.

## Ce que le thème change

Sur le thème Dark de Jellyfin 12.4, en mise en page Modern comme Legacy.

| Où | Avant (Jellyfin) | Avec ChocoFlix |
|---|---|---|
| Couleurs | bleu Jellyfin `#00a4dc` sur gris | jaune chocobo `#ffcc33`, vert Gysahl pour le focus, fonds bois sombre |
| Logo de l'en-tête | icône Jellyfin + nom du serveur | « [C]hocoFlix » : le C sur la télé, chocobo perché, aligné avec la navigation |
| Page de connexion | rien au-dessus du formulaire | logo complet (C sur la télé + « hocoFlix ») et le slogan en bas |
| Avatar sans photo | silhouette grise | chocobo dans son œuf |
| Barre de progression | barre bleue | barre jaune, tête de chocobo `>` centrée au bout |
| Accueil (menu Legacy) | maison | grange du ranch |
| Favoris | cœur | cœur-oiseau (devient rouge une fois favori, comme avant) |
| Films | clap | bobine dont les trous font une empreinte de chocobo |
| Séries | télé | télé avec la huppe en antenne |
| SyncPlay | deux personnages | deux chocobos sur le canapé, flèches de synchro à côté, icône élargie |
| Gros boutons Lecture | `▶` | `▶` avec un œil et la huppe (fiche, survol des affiches, Tout lire) |
| Cartes sans image | icône générique | chocobo pâle |
| Fond des pages | vide | filigrane très pâle du chocobo à la télé « play », en bas à droite |
| Chargement | rond bleu qui tourne | poussin qui sautille |
| Liste vide, recherche sans résultat | texte seul | chocobo qui dort au-dessus du message |
| Épisodes non vus | pastille ronde | chiffre dans un œuf jaune |
| Rangée « À suivre » | titre seul | empreintes de pattes après le titre |
| Rangées « Derniers ajouts » | rien | œuf qui éclot en haut à gauche de chaque affiche |
| Cartes | coins carrés | coins arrondis, teintes ranch pour les cartes sans image |

Inchangé exprès : Cast, Recherche, filtres, tri, `⋮`, coche « Vu », étoile de note, contrôles du lecteur vidéo.

Hors thème (fichiers montés dans le conteneur, à faire avec la migration) : icône d'onglet, icône d'écran d'accueil, nom « ChocoFlix » de l'appli installée.

## Poser le thème (après passage en 12.4)

1. Dashboard → Général → Branding → **Custom CSS** : coller
   [chocoboflix-theme.css](docs/chocoboflix/chocoboflix-theme.css).
2. Même page → **Login disclaimer** : coller
   [login-disclaimer.html](docs/chocoboflix/login-disclaimer.html).
3. Chaque utilisateur : Paramètres → Affichage → Thème = **Dark** (le CSS ne
   s'applique qu'à lui, les autres thèmes restent intacts).
4. Pour enlever le thème : vider le Custom CSS.

Le CSS vise jellyfin-web 12.4. Sur 10.11, les variables n'existent pas
et le résultat serait partiel.

## Palette

| Rôle | Couleur |
|---|---|
| Jaune chocobo (primaire) | `#ffcc33` / foncé `#e0a21e` / clair `#ffda6e` |
| Vert Gysahl (focus, accents) | `#9ccc4f` |
| Bec | `#f08a24` |
| Fond (bois sombre) | `#15110b`, surfaces `#231c12`, en-tête `#1c160e` |
| Prairie du ranch | `#4f7a2b`, `#3a5c1f` |
| Texte | `#fff8e7` |
