// Génère les schémas de l'architecture « Mac Studio à deux zones ».
//
// Régénérer, vérifier, exporter (depuis la racine du dépôt) :
//   node docs/mac-studio-zones/generate.mjs
//   node /opt/devcontainer/base/skills/diagram/scripts/check.mjs docs/mac-studio-zones
//   node ~/.cache/diagram-skill/scripts/export.mjs docs/mac-studio-zones
//
// L'export suppose la copie installée du skill /diagram (voir son SKILL.md).

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { D } from '/opt/devcontainer/base/skills/diagram/scripts/exca.mjs';

const OUT = dirname(fileURLToPath(import.meta.url));
const BLUE = '#a5d8ff';
const YELLOW = '#ffec99';
const GREEN = '#b2f2bb';
const PINK = '#ffc9c9';
const RED = '#e03131';

// Colonnes et rangées communes aux propositions.
const M = 280;
const C = 1160;
const X = 1960;
const R1 = 220;
const R2 = 520;
const R3 = 820;
const R4 = 1120;

function save(name, d) {
  writeFileSync(join(OUT, `${name}.excalidraw`), `${JSON.stringify(d.toJSON(), null, 2)}\n`);
}

// Flèche rouge pointillée = flux interdit, avec ce qui le bloque.
function blocked(d, from, to, label, opts) {
  d.arrow(from, to, { label, color: RED, dashed: true, ...opts });
}

// Zone médicale résumée, identique dans P1, P2 et P3.
function medical(d) {
  d.node('prat', M, R1, 'Médecin (A)\nposte du cabinet (LAN)', { bg: BLUE });
  d.node('med', M, R2, 'Service médical\ninterface web + inférence', { bg: GREEN });
  d.node('vol', M, R3, 'Volume chiffré : dossiers,\ncorpus, index RAG,\npoids affinés, journaux', { bg: YELLOW });
  d.arrow('prat', 'med', { label: 'HTTPS, login (LAN)' });
  d.arrow('med', 'vol', { label: 'lit / écrit' });
}

const LEGEND = [
  'Légende',
  'flèche pleine = flux autorisé',
  'flèche rouge pointillée = flux interdit,',
  'avec ce qui le bloque',
  'jaune = données',
  'vert = programme',
  'bleu = personne',
  'rose = point de contrôle',
].join('\n');

// P0 : socle médical, aucun accès distant. Sert de référence.
{
  const d = new D('P0 : socle médical, tout en local, aucun accès distant');
  d.node('prat', M, R1, 'Médecin (A)\nposte du cabinet (LAN)', { bg: BLUE });
  d.node('webui', M, R2, 'Interface web médicale\nlogin, HTTPS, LAN seulement', { bg: GREEN });
  d.node('medsrv', M, R3, 'Serveur d\'inférence médical\nnatif macOS, GPU complet', { bg: GREEN });
  d.node('base', 920, R2, 'Modèles de base publics\n(téléchargés une fois, vérifiés)', { bg: YELLOW });
  d.node('vol', 920, R3, 'Volume APFS chiffré : dossiers,\ncorpus, index RAG,\npoids affinés, journaux', { bg: YELLOW });
  d.node('net', 920, R1, 'Internet');
  d.arrow('prat', 'webui', { label: 'HTTPS, login (LAN)' });
  d.arrow('webui', 'medsrv', { label: 'HTTP local' });
  d.arrow('medsrv', 'vol', { label: 'lit / écrit' });
  d.arrow('medsrv', 'base', { label: 'charge' });
  blocked(d, 'net', 'webui', 'aucune entrée,\naucune sortie');
  d.zone('ZONE MÉDICALE', ['webui', 'medsrv', 'base', 'vol']);
  d.float(1340, R1, [
    'Mesures du socle (communes à tout) :',
    '  FileVault activé, pas de session auto',
    '  compte praticien standard, admin séparé',
    '  iCloud Drive coupé sur ce compte',
    '  volume patients démonté hors usage',
    '  pare-feu sortant : l\'inférence',
    '    n\'appelle jamais Internet',
    '  sauvegardes chiffrées, hors ligne',
    '',
    'Ce que P0 ne permet pas :',
    '  aucun usage par les devs',
    '  toute évolution = déplacement sur place',
    '',
    LEGEND,
  ].join('\n'));
  save('p0-socle-tout-local', d);
}

