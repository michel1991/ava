# Contrôle véhicule

Application web libre (licence MIT) pour contrôler l'état d'un véhicule de location à chaque inspection.
On photographie toujours les mêmes zones (avant, côtés, arrière, intérieur, compteur). L'IA repère les
dégâts sur la carrosserie et signale en rouge ceux qui n'étaient pas là au contrôle précédent.

- Fonctionne sur Android, iPhone et ordinateur, dans le navigateur. S'installe sur l'écran d'accueil comme une appli.
- Plusieurs comptes, avec des droits que l'administrateur règle lui-même.
- Gratuit : hébergement Cloudflare Workers, données sur Supabase (offre gratuite), IA exécutée sur le téléphone.

## Version 2 : recettes, chauffeurs, incidents et droits

1. Le **superviseur** reçoit l'argent, saisit le montant et le photographie. Le chauffeur coche « Lu et approuvé » et signe
   sur le téléphone du superviseur. La recette est **envoyée**.
2. Le **trésorier** compte l'argent, le photographie et confirme. La recette est **réceptionnée**. Le commentaire est
   facultatif, sauf si le montant compté est différent.
3. Le **chauffeur** voit ses recettes et déclare ses incidents (panne, accident, dégât, autre). Le chauffeur, le superviseur et le
   trésorier les suivent ensemble, avec des notes, et l'un d'eux les résout.
4. L'**administrateur** voit tout. Il coche ce que chaque rôle peut faire, crée d'autres rôles et gère les comptes.

Une règle ne se règle pas : la personne qui envoie une recette ne peut jamais la réceptionner elle-même. Une recette
réceptionnée ne se modifie plus : seule une troisième personne peut l'annuler, avec un motif. Chaque action est gardée dans un journal.

Par défaut l'administrateur consulte, mais n'envoie pas et ne réceptionne pas. Il peut se donner ces droits dans **Admin > Rôles et droits**.

**À faire.** Cette page montre à chacun ce qui l'attend : recette à réceptionner, recette en retard de plus de 24 h, écart de montant,
incident à traiter. Le menu affiche leur nombre, mis à jour à l'ouverture, au retour sur l'appli, et toutes les
5 minutes à l'écran (réglage `TASKS_REFRESH_MINUTES` de `config.js`, `0` pour couper). Le contenu suit les droits du compte :
la règle est dans `src/modules/tasks/domain/tasks.js`.

**Journal.** **Admin > Journal** montre qui a supprimé une fiche, et qui a changé un rôle, un droit ou un compte. La base l'écrit
elle-même et personne ne peut le modifier depuis l'application. Chaque ligne est gardée un an. Pour suivre une autre table, une
instruction SQL suffit : voir [supabase/updates/LISEZMOI.md](supabase/updates/LISEZMOI.md).

**Erreurs de code.** Toute erreur imprévue, sur un téléphone ou sur le serveur, arrive dans **Admin > Erreurs** avec le fichier et
la ligne d'origine, la page, le compte et la version. Sans réseau, elle est gardée puis envoyée au retour de la connexion.

## Ce qui la rend simple

| Brique | Rôle | Pourquoi |
|---|---|---|
| React + Vite + Tailwind | L'interface | Un seul dossier `src/`, pas de bibliothèque de routage ni de gestion d'état |
| Supabase | Comptes, base de données, photos | Quelques fichiers SQL et une petite fonction serveur (`supabase/`) |
| ONNX Runtime Web + modèle YOLO | Détection des dégâts | Tourne dans le navigateur : pas de serveur IA, pas de coût par photo |
| Service worker de 20 lignes | Appli installable, message clair quand il n'y a pas de réseau | Pas de plugin |

Deux idées font la qualité de la comparaison :

1. **Le calque fantôme.** Quand on prend une photo, celle du contrôle précédent s'affiche en transparence sur la caméra.
   On se place pour que les deux se superposent. Les photos d'une zone sont donc prises du même point à chaque fois.
2. **Nouveau ou déjà connu ?** Grâce au calque, un dégât déjà vu réapparaît au même endroit. L'appli compare chaque
   dégât détecté avec ceux du contrôle précédent dans la même zone : même type et même position = « connu »,
   sinon « nouveau ». Le premier contrôle sert de référence.

Les photos sont réduites à 1280 px (80 à 300 Ko, 170 Ko en moyenne) avant l'envoi : moins de données mobiles, et le stockage
gratuit de Supabase (1 Go) contient environ 5 000 photos, soit plus de 800 contrôles complets.

## Essayer tout de suite (mode démo)

Sans aucune configuration, l'appli démarre en **mode démo** : tout reste dans le navigateur, sans compte.

```bash
npm install
npm run dev
```

Ouvrez l'adresse affichée, en général `http://localhost:5173`. Pas de mot de passe : la liste **Se mettre à la place de**, en haut, change d'utilisateur.

Une page de connexion s'affiche à la place ? Supabase est configuré. Dans `public/config.js`, `SUPABASE_URL` et `SUPABASE_ANON_KEY` doivent
rester en commentaire ; si un fichier `.env` existe, renommez-le.

**Vous découvrez le projet ?** Le [guide du développeur](GUIDE-DEVELOPPEUR.md) explique tout, de l'installation à la première pull request.

**Vous faites ou suivez des contrôles ?** [Repérer les dégâts automatiquement](docs/utilisation/detection-des-degats.md) explique la détection, avec des images.

