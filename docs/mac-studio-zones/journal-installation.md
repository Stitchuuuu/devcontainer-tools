# Journal d'installation du Mac Studio

Chaque étape faite à la main sur le Mac Studio, dans l'ordre, avec la
commande exacte et ce qu'elle a donné. But : une fois que tout fonctionne,
en tirer un script unique qui réinstalle la machine de zéro.

Conventions :

- Les commandes sont écrites telles qu'elles ont été tapées, avec deux
  variables à la place des valeurs réelles : `$STUDIO_USER` (le compte macOS
  du Mac Studio) et `$STUDIO_IP` (son adresse). Les valeurs réelles ne sont
  pas écrites ici.
- **Statut** : `ok` (a marché, à garder dans le script), `échec` (n'a pas
  marché, cause notée), `manuel` (se fait dans une interface, le script ne
  pourra que le rappeler ou le vérifier).
- Une étape qui a échoué reste dans le journal : c'est elle qui dit au
  script quoi éviter.

Le contexte et les choix sont dans
[deepseek-v4.1-flash.md](deepseek-v4.1-flash.md).

## Journal

### 2026-11-30

| # | Où | Étape | Commande ou action | Résultat | Statut | Pour le script |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Mac Studio | Première configuration de macOS | assistant de démarrage, compte Apple connecté | Messages, FaceTime et appels de l'iPhone activés par défaut | manuel | à désactiver (étape à venir) ; le script vérifiera seulement Handoff et iCloud |
| 2 | Mac Studio | Outil de téléchargement Hugging Face | `curl -LsSf https://hf.co/cli/install.sh \| bash` | `Python 3.10+ is required but was not found` : le Python de macOS est en 3.9.6 ; `hf` non installé | échec | ne pas dépendre du Python de macOS : passer par uv (étape suivante). L'installateur ajoute aussi une compétence `hf-cli` pour les agents (`Exclude skill: false`) : passer `--exclude-skill` si on le réutilise |
| 3 | Mac Studio | Session à distance (SSH) | Réglages système > Général > Partage > Session à distance | connexion SSH acceptée depuis le MacBook | ok | scriptable : `sudo systemsetup -setremotelogin on` (à vérifier sur cette version de macOS) |
| 4 | MacBook | Tunnel vers Ollama | `wtf studio tunnel` (depuis `.devcontainer/`) | connecté, mais rien sur le port 11434 du Mac Studio : Ollama pas encore installé | ok | côté MacBook, pas dans le script du Mac Studio |
| 5 | Mac Studio | Volume des modèles | `diskutil info / \| grep "APFS Container"` puis `sudo diskutil apfs addVolume disk3 APFS Models -quota 1200g` | volume `disk3s7` créé et monté sur `/Volumes/Models`, quota de 1 200 000 000 000 octets | ok | lire le nom du conteneur dans la sortie de `diskutil info /` au lieu de l'écrire en dur ; ne pas recréer le volume s'il existe déjà |
| 6 | Mac Studio | Droits sur le volume | `sudo diskutil enableOwnership /Volumes/Models` | `File system user/group ownership enabled` | ok | |
| 7 | Mac Studio | Spotlight coupé sur le volume | `sudo mdutil -i off /Volumes/Models` | `Indexing disabled.` (macOS affiche le chemin réel `/System/Volumes/Data/Volumes/Models`, c'est normal) | ok | |
| 8 | Mac Studio | Exclusion de Time Machine | `sudo tmutil addexclusion -p /Volumes/Models` | `tmutil: addexclusion requires Full Disk Access privileges` | échec | demande l'accès complet au disque pour le Terminal. Inutile tant que Time Machine n'est pas utilisé (les sauvegardes prévues passent par restic) : dans le script, ne le faire que si `tmutil destinationinfo` montre une destination |
| 9 | Mac Studio | Modèles d'Ollama sur le volume | `launchctl setenv OLLAMA_MODELS /Volumes/Models/ollama`, puis relance d'Ollama | le journal d'Ollama (`grep -o 'OLLAMA_MODELS:[^ ]*' ~/.ollama/logs/server.log \| tail -1`) montre toujours `~/.ollama/models` : réglage non pris | échec | ne pas compter sur `launchctl setenv` avec l'application Ollama. Remplacé par un service launchd dont le fichier contient `OLLAMA_MODELS` (étape 3 à venir) ; le lien symbolique, envisagé un temps, est abandonné |

## Disque : organisation retenue (proposition du 2026-11-30)

Un seul conteneur APFS sur le SSD de 2 To, des volumes qui partagent
l'espace (pas de partitions à taille fixe) :

| Volume | Contenu | Chiffrement | Limite | Quand |
| --- | --- | --- | --- | --- |
| Macintosh HD | système, comptes, outils | FileVault | aucune | FileVault à activer en premier |
| Models | poids des modèles, rien d'autre | celui du SSD, sans mot de passe : les serveurs doivent le lire au démarrage | quota 1,2 To | avant Ollama |
| Patients | données de la zone médicale (stack S1 seulement) | APFS chiffré, phrase de passe à part | réserve de 200 Go | quand S1 ou S2 sera tranché |
| VM | disque de la machine virtuelle des devs (proposition P2 seulement) | à décider | quota à fixer | quand P1, P2 ou P3 sera tranché |

## Étapes à venir, dans l'ordre prévu

0. FileVault : Réglages système > Confidentialité et sécurité > FileVault.
   Clé de récupération remise à l'informaticien
   ([roles-et-acces.md](roles-et-acces.md)).
1. Python 3.13 par uv : `curl -LsSf https://astral.sh/uv/install.sh | sh`,
   nouveau Terminal, `uv python install 3.13`, puis `uvx hf --help`. 3.13
   plutôt que 3.14 : c'est la plus récente qu'acceptent encore certains
   outils (oMLX : 3.11 à 3.13).
2. Volume `Models` pour les modèles, hors du dossier de l'utilisateur
   (commandes en section 5.1 de [deepseek-v4.1-flash.md](deepseek-v4.1-flash.md)).
3. Ollama : application `Ollama.dmg` pour la commande `ollama`, puis le
   serveur lancé par launchd (`~/Library/LaunchAgents/local.ollama.serve.plist`,
   avec `OLLAMA_MODELS=/Volumes/Models/ollama`), l'application ne s'ouvrant
   plus. Commandes en section 5.1 de [deepseek-v4.1-flash.md](deepseek-v4.1-flash.md).
   Puis `wtf studio install-check` depuis le MacBook, redémarrer le Mac
   Studio, et attendre la notification « Ollama prêt ».
4. Essai de la connexion avec un petit modèle : `ollama pull qwen3:8b` sur
   le Mac Studio, `wtf studio tunnel` sur le MacBook, `claude-ll-models` puis
   `LL_MODEL=qwen3:8b claude-ll` dans le container.
5. Télécharger DeepSeek V4.1 Flash (tronc 4 bits + table 6 bits), l'importer
   dans Ollama, faire le test des 300 Go.
6. Couper Messages, FaceTime, Handoff et la synchronisation iCloud.

## Script cible

Rempli au fur et à mesure, à partir des lignes `ok` du journal. Rien n'est
encore validé.
