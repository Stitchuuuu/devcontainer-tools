# Rôles et accès : qui possède quoi, qui détient quelle clé, qui accède à quoi

Cadre : Luxembourg. A est le cabinet médical, B la société qui fournit le
logiciel et administre le Mac, C un autre cabinet qui fait analyser des
documents. La page compare deux stacks :

- **S1** : les données patients sont stockées sur le Mac ;
- **S2** : le Mac ne fait qu'analyser. Les documents ne vivent qu'en mémoire,
  le temps de la requête.

Ceci n'est pas un avis juridique. Les rôles, les contrats et les durées sont à
valider avec le DPO ou un avocat luxembourgeois.

## 1. Qui est qui

![R0](r0-roles-et-contrats@2x.png)

Source : [r0-roles-et-contrats.excalidraw](r0-roles-et-contrats.excalidraw)

| Rôle | Statut RGPD | Contrat |
| --- | --- | --- |
| Médecin (A) | responsable de traitement | — |
| Informaticien | prestataire externe, **sous-traitant de A** | contrat de sous-traitance A ↔ informaticien, avec une clause de confidentialité qui reprend le secret médical (un externe n'est pas l'auxiliaire salarié du médecin) |
| DPO | externe, **jamais l'informaticien** (conflit d'intérêts, art. 38.6 RGPD) | lettre de désignation |
| B | sous-traitant de A (et de C en S2) | contrat de sous-traitance A ↔ B + annexe sécurité ; B ↔ C en S2 |
| Hébergeur du VPS de B | sous-traitant ultérieur (S2, relais de C) | autorisé par écrit par A et C |
| Scaleway | sous-traitant ultérieur (sauvegarde chiffrée) | autorisé par écrit par A |
| Cabinet C | responsable de traitement pour ses patients | contrat B ↔ C |

**Chaque contrat de sous-traitance fixe :**
- l'objet, la durée et les instructions du responsable ;
- la confidentialité ;
- les sous-traitants ultérieurs autorisés ;
- la notification d'une violation de données ;
- la restitution et l'effacement en fin de contrat ;
- le droit d'audit.

**L'annexe sécurité A ↔ B reprend la section 4.**

## 2. S1 : les données patients vivent sur le Mac

![R1](r1-donnees-sur-le-mac@2x.png)

Source : [r1-donnees-sur-le-mac.excalidraw](r1-donnees-sur-le-mac.excalidraw)

**Stack :**
- Mac Studio sous macOS 26, FileVault, onduleur, Ethernet sur un VLAN dédié ;
- logiciel web de B derrière Caddy (HTTPS, login + double facteur) ;
- PostgreSQL et les fichiers sur un volume APFS chiffré séparé ;
- serveur LLM qui n'écoute qu'en local et n'accède pas à Internet ;
- sauvegarde restic chiffrée côté client vers Scaleway Object Storage
  (Paris), avec une clé détenue par A.

**Rendre le volume accessible au logiciel web.** Le Mac doit être allumé et
FileVault déverrouillé (voir la section 5), puis le volume patients monté.
Deux réglages au choix :

- **simple** : le volume se monte au démarrage, avec une clé dans le trousseau
  système. Il n'y a rien à faire chaque jour, mais tout admin root peut lire
  les données ;
- **strict** : le logiciel affiche une page « Coffre verrouillé ». Le médecin
  y saisit la phrase de passe le matin, et le volume se démonte le soir. Un
  admin root ne lit alors les données que pendant les heures d'ouverture.

Dans les deux cas, le logiciel attend que le volume soit monté pour démarrer.

**Clés :**

| Clé | Détenteur |
| --- | --- |
| Clé de récupération FileVault | l'informaticien |
| Clé du volume patients | ½ médecin + ½ informaticien : il faut les deux, en bris de glace |
| Clé des sauvegardes | l'informaticien (copie sous scellé chez le médecin) |
| Clé de signature du logiciel | B |