**Comment ça marche, et pourquoi ?** [docs/FONCTIONNEMENT.md](docs/FONCTIONNEMENT.md) explique chaque fonctionnalité, et
[docs/decisions/](docs/decisions/README.md) garde la raison des choix importants.

## Déployer

| Environnement | Guide |
|---|---|
| Local, sur votre cluster kubeadm, avec Supabase dans le cluster | [deploy/DEPLOIEMENT-KUBERNETES.md](deploy/DEPLOIEMENT-KUBERNETES.md) |
| Le même cluster, au quotidien : nouvelle version, peu de mémoire, arrêt, retour arrière | [deploy/EXPLOITATION-KUBERNETES.md](deploy/EXPLOITATION-KUBERNETES.md) |
| Production, sur Cloudflare Workers et Supabase en ligne | [deploy/DEPLOIEMENT-CLOUDFLARE.md](deploy/DEPLOIEMENT-CLOUDFLARE.md) |

Les deux guides expliquent aussi le retour à la version 1. Aucune donnée n'est supprimée dans ce cas.

Pour publier une version, relancer une mise en ligne qui a échoué ou comprendre les fichiers de `.github/workflows/` : [deploy/WORKFLOWS.md](deploy/WORKFLOWS.md).

### Installer sur les téléphones

Ouvrez l'adresse du site, connectez-vous, puis :
- **Android (Chrome)** : menu ⋮ > **Ajouter à l'écran d'accueil**.
- **iPhone (Safari)** : bouton Partager > **Sur l'écran d'accueil**.

## Le modèle IA

L'appli est livrée avec un modèle libre (YOLO11 nano, licence Apache-2.0) qui reconnaît 14 types de dégâts :
pare-brise, phares, feux, rétroviseurs, bas de caisse et bosses sur la carrosserie. Il ne repère pas les simples rayures.
Détails dans `public/models/LISEZMOI.md`. Sans fichiers de modèle, tout fonctionne quand même :
la comparaison se fait à l'œil (photos avant / après côte à côte).

Pour le remplacer par un meilleur modèle YOLOv8 ou YOLO11 (`.pt`), par exemple un modèle qui repère aussi les rayures :


```bash
pip install ultralytics onnx onnxslim
python scripts/export_model.py chemin/vers/best.pt
npm run build
```

L'IA (environ 9 Mo avec le modèle fourni) est téléchargée une seule fois par téléphone, quand la personne le demande dans **Nouveau contrôle**.
Vérifiez la licence du modèle que vous utilisez, et sa précision sur vos propres véhicules : l'IA aide à repérer,
la décision reste humaine (les photos avant / après sont toujours affichées).

## Organisation du code

Le code et les tables sont en anglais. Les nouveaux modules suivent l'architecture hexagonale :

```
src/modules/
  remittances/
    domain/                 règles métier pures : montant, statuts, transitions
    application/            cas d'usage (envoyer, réceptionner, annuler) et ports
    adapters/               Supabase
    ui/                     écrans
  access/                   rôles, droits, comptes
  tasks/                    page « À faire » : qui doit agir sur quoi
  drivers/  incidents/  monitoring/   chauffeurs, incidents, journal des erreurs
  activity/                 journal : suppressions, changements des droits
  backend/                  choix de l'adaptateur : Supabase, ou mode démo dans le navigateur
  shared/                   noms de la base, requêtes, erreurs, HTTP, composants communs
src/App.jsx                 navigation selon les droits du compte
src/components/  src/lib/   version 1 : véhicules, contrôles, caméra, IA
supabase/
  schema.sql                tables de la version 1, une seule fois
  remittances.sql           tables, droits et règles de la version 2 (peut être relancé)
  updates/                  changements suivants de la base, un fichier par changement
  remittances.rollback.sql  retour aux règles de la version 1, sans rien supprimer
  functions/api/            fonction serveur : relie HTTP aux cas d'usage
deploy/                     guides et fichiers YAML Kubernetes
docs/                       guide d'utilisation, fonctionnement de chaque fonctionnalité, décisions d'architecture
tests/                      règles métier, architecture, HTTP, installation complète
```

Un test (`tests/architecture.test.js`) échoue si le domaine importe React, Supabase ou un écran.

### Noms des tables et des colonnes

`src/modules/shared/schema.js` est le seul fichier qui connaît les noms de la base. Le reste du code écrit `fullName` ; la colonne est
alors `full_name`, sans avoir à l'écrire. Toutes les requêtes passent par `src/modules/shared/database.js`.

- **Ajouter une colonne** : le script SQL, puis son nom dans la liste de sa table.
- **Renommer une colonne** : le script SQL, puis une ligne, par exemple `table('drivers', [...], { fullName: 'names' })`. Les écrans ne changent pas.
- **Nom oublié ou mal écrit** : `tests/database.test.js` échoue et donne le fichier et la ligne.

Les fonctions et les règles des fichiers SQL écrivent aussi les noms des colonnes : elles sont à corriger dans le même script.

```bash
npm test                    # quelques secondes, sans installation
npm run test:database       # démarre un Supabase temporaire et y teste tout (Docker nécessaire). Lancé aussi sur les pull requests
npm run test:stack          # contre une vraie installation d'essai, jamais la production (voir tests/integration/stack.mjs)
npm run build               # dist/ (site) et dist-functions/ (fonction serveur : dashboard/ pour Supabase en ligne, api/ pour Kubernetes)
```

## Contribuer

Le début du message de commit (`fix:`, `feat:`, `feat!:`...) décide du numéro de version : voir [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

MIT : vous pouvez utiliser, modifier et redistribuer ce code librement.
