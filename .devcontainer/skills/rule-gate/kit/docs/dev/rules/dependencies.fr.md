> English : [dependencies.md](dependencies.md)

# Dépendances — avant d'en ajouter une

Trois conditions tiennent avant `npm install` (ou composer, pip et le reste).

- **Aucune CVE connue.** Une exigence stricte, jamais assouplie. *Pourquoi* : un
  paquet vulnérable livre sa faille dans chaque build.
- **Dernière version stable, interrogée auprès du registre** juste avant de
  modifier le manifeste (`npm view <pkg> version`) : jamais écrite de mémoire.
  *Pourquoi* : la mémoire a des versions majeures de retard et choisit sans bruit
  une base périmée.
- **Un signal de confiance**, un seul suffit : activement maintenue (commits
  récents, tickets traités), largement adoptée (téléchargements, dépendants),
  mûre et stable (une API figée, aucune CVE ouverte), ou assez petite pour être
  auditée en quelques minutes. *Non maintenue n'est pas synonyme de périmée.*
- **Aucun binaire natif propre à une plateforme**, sauf si l'app les répare déjà
  des deux côtés d'un montage partagé. *Pourquoi* : le binaire de la mauvaise
  plateforme se charge et tout ce qui l'utilise plante.
- **Après tout changement de dépendance, lancer la gate** : [gate.mjs](../../../tools/gate/gate.mjs)
  (`npm run gate`). Un changement de `package.json` fait aussi tourner toute la
  suite de tests à la release, voir [tests.fr.md](tests.fr.md).

Vérifié par : lecture, pas de programme.
