# ChocoFlix — thème « Ranch Chocobo » et passage à Jellyfin 12.4

Serveur : `flix.du.ranchchoco.boo` (Mac mini Furie Éclair, conteneur
`chocoboflix-jellyfin-1` dans la VM Colima), aujourd'hui en **12.4.0** (passé de 10.11.11
le 2026-12-20, lu sur `/System/Info/Public`). 12.4 est la dernière stable
(2026-10-26). Jellyfin a abandonné le « 10. » : après 10.11 vient 12.0.

## Fichiers

| Fichier | Rôle |
|---|---|
| [chocoboflix-icon.svg](docs/chocoboflix/chocoboflix-icon.svg) | icône 512×512 retenue : poussin chocobo accroché à une télé du ranch qui affiche un play |
| [chocoboflix-mark.svg](docs/chocoboflix/chocoboflix-mark.svg) | le même dessin sans fond, pour le logo de l'en-tête et de la page de connexion |
| [propals/](docs/chocoboflix/propals/) | les 4 propositions d'icône 512×512 (planche : [planche.svg](docs/chocoboflix/propals/planche.svg)) |
| [chocoboflix-theme.css](docs/chocoboflix/chocoboflix-theme.css) | Custom CSS pour 12.x, posé sur les thèmes Dark et Light |
| [login-disclaimer.html](docs/chocoboflix/login-disclaimer.html) | slogan affiché sous la page de connexion |
| [chocoboflix-logo-full.png](docs/chocoboflix/chocoboflix-logo-full.png) | logo complet (le C sur la télé + « hocoFlix »), pour la page de connexion |
| [icons/](docs/chocoboflix/icons/) | icônes du navigateur générées depuis l'icône SVG : `favicon.ico`, `touchicon*.png`, `manifest.json` « ChocoFlix » |
| [apercus/](docs/chocoboflix/apercus/) | captures d'un Jellyfin 12.4 de test (faux films et séries) : `defaut-*` thème d'origine, `theme-<mise en page>-*` (modern, legacy, mobile, mobile-legacy, tv) avec ce thème |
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

Sur les thèmes Dark et Light de Jellyfin 12.4, en mise en page Modern comme Legacy. Dark : bois sombre ; Light : fond crème, jaune miel (mêmes dessins). Le tableau de bord (admin) montre aussi le chocobo à la place de l'icône Jellyfin.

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

Prérequis : le serveur tourne en 12.4 (`/System/Info/Public` → `Version` commence par `12.4`) et on est connecté en administrateur.

**À la main (Dashboard)**

1. Dashboard (menu ☰ → Dashboard) → **Général** → section **Branding**.
2. **Custom CSS code** : vider le champ, puis coller tout le contenu de
   [chocoboflix-theme.css](docs/chocoboflix/chocoboflix-theme.css) (~50 Ko).
3. **Login disclaimer** : coller le contenu de
   [login-disclaimer.html](docs/chocoboflix/login-disclaimer.html).
4. **Save** (en bas de la page). Pas de redémarrage ; recharger l'onglet (Cmd+Maj+R).
5. Chaque utilisateur : avatar → **Paramètres** → **Affichage** → **Thème** = **Dark** (valeur par défaut)
   ou **Light**. Le CSS ne s'applique qu'à ces deux thèmes : les autres restent ceux de Jellyfin.

**Par l'API (même effet)**, avec une clé créée dans Dashboard → **Clés API** :

```
python3 -c "import json;print(json.dumps({'LoginDisclaimer':open('login-disclaimer.html').read().strip(),'CustomCss':open('chocoboflix-theme.css').read(),'SplashscreenEnabled':False}))" > branding.json
curl -X POST http://<serveur>:8096/System/Configuration/branding -H "Authorization: MediaBrowser Token=\"<clé>\"" -H "Content-Type: application/json" --data-binary @branding.json
```

Réponse attendue : `204`. Relire : `curl http://<serveur>:8096/Branding/Configuration`.
`SplashscreenEnabled` reste à `false` (valeur actuelle de la page de test) : à relire avant d'écraser si le serveur réel l'a changé.

