# Prompt — récap mensuel des heures, côté Symptems

À coller dans une session neuve ouverte sur le devcontainer **Symptems** (pas
ici). Le mois est facultatif : remplace `[mois]` par `AAAA-MM`, ou supprime-le.

---

Fais-moi l'historique en heures du mois [mois] pour ce workspace, puis affiche-le en
entier dans ta réponse finale dans un bloc à copier, pour que je le colle dans la
session devtools.

**Mois.** S'il est donné, prends-le. Sinon, lis la date du jour (Europe/Paris) : du 1er
au 7, c'est **le mois précédent**, sans demander ; à partir du 8, demande-moi lequel.

**Sources.** `~/.claude/projects/*/*.jsonl` (sans `subagents/` ni messages
`isSidechain`) et, s'il existe, `~/.claude/archive/projects/<projet>/<session>.tar.gz`
extraits dans un dossier vierge du scratchpad. Garde les transcripts dont au moins un
message tombe dans le mois (Europe/Paris), et seulement ces messages. Écarte les
sessions automatiques (projets sous `-tmp-`, appels `claude -p`) et compte-les. S'il
manque visiblement le début du mois (dossier recréé, pas d'archive), dis-le au lieu de
le combler.

**Calcul** (script Python dans le scratchpad, rien au jugé) :

- Événements : chaque message `user` / `assistant` horodaté. Par transcript, écart
  > 20 min = pause ; 3 min d'amorce au premier événement de chaque bloc.
- Grille d'une minute, **union** sur les sessions ; une minute couverte par *k*
  chantiers vaut 1/k pour chacun. Donne la somme brute et le pic de sessions
  simultanées.
- Réel : `1 d = 8 h`, `floor(h/8*4 + 0.5)/4`, `<0.25d` quand c'est 0.
- Compact : par chantier, cumule les jours actifs dans l'ordre tant que le cumul reste
  < 2 h et que le jour actif suivant est à ≤ 2 jours ; le groupe prend la date de son
  dernier jour. Heures `max(0.5, ceil(h*2)/2)`, jours `floor(h/4 + 0.5)/2`, `<0.5d`
  quand c'est 0.

**Chantiers** : étiquette chaque session à la main d'après ses premiers prompts.
`devcontainer` (environnement de Symptems : image de base, navigateur de test, outils),
`meta` (bilans d'heures comme celui-ci), et un chantier par livraison ou domaine de
l'application (ex. `documents`, `patients`, `design-system`).

**Recoupement** : `git log` du mois, auteur compris (ne m'attribue pas le travail d'un
autre contributeur), numéros de PR quand ils sont sûrs. Aucun fait absent des prompts
ou de git.

**Format** :

```
# Historique jour par jour — <mois en lettres> AAAA

Source : … transcripts, … comptés, recoupés avec `git log`. `1 d = 8 h`.

## Historique compact
JJ/MM/AAAA    chantier    X.Xh    Yd    libellé

## Historique réel
JJ/MM/AAAA    chantier    X.Xh    Yd    libellé

## Totaux par chantier
              ── réel ──       ── compact ──
chantier      X.Xh   Y.Yd      X.Xh   Yd
TOTAL         …
                                 sur N jours actifs

## Détail
**JJ/MM** — ce qui a été fait, en phrases, versions et PR comprises.

## Méthode de calcul
```

Tableaux en blocs de code, triés du plus récent au plus ancien. Écris aussi le fichier
dans `notes/historique-AAAA-MM.md` si `notes/` existe ; ne commite pas sans me demander.