**Risque résiduel :** un admin root (l'informaticien ou B) peut lire un
volume monté. Ce risque est couvert par les contrats, le certificat de 4 h,
le journal relu par le DPO et, en réglage strict, par le démontage la nuit.

## 3. S2 : le Mac ne fait qu'analyser

![R2](r2-analyse-seule@2x.png)

Source : [r2-analyse-seule.excalidraw](r2-analyse-seule.excalidraw)

**Le parcours d'une requête :**

1. Le poste du médecin (ou celui de C) chiffre le document en **HPKE
   (RFC 9180)** pour la clé publique de la passerelle de déchiffrement du Mac.
   La clé privée de la passerelle est dans le **Secure Enclave** : elle n'est
   pas exportable et reste liée à l'application signée.
2. C passe par le VPS de B, en HTTPS avec un certificat client. Le VPS ne voit
   que du chiffré.
3. La passerelle déchiffre **en mémoire** et transmet le texte au LLM par un
   socket Unix local.
4. Rien n'est écrit sur le disque :
   - pas de journal de contenu ;
   - un cache de prompts non persistant, séparé par cabinet ;
   - le swap de macOS est toujours chiffré.
5. La réponse repart chiffrée, pour la clé éphémère du client.

**Ce qui protège la fenêtre en mémoire :**
- SIP actif et runtime renforcé : même root ne peut pas lire la mémoire de la
  passerelle ni du LLM ;
- désactiver SIP exige une présence physique sur la machine.

**Limite :** un LLM a besoin du texte en clair. Le chiffrement homomorphe
n'est pas praticable pour un LLM.

**Risque résiduel :** B signe la passerelle, donc B pourrait déployer une
version qui exfiltre. Contre-mesure : chaque version est déployée pendant une
session approuvée, et l'informaticien valide son empreinte.

**Même instance du LLM pour A et C :** oui, sans problème. Un modèle public ne
contient aucune donnée patient, et les requêtes sont indépendantes. Les
conditions :
- une clé d'API par cabinet ;
- aucun cache de prompts partagé entre cabinets ;
- des journaux séparés ;
- une priorité réglable entre A et C.

Une instance séparée n'est nécessaire que si le modèle de A est affiné ou
branché sur un index RAG construit sur les dossiers de A.

**Ce que S2 change pour A :**
- il n'y a plus de volume patients, de clé de volume, ni de sauvegarde de
  données patients sur le Mac ;
- le dossier patient, à conserver 10 ans (loi du 24 juillet 2014), vit
  ailleurs : dans le logiciel métier existant, ou chiffré chez Scaleway.

## 4. Administration : A reste toujours maître

![R3](r3-acces-admin@2x.png)

Source : [r3-acces-admin.excalidraw](r3-acces-admin.excalidraw)

**WireGuard seul, sans Tailscale.**
- Le concentrateur VPN est le **routeur du cabinet**, propriété de A. À
  défaut, un petit VPS loué par A.
- Chaque personne a son propre pair, avec une adresse fixe dans le tunnel.
- Le pare-feu `pf` du Mac n'ouvre à chaque adresse que le port dont elle a
  besoin.
- Rien n'est exposé sur Internet.

| Qui | Accès | Comment | Durée |
| --- | --- | --- | --- |
| Médecin (A) | compte admin de secours (mot de passe sous scellé) ; interface web | sur place ; pair WireGuard limité au port 443 | session web : 8 h maximum, 30 min d'inactivité |
| Informaticien | admin complet ; possède l'autorité de certification SSH et gère le routeur | pair WireGuard + son propre certificat | permanent |
| Admin B | admin de l'OS, compte nominatif + `sudo` | pair WireGuard (port 22 seulement) + certificat signé par l'informaticien | **4 h**, jusqu'à 24 h pour une maintenance planifiée ; coupure après 15 min d'inactivité |
| DPO | lecture du journal des accès | export | journal conservé 12 mois |

**Couper B :** il suffit de retirer son pair du routeur (une minute) ou de ne
plus signer ses certificats. Un certificat expiré ne se prolonge pas.

**B et les LLM :**
- **Modèles médicaux :** B les installe lui-même pendant une session.
  - Uniquement des modèles publics, après vérification de l'empreinte et de
    la licence, placés dans un dossier en lecture seule.
  - Chaque changement est inscrit au journal des changements et signé par A ;
    C est prévenu en S2.
  - Changer de modèle, c'est changer le traitement : la fiche du registre et
    l'AIPD sont mises à jour.
- **Jamais** de modèle médical utilisé par B pour son propre compte ou sur ses
  propres textes : B deviendrait responsable de traitement. Ses tests se font
  sur des données synthétiques.
- **Modèles de code pour les devs de B :** zone code séparée (voir P1, P2 ou
  P3 dans le [README](README.md)), modèles publics seulement.

## 5. Démarrage de la machine

1. Le courant arrive, protégé par l'onduleur.
2. FileVault est déverrouillé, selon le cas :
   - redémarrage planifié : automatiquement, avec `fdesetup authrestart` ;
   - redémarrage imprévu : sur place, ou par SSH avant l'ouverture de session
     (macOS 26, à vérifier), depuis le LAN ou le VPN du routeur.
3. launchd démarre WireGuard, Caddy et le serveur LLM.
4. S1 seulement : le volume patients est déverrouillé (réglage simple ou
   strict).
5. Le logiciel démarre et le médecin se connecte.

## 6. Qui a accès à quoi, et à quoi jamais

![R4](r4-qui-accede-a-quoi@2x.png)

Source : [r4-qui-accede-a-quoi.excalidraw](r4-qui-accede-a-quoi.excalidraw)

| Rôle | S1 : a accès à | S2 : a accès à | N'a jamais accès à |
| --- | --- | --- | --- |
| Médecin (A) | logiciel, dossiers, LLM ; admin de secours | LLM par la passerelle ; admin de secours | les documents de C |
| Informaticien | admin complet, VPN, autorité de certification, sauvegardes, ½ clé du volume | admin complet, VPN, autorité de certification | la clé du volume seul (sa moitié ne suffit pas) |
| Admin B | OS, logiciel, modèles, par certificat de 4 h | OS, passerelle, modèles, par certificat de 4 h | clé FileVault, clé du volume, clé des sauvegardes, autorité de certification, routeur |
| Devs de B | zone code | zone code | la zone médicale |
| DPO | journal des accès | journal des accès | la machine, les données |
| Cabinet C | — | l'API d'analyse, ses propres documents | le Mac, les données de A |
| Scaleway | sauvegardes chiffrées | — | toute clé, tout contenu en clair |

## 7. Ce qu'il y a à faire, par stack

**Commun aux deux :**
- [ ] contrats : A ↔ informaticien, A ↔ B (avec l'annexe sécurité), désignation du DPO ;
- [ ] finalité du logiciel déclarée par écrit (aide à la rédaction, ou aide à
      la décision : c'est ce qui décide de la qualification en dispositif
      médical et en IA à haut risque) ;
- [ ] registre des traitements de A et notice d'information des patients ;
- [ ] AIPD portée par A, avec la fiche technique fournie par B ;
- [ ] FileVault, comptes nominatifs, compte admin de secours du médecin, LuLu,
      iCloud coupé ;
- [ ] WireGuard sur le routeur, `pf` sur le Mac, autorité de certification SSH
      chez l'informaticien ;
- [ ] onduleur, et test du déverrouillage FileVault à distance ;
- [ ] journal des accès exporté vers le DPO.

**S1 en plus :**
- [ ] volume patients chiffré, choix du réglage simple ou strict, clé
      partagée en deux ;
- [ ] restic vers Scaleway (contrat standard ou HDS : décision du DPO),
      verrouillage des objets, test de restauration chaque trimestre ;
- [ ] conservation de 10 ans organisée.

**S2 en plus :**
- [ ] passerelle HPKE avec sa clé dans le Secure Enclave, client de
      chiffrement sur les postes ;
- [ ] serveur LLM sans journal de contenu, cache séparé par cabinet ;
- [ ] pour C : contrat B ↔ C, sous-traitant VPS déclaré, certificat client,
      AIPD de C ;
- [ ] validation par l'informaticien de l'empreinte de chaque version de la
      passerelle.

## 8. Recommandation

**S2, complétée par un stockage chiffré ailleurs si A doit archiver sur la
même chaîne.**
- C'est la plus simple à administrer : l'informaticien et B ont les mains
  libres sur la machine.
- C'est la plus courte à défendre dans l'AIPD.
- C'est la seule qui accueille C sans montage supplémentaire.

**S1 en réglage strict** reste la bonne option si le logiciel de B doit
vraiment tenir le dossier patient sur place.