**Le même thème dans le tableau de bord (fichiers montés)**

Jellyfin 12 n'injecte pas le Custom CSS du Branding dans le tableau de bord (admin) : seule la feuille du thème
(`themes/dark/theme.css`, `themes/light/theme.css`) y est chargée. Le dépôt `server-furie-eclair` monte donc,
par-dessus ces deux fichiers, leur version d'origine suivie du CSS ChocoFlix. Le Custom CSS du Branding devient
alors un doublon inutile.
Il monte aussi les deux images de l'écran de démarrage (le logo affiché avant que l'interface se charge,
`banner-light.<hash>.png` et `icon-transparent.<hash>.png`), qu'aucun CSS n'atteint.

1. Sur le Mac mini : dans `~/Developer/server-furie-eclair`, `git pull` (après le push depuis le poste de travail).
2. Vérifier que `jellyfin/web/themes/dark/theme.css` et `light/theme.css` sont là, puis `wtf svc up jellyfin`
   (recrée le conteneur : courte coupure).
3. Vérifier : `curl -s https://flix.du.ranchchoco.boo/web/themes/dark/theme.css | grep -c "Ranch Chocobo"` doit afficher `1`.
4. Navigateur : recharger avec Cmd+Maj+R. Avatar → Paramètres → Affichage : **Thème** et **Thème du tableau de bord**
   sur **Dark** ou **Light** (deux réglages séparés). Ouvrir le tableau de bord : l'icône Jellyfin du menu est un chocobo.
5. Quand c'est bon : vider **Custom CSS code** dans Dashboard → Général → Branding (garder **Login disclaimer**,
   qui n'est pas un fichier) → Save.
6. Retour en arrière : retirer les deux lignes `themes/…/theme.css` du compose, `wtf svc up jellyfin`.

Après un changement du CSS ou une mise à jour de Jellyfin : recopier le CSS dans `jellyfin/chocoflix-theme.css`
du dépôt serveur, lancer `jellyfin/build-theme.sh`, commiter, puis refaire les étapes 1 et 2.

**Enlever le thème** : Dashboard → Général → Branding → vider **Custom CSS code** (et **Login disclaimer**) → Save.
Par l'API : même appel avec `{"LoginDisclaimer":"","CustomCss":"","SplashscreenEnabled":false}`.

**Captures de référence** (même serveur de test, faux films ; au même endroit la page réelle doit y ressembler,
seules les affiches changent) dans [apercus/](docs/chocoboflix/apercus/) :