// P1 : les devs n'ont qu'une API d'inférence, aucun shell sur le Mac.
{
  const d = new D('P1 : API seule, aucun shell distant sur le Mac');
  medical(d);
  d.node('gate', C, R2, 'Client tunnel + proxy d\'auth\n1 clé par dev, journal', { bg: PINK });
  d.node('codesrv', C, R3, 'Serveur d\'inférence code\ncompte de service, bac à sable', { bg: GREEN });
  d.node('pub', C, R4, 'Modèles publics\n(lecture seule)', { bg: YELLOW });
  d.node('devs', X, R1, '3 devs de B : code et agents\nsur LEURS machines', { bg: BLUE });
  d.node('vps', X, R2, 'VPS : Traefik + frps\ncertificat client exigé');
  d.arrow('devs', 'vps', { label: 'HTTPS + certificat' });
  d.arrow('vps', 'gate', { label: 'tunnel frp\nouvert par le Mac\n(aucun port entrant)' });
  d.arrow('gate', 'codesrv', { label: 'HTTP local' });
  d.arrow('codesrv', 'pub', { label: 'lecture seule' });
  blocked(d, 'gate', 'med', 'refusé (pf)');
  blocked(d, 'codesrv', 'vol', 'refusé : compte,\nbac à sable, chiffrement');
  d.zone('ZONE MÉDICALE', ['med', 'vol']);
  d.zone('ZONE CODE (compte en cage)', ['gate', 'codesrv', 'pub']);
  d.float(X - 280, R3, [
    'Ce qu\'un dev peut faire :',
    '  envoyer du texte, recevoir du texte',
    'Ce qu\'il ne peut pas faire :',
    '  ouvrir un shell, lister un fichier,',
    '  choisir un modèle hors du dossier public',
    '',
    'Faille qui resterait :',
    '  bug du serveur d\'inférence + faille',
    '  noyau macOS, par un dev authentifié',
    '',
    LEGEND,
  ].join('\n'));
  save('p1-api-seule', d);
}

// P2 : P1 + une VM Linux comme espace de travail distant.
{
  const d = new D('P2 : P1 + VM Linux de dev (espace de travail distant)');
  medical(d);
  d.node('vm', C, R2, 'VM Linux de dev\nfile de tâches + agents 24 h/24\naucun dossier partagé', { bg: GREEN });
  d.node('codesrv', C, 880, 'Serveur d\'inférence code\ncompte de service, bac à sable', { bg: GREEN });
  d.node('pub', C, 1180, 'Modèles publics\n(lecture seule)', { bg: YELLOW });
  d.node('devs', X, R1, '3 devs de B\nSSH / VS Code Remote', { bg: BLUE });
  d.node('vps', X, R2, 'VPS : relais du tunnel\n(ne voit que du chiffré)');
  d.arrow('devs', 'vps', { label: 'clé SSH par dev' });
  d.arrow('vps', 'vm', { label: 'tunnel terminé\nDANS la VM\n(hôte non exposé)' });
  d.arrow('vm', 'codesrv', { label: 'HTTP, un seul port' });
  d.arrow('codesrv', 'pub', { label: 'lecture seule' });
  blocked(d, 'vm', 'med', 'refusé (pf) :\nni LAN, ni hôte');
  d.arrow('med', 'codesrv', { label: 'commande : arrêt / dose\n(le médical décide)', sideFrom: 'right', sideTo: 'left', shift: [0, 30] });
  blocked(d, 'codesrv', 'vol', 'refusé : compte,\nbac à sable, chiffrement');
  d.zone('ZONE MÉDICALE', ['med', 'vol']);
  d.zone('VM Linux (frontière : hyperviseur)', ['vm']);
  d.zone('HÔTE, en cage', ['codesrv', 'pub']);
  d.float(X - 280, 880, [
    'En plus de P1, un dev peut :',
    '  avoir un shell, mais DANS la VM',
    '  empiler des tâches que des agents',
    '  exécutent jour et nuit',
    '',
    'Partage du GPU, réglé côté médical :',
    '  bouton d\'arrêt immédiat de la zone code',
    '  curseur de dose (0 à 100 %)',
    '  le praticien passe toujours devant',
    '',
    'Ce que ça ajoute comme risque :',
    '  un shell = plus de surface que P1',
    '  dérive : un dossier partagé ajouté',
    '  un jour dans les réglages de la VM',
    '',
    'Faille qui resterait :',
    '  évasion de l\'hyperviseur, ou celle de P1',
    '',
    LEGEND,
  ].join('\n'));
  save('p2-vm-de-dev', d);
}

