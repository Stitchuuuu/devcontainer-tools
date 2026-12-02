# Prompt — récap « pro » du mois (devtools, Local-LLM, Symptems)

À coller dans une session neuve ouverte sur `/workspace`. Le mois est facultatif :
remplace `[mois]` par `AAAA-MM`, ou supprime-le.

---

Fais-moi le récap « pro » des heures du mois [mois] : projets **devtools**
(Devcontainer Tools), **Local-LLM** et **Symptems**.

## 1. Le mois

S'il est donné, prends-le. Sinon, lis la date du jour (Europe/Paris) : du 1er au 7,
c'est **le mois précédent**, sans demander ; à partir du 8, demande-moi lequel avant
toute chose.

## 2. Symptems d'abord : ce que je dois lancer

Les transcripts de Symptems sont dans son propre devcontainer. Si
`notes/heures/historique-symptems-AAAA-MM.md` existe déjà, utilise-le. Sinon, **avant de
calculer quoi que ce soit**, écris-moi un court message :

> Lance `[docs/prompt-recap-symptems.md](docs/prompt-recap-symptems.md)` dans le
> devcontainer Symptems (avec le mois `AAAA-MM`) et colle-moi son résultat.

(Le lien s'écrit tel quel, relatif à la racine du workspace, sans les backticks : c'est
ce qui le rend cliquable dans le chat. Le fichier :
[prompt-recap-symptems.md](prompt-recap-symptems.md).)

Puis continue l'étape 3 sans attendre. Quand je colle le résultat, enregistre ses
tableaux dans `notes/heures/historique-symptems-AAAA-MM.md`. S'il n'est pas arrivé à la fin,
termine en me le redemandant, avec le même lien, et laisse Symptems « à compléter ».

## 3. devtools et Local-LLM, mesurés ici

Applique la méthode de
[prompt-recap-heures-mensuel.md](prompt-recap-heures-mensuel.md) — sources
(transcripts courants et archivés), sessions automatiques écartées, calcul, étiquetage
de **toutes** les sessions du mois (le partage 1/k en dépend), recoupement git — et
produis ses fichiers 1 et 2 (`notes/heures/historique-AAAA-MM.md`,
`notes/heures/historique-devtools-AAAA-MM.md`). Pour le suivi, seuls comptent les chantiers
`devtools` et `llm-local` ; les autres (cours, ctr, divers…) restent dans l'historique
complet.

## 4. Le suivi « pro »

Écris `notes/heures/suivi-AAAA-MM.md` selon la section « Fichier 3 — suivi » du même prompt :
trois projets, section « Récap Discord » comprise, lignes compactes regroupées par projet jusqu'à environ une journée,
retraits (études, bilans d'heures, ragnarok, ce qui sort des trois projets), langage
courant. Côté Symptems, tout compte sauf ses lignes `meta`.

`notes/` n'est pas versionné : pas de commit.

## 5. Réponse finale

Le tableau « En résumé » (temps et jours par projet), le lien vers le suivi, le récap
Discord recopié dans un bloc prêt à coller, les choix
d'étiquetage à faire confirmer, et ce qui manque (Symptems, archive incomplète).