| Page | Modern (ordinateur) | Legacy (ordinateur) | Mobile Modern | Mobile Legacy | TV |
|---|---|---|---|---|---|
| Accueil | [theme-modern-home.png](docs/chocoboflix/apercus/theme-modern-home.png) | [theme-legacy-home.png](docs/chocoboflix/apercus/theme-legacy-home.png) | [theme-mobile-home.png](docs/chocoboflix/apercus/theme-mobile-home.png) | [theme-mobile-legacy-home.png](docs/chocoboflix/apercus/theme-mobile-legacy-home.png) | [theme-tv-home.png](docs/chocoboflix/apercus/theme-tv-home.png) |
| Films | [theme-modern-films.png](docs/chocoboflix/apercus/theme-modern-films.png) | [theme-legacy-films.png](docs/chocoboflix/apercus/theme-legacy-films.png) | [theme-mobile-films.png](docs/chocoboflix/apercus/theme-mobile-films.png) | [theme-mobile-legacy-films.png](docs/chocoboflix/apercus/theme-mobile-legacy-films.png) | [theme-tv-films.png](docs/chocoboflix/apercus/theme-tv-films.png) |
| Fiche film | [theme-modern-film.png](docs/chocoboflix/apercus/theme-modern-film.png) | [theme-legacy-film.png](docs/chocoboflix/apercus/theme-legacy-film.png) | [theme-mobile-film.png](docs/chocoboflix/apercus/theme-mobile-film.png) | [theme-mobile-legacy-film.png](docs/chocoboflix/apercus/theme-mobile-legacy-film.png) | [theme-tv-film.png](docs/chocoboflix/apercus/theme-tv-film.png) |
| Fiche série | [theme-modern-serie.png](docs/chocoboflix/apercus/theme-modern-serie.png) | [theme-legacy-serie.png](docs/chocoboflix/apercus/theme-legacy-serie.png) | [theme-mobile-serie.png](docs/chocoboflix/apercus/theme-mobile-serie.png) | [theme-mobile-legacy-serie.png](docs/chocoboflix/apercus/theme-mobile-legacy-serie.png) | [theme-tv-serie.png](docs/chocoboflix/apercus/theme-tv-serie.png) |
| Connexion | [theme-modern-login.png](docs/chocoboflix/apercus/theme-modern-login.png) | [theme-legacy-login.png](docs/chocoboflix/apercus/theme-legacy-login.png) | [theme-mobile-login.png](docs/chocoboflix/apercus/theme-mobile-login.png) | [theme-mobile-legacy-login.png](docs/chocoboflix/apercus/theme-mobile-legacy-login.png) | [theme-tv-login.png](docs/chocoboflix/apercus/theme-tv-login.png) |
| Recherche vide | [theme-modern-recherche-vide.png](docs/chocoboflix/apercus/theme-modern-recherche-vide.png) | [theme-legacy-recherche-vide.png](docs/chocoboflix/apercus/theme-legacy-recherche-vide.png) | [theme-mobile-recherche-vide.png](docs/chocoboflix/apercus/theme-mobile-recherche-vide.png) | [theme-mobile-legacy-recherche-vide.png](docs/chocoboflix/apercus/theme-mobile-legacy-recherche-vide.png) | [theme-tv-recherche-vide.png](docs/chocoboflix/apercus/theme-tv-recherche-vide.png) |

Tailles des fenêtres : ordinateur 1440×900, mobile 390×844, TV 1920×1080. La mise en page se change dans Paramètres → Affichage (sélecteur de mise en page : Modern, Legacy, mobile, TV).
Sur mobile, la fiche série laisse l'affiche couvrir le début du titre sur l'image du haut : c'est le comportement de Jellyfin sans thème, pas un défaut du thème.

**Icônes du navigateur** (hors thème) : fichiers générés dans [icons/](docs/chocoboflix/icons/) depuis [chocoboflix-icon.svg](docs/chocoboflix/chocoboflix-icon.svg), à monter sur ceux de jellyfin-web 12.4 :

| Fichier généré | Remplace dans jellyfin-web 12.4 |
|---|---|
| [favicon.ico](docs/chocoboflix/icons/favicon.ico) (16, 32, 48) | `favicon.bc8d51405ec040305a87.ico` |
| [touchicon180.png](docs/chocoboflix/icons/touchicon180.png) | `touchicon.f5bbb798cb2c65908633.png` et `favicons/touchicon.png` |
| [touchicon144.png](docs/chocoboflix/icons/touchicon144.png) | `touchicon144.39209dd2362c0db7c673.png` et `favicons/touchicon144.png` |
| [touchicon72.png](docs/chocoboflix/icons/touchicon72.png), [touchicon114.png](docs/chocoboflix/icons/touchicon114.png), [touchicon512.png](docs/chocoboflix/icons/touchicon512.png) | `favicons/touchicon72.png`, `…114.png`, `…512.png` |
| [manifest.json](docs/chocoboflix/icons/manifest.json) | `manifest.json` (nom « ChocoFlix », couleurs `#15110b`) |

Les noms avec un hachage changent à chaque version de jellyfin-web : les relire dans `/jellyfin/jellyfin-web` du conteneur à chaque mise à jour. Un montage resté sur un ancien nom ne fait rien, sans erreur.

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
| Thème clair | fond `#fbf5e6`, surfaces `#f1e7cc`, texte `#2a2012`, miel `#8f6208` (texte et boutons, ≥ 4,5:1), vert `#4a7318` |