// P3 : une machine séparée est le seul point joignable de l'extérieur.
{
  const d = new D('P3 : passerelle physique, le Mac n\'est jamais joignable');
  medical(d);
  d.node('codesrv', C, R3, 'Serveur d\'inférence code\ncompte de service, bac à sable', { bg: GREEN });
  d.node('pub', C, R4, 'Modèles publics\n(lecture seule)', { bg: YELLOW });
  d.node('devs', X, R1, '3 devs de B : code et agents\nsur LEURS machines', { bg: BLUE });
  d.node('gw', X, R2, 'Passerelle (mini-PC dédié)\nauth par dev, journal,\nespace de travail possible', { bg: PINK });
  d.arrow('devs', 'gw', { label: 'VPN ou tunnel + certificat' });
  d.arrow('gw', 'codesrv', { label: '1 seul port, filtré\n(routeur + pf)' });
  d.arrow('codesrv', 'pub', { label: 'lecture seule' });
  blocked(d, 'gw', 'med', 'refusé : VLAN séparé + pf');
  blocked(d, 'codesrv', 'vol', 'refusé : compte,\nbac à sable, chiffrement');
  d.zone('ZONE MÉDICALE', ['med', 'vol']);
  d.zone('ZONE CODE (compte en cage)', ['codesrv', 'pub']);
  d.zone('PASSERELLE', ['gw']);
  d.float(X - 280, R3, [
    'Différence avec P1 :',
    '  aucun logiciel de tunnel sur le Mac',
    '  le Mac n\'ouvre aucune connexion',
    '  vers Internet',
    'Coût :',
    '  une machine de plus à acheter,',
    '  à mettre à jour, et un routeur',
    '  qui sait faire des VLAN',
    '',
    'Faille qui resterait : celle de P1,',
    'après avoir d\'abord pris la passerelle',
    '',
    LEGEND,
  ].join('\n'));
  save('p3-passerelle-physique', d);
}

// Où tourne l'inférence code : quatre voies, de la plus rapide à la plus cloisonnée.
{
  const d = new D('Où tourne l\'inférence code : quatre voies possibles');
  const cols = [
    ['A. Processus natif en cage\n(socle recommandé)', 'Frontière : compte de service\n+ bac à sable macOS', 'GPU : Metal / MLX,\npleine vitesse', 'Tomberait par : faille noyau\nmacOS, ou profil trop large'],
    ['B. VM Linux à GPU\nparavirtualisé (Podman)', 'Frontière : hyperviseur', 'GPU : Vulkan traduit en Metal\nllama.cpp seulement,\nenviron 75-80 % (à mesurer)', 'Tomberait par : faille\nhyperviseur ou pile GPU\nvirtuelle, dossier partagé'],
    ['C. VM macOS', 'Frontière : hyperviseur', 'GPU : Metal paravirtualisé\nprofil bridé, résultats\nvariables (à tester)', 'Tomberait par : idem B,\n+ dépend de comportements\nnon documentés'],
    ['D. Deuxième machine pour\nles données patients', 'Frontière : matérielle', 'GPU : pleine vitesse,\nmais le médical n\'a plus\nles 512 Go', 'Tomberait par : erreur\nhumaine (copie de données\nd\'une machine à l\'autre)'],
  ];
  const bgs = [GREEN, PINK, BLUE, YELLOW];
  for (let i = 0; i < 4; i++) {
    const col = cols[i];
    const cx = 280 + i * 500;
    for (let j = 0; j < 4; j++) d.node(`v${i}${j}`, cx, R1 + j * 220, col[j], { bg: j === 0 ? bgs[j] : (j === 3 ? '#ffa8a8' : bgs[j]), minW: 380 });
    for (let j = 0; j < 3; j++) d.arrow(`v${i}${j}`, `v${i}${j + 1}`);
  }
  d.float(80, R1 + 4 * 220 + 20, [
    'Lecture : chaque colonne est une façon d\'exécuter les modèles de code. Une VM Linux classique n\'a pas accès au GPU Apple.',
    'A est ce que fait déjà Docker Model Runner sur macOS (moteur natif sur l\'hôte, en bac à sable).',
    'B et C ajoutent une vraie frontière d\'hyperviseur mais coûtent en vitesse ; leurs chiffres viennent de sources tierces, pas d\'un essai sur ce Mac.',
    'D est la seule étanchéité absolue, et se combine avec A.',
  ].join('\n'));
  save('voies-inference-code', d);
}

// Parcours d'une tâche d'agent : de la file jusqu'à la fusion par un humain.
{
  const d = new D('Tâche d\'agent : du dépôt de la tâche à la fusion par un humain');
  const B = 1000;
  const F = 1920;
  d.node('dev', B, R1, 'Dev de B : dépose une tâche', { bg: BLUE });
  d.node('queue', B, R2, 'File de tâches', { bg: YELLOW });
  d.node('agent', B, R3, 'Agent : clone, code,\nlance les tests, commit', { bg: GREEN });
  d.node('proofs', B, R4, 'Preuves : sortie des tests,\ncaptures, journal de l\'agent', { bg: YELLOW });
  d.node('codesrv', M, R3, 'Serveur d\'inférence code', { bg: GREEN });
  d.node('main', F, R2, 'Branche principale\n(protégée)', { bg: YELLOW });
  d.node('review', F, R3, 'Dev de B : relit le code\net les preuves', { bg: BLUE });
  d.node('forge', F, R4, 'Forge git : branche agent/*\n+ demande de fusion', { bg: PINK });
  d.arrow('dev', 'queue', { label: 'par SSH' });
  d.arrow('queue', 'agent', { label: 'quand le GPU est libre' });
  d.arrow('agent', 'proofs', { label: 'produit' });
  d.arrow('agent', 'codesrv', { label: 'requêtes' });
  d.arrow('proofs', 'forge', { label: 'push auto, compte robot\nbranche agent/* seulement' });
  d.arrow('forge', 'review', { label: 'notification' });
  d.arrow('review', 'main', { label: 'fusion manuelle' });
  blocked(d, 'agent', 'main', 'refusé par la forge :\nbranche protégée');
  d.zone('VM Linux de dev', ['queue', 'agent', 'proofs']);
  d.zone('HÔTE, en cage', ['codesrv']);
  d.float(80, R4 - 60, [
    'Ce que l\'agent a dans la VM :',
    '  un compte robot par dépôt, droits minimaux',
    '  écriture sur les branches agent/* seulement',
    '  aucun identifiant personnel d\'un dev',
    '',
    'Ce qu\'il n\'a jamais :',
    '  le droit de fusionner ou de publier',
    '  un accès à la zone médicale',
    '',
    'Le pire cas : un agent détourné pousse du',
    'mauvais code sur SA branche. La relecture',
    'humaine est la barrière.',
  ].join('\n'));
  save('tache-d-agent', d);
}

// Cycle de vie des données médicales et livraison du code à sens unique.
{
  const d = new D('Cycle de vie des données : le code entre, rien ne ressort');
  d.node('synth', M, R1, 'Jeu de données synthétique\n(aucun vrai patient)', { bg: YELLOW });
  d.node('devp', M, R2, 'Devs : code du pipeline\ningestion, RAG, entraînement', { bg: GREEN });
  d.node('pkg', M, R3, 'Version relue et étiquetée\n(dépôt git)', { bg: YELLOW });
  d.node('codesrv', M, R4, 'Serveur d\'inférence code\nmodèles publics seulement', { bg: GREEN });
  d.node('corpus', 1160, R1, 'Corpus patients\ndossiers, comptes rendus', { bg: YELLOW });
  d.node('run', 1160, R2, 'Pipeline lancé sur place\npar le médecin ou\nl\'informaticien de A', { bg: GREEN });
  d.node('art', 1160, R3, 'Index RAG + poids affinés\n= données patients', { bg: YELLOW });
  d.node('prat', 1760, R2, 'Médecin (A)', { bg: BLUE });
  d.node('medsrv', 1760, R3, 'Serveur d\'inférence\nmédical', { bg: GREEN });
  d.arrow('synth', 'devp', { label: 'tests' });
  d.arrow('devp', 'pkg', { label: 'commit + relecture' });
  d.arrow('pkg', 'run', { label: 'sens unique :\nle code entre' });
  d.arrow('corpus', 'run', { label: 'lit' });
  d.arrow('run', 'art', { label: 'produit' });
  d.arrow('medsrv', 'art', { label: 'charge' });
  d.arrow('prat', 'medsrv', { label: 'questions' });
  blocked(d, 'run', 'devp', 'rien ne remonte\n(sauf métriques non\nnominatives, à définir)', { shift: [0, -30] });
  blocked(d, 'codesrv', 'art', 'ne peut ni lire\nni charger');
  d.zone('ZONE CODE (devs)', ['synth', 'devp', 'pkg', 'codesrv']);
  d.zone('ZONE MÉDICALE : tout reste sur le volume chiffré', ['corpus', 'run', 'art', 'prat', 'medsrv']);
  d.float(1500, R4, [
    'Pourquoi les poids affinés sont des données patients :',
    '  un modèle entraîné sur des dossiers peut en',
    '  restituer des fragments ; un index vectoriel',
    '  peut être en partie inversé.',
    'Donc : jamais copiés hors du volume chiffré,',
    'jamais chargés par le serveur code.',
  ].join('\n'));
  save('cycle-de-vie-donnees', d);
}

// Preuves : pour chaque frontière, la mesure, le test, la trace.
{
  const d = new D('Preuves : chaque frontière a son test, rejouable par le praticien ou le DPO');
  const rows = [
    ['Réseau : seuls les devs\nenregistrés entrent', 'Appel sans certificat : refusé\nScan de ports externe : rien', 'Journal du proxy\n(qui, quand, combien)'],
    ['Compte de service\nsans aucun droit', 'Lire le volume patients\nsous ce compte : refusé', 'Sortie du test,\nhorodatée'],
    ['Bac à sable du\nserveur d\'inférence code', 'Lire hors du dossier\nmodèles : refusé', 'Journal des refus\ndu bac à sable'],
    ['Volume patients chiffré,\ndémonté hors usage', 'Hors heures : volume absent\nde la liste des volumes montés', 'Relevé automatique\nquotidien'],
    ['Deux serveurs d\'inférence,\ndeux dossiers de modèles', 'Le serveur code ne liste\nque des modèles publics', 'Liste des modèles\nexposés'],
    ['Zone code coupée\ndu LAN et du médical', 'Depuis la zone code : joindre\nle service médical échoue', 'Règles pf chargées\n+ sortie du test'],
  ];
  const n = rows.length;
  for (let i = 0; i < n; i++) {
    const row = rows[i];
    const y = R1 + 80 + i * 180;
    d.node(`m${i}`, 320, y, row[0], { bg: PINK, minW: 380 });
    d.node(`t${i}`, 960, y, row[1], { bg: GREEN, minW: 440 });
    d.node(`p${i}`, 1560, y, row[2], { bg: YELLOW, minW: 320 });
    d.arrow(`m${i}`, `t${i}`);
    d.arrow(`t${i}`, `p${i}`);
  }
  d.float(140, R1, 'MESURE', { fs: 20 });
  d.float(760, R1, 'TEST QUI LA DÉMONTRE', { fs: 20 });
  d.float(1420, R1, 'TRACE CONSERVÉE', { fs: 20 });
  d.float(140, R1 + 80 + n * 180, [
    'Règle : une mesure sans test rejouable ne compte pas comme une mesure.',
    'Les six tests sont regroupés dans un script lancé à l\'installation, après chaque mise à jour de macOS,',
    'et une fois par mois. Les commandes exactes figurent dans analyse-securite.md.',
  ].join('\n'));
  save('preuves', d);
}

// ── Rôles et accès ──────────────────────────────────────────────────────────
// Qui possède quoi, qui détient quelle clé, qui accède à quoi, dans les deux
// scénarios : S1 (données patients sur le Mac) et S2 (analyse seule).

const KEY = '#d0bfff';
const LEGEND_R = [
  'Légende',
  'flèche pleine = accès ou flux autorisé',
  'flèche rouge pointillée = accès refusé,',
  'avec ce qui le refuse',
  'bleu = personne ou entité',
  'vert = programme',
  'jaune = données',
  'rose = point de contrôle',
  'violet = clé',
].join('\n');

// R0 : entités, rôles RGPD et contrats, sans technique.
{
  const d = new D('R0 : qui est qui, et quels contrats (S1 et S2)');
  d.node('dpo', M, R1, 'DPO externe\nconseille et contrôle\naucun accès technique', { bg: BLUE });
  d.node('a', C, R1, 'Cabinet A : le médecin\nresponsable de traitement\npossède le Mac (à confirmer)', { bg: BLUE });
  d.node('c', X, R1, 'Cabinet C (S2 seulement)\nresponsable de traitement\npour ses propres patients', { bg: BLUE });
  d.node('it', M, R2 + 80, 'Informaticien (prestataire externe)\nsous-traitant de A', { bg: BLUE });
  d.node('b', C, R2 + 80, 'Société B : éditeur\nsous-traitant de A\n(et de C en S2)', { bg: BLUE });
  d.node('vps', 760, R4, 'Hébergeur du VPS de B\nsous-traitant ultérieur\n(relais de C, S2 seulement)', { bg: BLUE });
  d.node('scw', 1560, R4, 'Scaleway (Paris)\nsous-traitant ultérieur\nsauvegarde chiffrée', { bg: BLUE });
  d.arrow('a', 'dpo', { label: 'désigne' });
  d.arrow('a', 'it', { label: 'contrat de sous-traitance\n+ clause de secret médical' });
  d.arrow('a', 'b', { label: 'contrat de sous-traitance\n+ annexe sécurité\n(accès distant, durées, journaux)' });
  d.arrow('c', 'b', { label: 'contrat de sous-traitance\n(S2 seulement)' });
  d.arrow('b', 'vps', { label: 'autorisé par écrit\npar A (et C)' });
  d.arrow('b', 'scw', { label: 'autorisé par écrit\npar A' });
  d.float(1900, R2 + 40, [
    'Ce que chaque contrat fixe :',
    '  objet, durée, instructions de A',
    '  confidentialité et secret médical',
    '  sous-traitants ultérieurs autorisés',
    '  notification d\'une violation',
    '  restitution et effacement en fin',
    '  de contrat, droit d\'audit',
    '',
    'Annexe sécurité A ↔ B :',
    '  accès par WireGuard + certificat 4 h',
    '  signé par l\'informaticien',
    '  inactivité coupée à 15 min',
    '  journaux conservés 12 mois',
    '  liste des clés que B ne reçoit pas',
  ].join('\n'));
  save('r0-roles-et-contrats', d);
}

// Colonnes des schémas S1, S2 et admin.
const K1 = 280;
const K2 = 1000;
const K3 = 1720;

// R1 : S1, les données patients vivent sur le Mac.
{
  const d = new D('R1 : S1, les données patients vivent sur le Mac');
  d.node('med', K1, R1, 'Médecin (A)\nutilise le logiciel\n(LAN, ou WireGuard port 443)', { bg: BLUE });
  d.node('it', K2, R1, 'Informaticien de A\nadmin complet', { bg: BLUE });
  d.node('bad', K3, R1, 'Admin B\nadmin de l\'OS, 4 h', { bg: BLUE });
  d.node('web', K1, R2, 'Logiciel web de B\nCaddy HTTPS, login + 2FA', { bg: GREEN });
  d.node('ssh', K2, R2, 'sshd + pf\ncertificat exigé', { bg: PINK });
  d.node('rt', K3, R2, 'Routeur du cabinet (A)\nconcentrateur WireGuard', { bg: PINK });
  d.node('vol', K1, R3, 'Volume patients chiffré\nPostgreSQL + fichiers', { bg: YELLOW });
  d.node('llm', K2, R3, 'Serveur LLM\nlocal, sans Internet', { bg: GREEN });
  d.node('dpo', K3, R3, 'DPO externe', { bg: BLUE });
  d.node('scw', K1, R4, 'Scaleway (Paris)\nne stocke que du chiffré', { bg: BLUE });
  d.arrow('med', 'web', { label: 'HTTPS' });
  d.arrow('web', 'vol', { label: 'lit / écrit' });
  d.arrow('web', 'llm', { label: 'documents\nà analyser' });
  d.arrow('it', 'ssh', { label: 'son certificat' });
  d.arrow('it', 'bad', { label: 'signe un\ncertificat de 4 h' });
  d.arrow('bad', 'rt', { label: 'pair WireGuard' });
  d.arrow('rt', 'ssh', { label: 'port 22 seulement' });
  d.arrow('ssh', 'llm', { label: 'administre :\nOS, modèles' });
  d.arrow('ssh', 'dpo', { label: 'journal des accès' });
  d.arrow('vol', 'scw', { label: 'sauvegarde restic\nchiffrée chez A' });
  blocked(d, 'dpo', 'llm', 'aucun accès technique');
  d.zone('MAC STUDIO, au cabinet A', ['web', 'ssh', 'vol', 'llm']);
  d.node('k1', K2, R4, 'Clé de récupération FileVault\n→ informaticien', { bg: KEY });
  d.node('k2', K3, R4, 'Clé du volume patients\n→ ½ médecin + ½ informaticien\n(bris de glace, à deux)', { bg: KEY });
  d.float(2160, R1, [
    'Deux réglages du volume patients :',
    '  simple : monté au démarrage,',
    '    clé dans le trousseau système',
    '  strict : le médecin le déverrouille',
    '    le matin, il se démonte le soir',
    '',
    'Risque résiduel :',
    '  un admin root (informaticien ou B)',
    '  peut lire un volume monté.',
    '  Couvert par : contrats, certificat',
    '  de 4 h, journal relu par le DPO,',
    '  et, en réglage strict, la nuit.',
    '',
    'Aucune clé chez B, aucune clé',
    'chez Scaleway.',
    '',
    LEGEND_R,
  ].join('\n'));
  save('r1-donnees-sur-le-mac', d);
}

// R2 : S2, le Mac ne fait qu'analyser ; rien n'est écrit sur le disque.
{
  const d = new D('R2 : S2, analyse seule, le document ne vit qu\'en mémoire');
  d.node('pa', M, R1, 'Médecin (A)\nposte du cabinet', { bg: BLUE });
  d.node('pc', X, R1, 'Cabinet C\nson poste', { bg: BLUE });
  d.node('gw', C, R2, 'Passerelle de déchiffrement\nclé privée dans le Secure Enclave', { bg: PINK });
  d.node('vps', X, R2, 'VPS de B (relais)\nne voit que du chiffré', { bg: BLUE });
  d.node('llm', C, R3, 'Serveur LLM, une seule instance\nmodèle de base, une clé d\'API\net un cache par cabinet', { bg: GREEN });
  d.node('disk', M, R3, 'Disque du Mac\naucun document', { bg: YELLOW });
  d.node('bad', X, R3, 'Admin B (ou informaticien)\nadmin de l\'OS', { bg: BLUE });
  d.arrow('pa', 'gw', { label: 'document chiffré (HPKE)\nréponse chiffrée en retour' });
  d.arrow('pc', 'vps', { label: 'HTTPS + certificat client\ndocument chiffré (HPKE)' });
  d.arrow('vps', 'gw', { label: 'relais' });
  d.arrow('gw', 'llm', { label: 'texte en clair, en RAM\nsocket Unix local' });
  blocked(d, 'llm', 'disk', 'rien n\'est écrit :\npas de journal de contenu');
  blocked(d, 'bad', 'llm', 'ne lit pas la RAM\n(SIP actif)');
  d.zone('MAC STUDIO, au cabinet A', ['gw', 'llm', 'disk']);
  d.float(80, R4, [
    'Ce que S2 supprime :',
    '  pas de volume patients, pas de clé de volume,',
    '  pas de sauvegarde de données patients sur le Mac.',
    '  L\'administration est libre pour l\'informaticien et B.',
    '',
    'SIP + runtime renforcé : même root ne peut pas',
    'lire la mémoire de la passerelle ni du LLM.',
    '',
    'Limite : un LLM a besoin du texte en clair.',
    'Il est en RAM pendant les secondes de l\'analyse.',
    '',
    'Risque résiduel : B signe la passerelle et pourrait',
    'déployer une version qui exfiltre. Contre-mesure :',
    'l\'informaticien valide l\'empreinte de chaque version.',
  ].join('\n'));
  d.float(1500, R4, LEGEND_R);
  save('r2-analyse-seule', d);
}

// R3 : qui administre, et comment B obtient (puis perd) son accès.
{
  const d = new D('R3 : accès d\'administration, A reste toujours maître (S1 et S2)');
  d.node('med', K1, R1, 'Médecin (A)\ncompte admin de secours\nmot de passe sous scellé', { bg: BLUE });
  d.node('it', K2, R1, 'Informaticien de A\nadmin complet', { bg: BLUE });
  d.node('bad', K3, R1, 'Admin B\ncompte nominatif + sudo', { bg: BLUE });
  d.node('dpo', 2440, R1, 'DPO externe', { bg: BLUE });
  d.node('ca', K2, R2, 'Autorité de certification SSH\n(chez l\'informaticien)', { bg: KEY });
  d.node('rt', K3, R2, 'Routeur du cabinet\nconcentrateur WireGuard\npropriété de A', { bg: PINK });
  d.node('cons', K1, R3, 'Mac : console sur place', { bg: GREEN });
  d.node('ssh', K3, R3, 'Mac : sshd + pf\ncertificat exigé\ninactivité coupée à 15 min', { bg: PINK });
  d.node('log', 2440, R4, 'Journal des accès\nconservé 12 mois', { bg: YELLOW });
  d.arrow('med', 'cons', { label: 'sur place,\nen dernier recours' });
  d.arrow('it', 'ca', { label: 'détient, signe' });
  d.arrow('bad', 'ca', { label: 'demande, reçoit\nun certificat de 4 h\n(24 h si planifié)' });
  d.arrow('bad', 'rt', { label: 'pair WireGuard' });
  d.arrow('rt', 'ssh', { label: 'port 22 seulement' });
  d.arrow('ssh', 'log', { label: 'chaque session' });
  d.arrow('log', 'dpo', { label: 'relit' });
  d.float(K1 - 200, R4, [
    'Couper B à tout moment : retirer son pair',
    'du routeur (une minute), ou ne plus signer.',
    'Un certificat expiré ne se prolonge pas.',
    '',
    'B ne reçoit jamais : la clé FileVault,',
    'la clé du volume patients, la clé des',
    'sauvegardes, l\'autorité de certification,',
    'l\'administration du routeur.',
  ].join('\n'));
  d.float(1300, R4, LEGEND_R);
  save('r3-acces-admin', d);
}

// R4 : qui a accès à quoi, et à quoi il n'a jamais accès.
{
  const d = new D('R4 : qui a accès à quoi, et à quoi jamais');
  const rows = [
    ['Médecin (A)', 'logiciel, dossiers, LLM\nadmin de secours sur place', 'LLM par la passerelle\nadmin de secours sur place', 'les documents de C'],
    ['Informaticien\n(externe, A)', 'admin complet, VPN, autorité\nde certification, sauvegardes\n½ clé du volume (à deux)', 'admin complet, VPN,\nautorité de certification', 'la clé du volume seul\n(sa ½ ne suffit pas)'],
    ['Admin B', 'OS, logiciel, modèles\npar certificat de 4 h', 'OS, passerelle, modèles\npar certificat de 4 h', 'clé FileVault, clé du volume,\nclé des sauvegardes, autorité\nde certification, routeur'],
    ['Devs de B', 'zone code seulement', 'zone code seulement', 'la zone médicale,\nquoi qu\'il arrive'],
    ['DPO externe', 'journal des accès', 'journal des accès', 'la machine, les données'],
    ['Cabinet C', '(pas concerné)', 'l\'API d\'analyse,\nses propres documents', 'le Mac, les données de A'],
    ['Scaleway', 'sauvegardes chiffrées', '(pas concerné)', 'toute clé, tout contenu\nen clair'],
  ];
  const n = rows.length;
  for (let i = 0; i < n; i++) {
    const row = rows[i];
    const y = R1 + 80 + i * 180;
    d.node(`r${i}`, 260, y, row[0], { bg: BLUE, minW: 300 });
    d.node(`a${i}`, 800, y, row[1], { bg: GREEN, minW: 440 });
    d.node(`b${i}`, 1380, y, row[2], { bg: GREEN, minW: 440 });
    d.node(`c${i}`, 1980, y, row[3], { bg: PINK, minW: 460 });
  }
  d.float(140, R1, 'RÔLE', { fs: 20 });
  d.float(600, R1, 'S1 : A ACCÈS À', { fs: 20 });
  d.float(1180, R1, 'S2 : A ACCÈS À', { fs: 20 });
  d.float(1780, R1, 'N\'A JAMAIS ACCÈS À', { fs: 20 });
  save('r4-qui-accede-a-quoi', d);
}
