# Déployer sur votre cluster kubeadm

Tout est dans `deploy/k8s/` : des fichiers YAML, sans script. Le cluster contient l'application **et** Supabase
(base PostgreSQL, comptes, API, fichiers, fonction serveur). Rien n'est envoyé dans le cloud.

Une fois l'application installée, suivez [EXPLOITATION-KUBERNETES.md](EXPLOITATION-KUBERNETES.md) : nouvelle version, fonction modifiée, arrêt,
redémarrage, retour arrière, dans l'ordre et même avec peu de mémoire.

## 1. À faire une seule fois, avant le premier déploiement

**a. Choisir le nœud qui garde les données.** Les volumes sont des dossiers de ce nœud (kubeadm n'installe pas de StorageClass).

```bash
kubectl get nodes
kubectl label node <nom-du-noeud> vehicle-control/data=true
```

N'étiquetez qu'un seul nœud. Les services réservent 672 Mi de mémoire au total. La compilation en réserve 320 de plus,
seulement pendant qu'elle tourne.

| Fichier | Mémoire (réservation = maximum) | Consommation mesurée |
|---|---|---|
| `10-db.yaml` (PostgreSQL) | 256 Mi | 110 à 170 Mi |
| `13-storage.yaml` (photos) | 128 Mi | 95 à 118 Mi. Mettez 192 Mi si le pod redémarre |
| `14-functions.yaml` (fonction serveur) | 128 Mi | 45 à 115 Mi. Mettez 192 Mi si le pod redémarre |
| `11-auth.yaml` (connexion) | 64 Mi | environ 12 Mi |
| `12-rest.yaml` (accès aux données) | 64 Mi | environ 28 Mi |
| `30-web.yaml` (site) | 32 Mi | environ 5 Mi |
| `20-build-job.yaml` (compilation) | 320 Mi réservés, sans maximum | fonctionne avec 320 Mi |

Les tailles de `01-volumes.yaml` sont aussi des minimums (50 à 300 Mi). Ce sont des dossiers du nœud : ils peuvent dépasser
ces tailles tant que le disque a de la place.

**b. Copier le projet sur ce nœud**, dans `/srv/vehicle-control` (le fichier `/srv/vehicle-control/package.json` doit exister).

**c. Préparer `deploy/k8s/02-secrets.yaml`** : mots de passe, clés et certificat. Il n'est pas dans Git.
- Vous l'avez déjà, par exemple dans un zip reçu : gardez-le, changez seulement `ADMIN_EMAIL` et `ADMIN_PASSWORD`.
- Vous ne l'avez pas : fabriquez-le avec [l'étape 8](#8-fabriquer-02-secretsyaml).

Ne changez plus rien dedans après le premier déploiement, gardez-en une copie en lieu sûr et ne le publiez pas.

## 2. Déployer

**Machine modeste ?** Installez les services un par un, sans compiler dans le cluster :
[EXPLOITATION-KUBERNETES.md, partie 3](EXPLOITATION-KUBERNETES.md#3-première-mise-en-ligne).

Sinon, depuis le dossier du projet :

```bash
kubectl apply -f deploy/k8s/
kubectl -n vehicle-control get pods -w
```

C'est prêt quand `build` et `migrate` sont `Completed` et que les autres pods sont `1/1 Running`. Comptez quelques minutes,
surtout pour télécharger les images.

**Normal au premier démarrage :** `auth`, `storage` et `functions` redémarrent quelques fois tant que la base et la
compilation ne sont pas terminées.

| Adresse | Usage |
|---|---|
| `https://<IP-du-noeud>:30444` | À utiliser sur téléphone. Le certificat est auto-signé : acceptez l'avertissement une fois |
| `http://<IP-du-noeud>:30081` | Plus simple, mais le navigateur bloque la caméra en direct. « Choisir une photo » reste possible |

Connectez-vous avec `ADMIN_EMAIL` et `ADMIN_PASSWORD`, puis créez les autres comptes dans **Admin > Comptes**.

## 3. Points particuliers

- **Internet** est nécessaire pour télécharger les images et les paquets npm de la compilation. L'application n'en a plus besoin ensuite.
- **Pare-feu** : ouvrez les ports 30081 et 30444 du nœud.
- **La version 1 n'est pas touchée.** Elle utilise l'espace `controle-vehicule` et le port 30080. Les deux peuvent tourner ensemble.
- **La base locale est neuve.** Les données d'un projet Supabase en ligne ne sont pas copiées dedans.
- **Isolation réseau** : `31-network-policy.yaml` n'a d'effet qu'avec un plugin réseau qui la gère, comme Calico ou Cilium. Flannel seul l'ignore.
- **Cluster à un seul nœud** : les pods acceptent déjà de tourner sur le nœud « control-plane ».

## 4. Si quelque chose bloque

| Symptôme | Cause et solution |
|---|---|
| Pods `Pending` | Nœud non étiqueté (étape 1a). `kubectl -n vehicle-control describe pod <pod>` donne la raison |
| `build` reste `ContainerCreating` | `/srv/vehicle-control` n'existe pas sur le nœud étiqueté |
| `build` en `Error` | `kubectl -n vehicle-control logs job/build` : le plus souvent, pas d'accès Internet |
| `migrate` en `Error` | `kubectl -n vehicle-control logs job/migrate --all-containers`. « Missing privileges » nomme le droit qui manque |
| `functions` reste `Init:0/1` | Il attend la version compilée. [Chargez-la](EXPLOITATION-KUBERNETES.md#étape-5-charger-la-version) : il démarre ensuite seul |
| `storage` reste `0/1 Running` | Normal pendant plusieurs minutes sur une machine lente. Au-delà de 20 minutes : `kubectl -n vehicle-control logs deployment/storage` |
| `web` ou `functions` jamais prêts | La compilation n'est pas terminée, ou `RELEASE` désigne une version absente |
| Une erreur dans l'application | **Admin > Erreurs** : message, fichier et ligne d'origine, compte et version concernés |

## 5. Mettre à jour, revenir en arrière

**Gardez votre propre `deploy/k8s/02-secrets.yaml`** : ne le remplacez pas par celui d'un nouveau zip, il contient le mot de passe de votre base.

**Nouvelle version, fonction modifiée, nouveau script SQL, peu de mémoire :** suivez [EXPLOITATION-KUBERNETES.md](EXPLOITATION-KUBERNETES.md#1-compiler-lancer-vérifier).
Le numéro `RELEASE` est écrit par Release Please : ne le changez pas à la main.

**Si vous avez installé une version avec des volumes plus grands** (1 à 20 Gi), Kubernetes refuse de les réduire
(« field can not be less than status.capacity »). Supprimez puis réappliquez, avec votre propre `02-secrets.yaml`.
Les données restent dans `/var/lib/vehicle-control` sur le nœud et sont reprises :

```bash
kubectl -n vehicle-control create job backup-now --from=cronjob/backup     # par prudence, attendez « Completed »
kubectl delete -f deploy/k8s/
kubectl apply -f deploy/k8s/
```

**Retour arrière, du plus léger au plus complet :**

1. **Masquer le nouveau module.** Mettez `remittances: false` dans `03-configmap-app.yaml`, puis `kubectl apply -f` ce fichier.
   Les écrans de la version 1 reviennent en une minute environ, au rechargement de la page.
2. **Resservir une version précédente.** Les commandes sont dans [EXPLOITATION-KUBERNETES.md](EXPLOITATION-KUBERNETES.md#5-retour-arrière).
3. **Revenir aux règles d'accès de la version 1 dans la base.** Rien n'est supprimé :
   ```bash
   kubectl -n vehicle-control exec -i db-0 -c postgres -- psql -U postgres -h localhost -d postgres -v ON_ERROR_STOP=1 < supabase/remittances.rollback.sql
   ```
   Pour remettre la version 2 : `kubectl -n vehicle-control delete job migrate`, puis `kubectl apply -f deploy/k8s/21-migrate-job.yaml`.

## 6. Sauvegarder et restaurer

Une sauvegarde de la base et des photos se fait chaque nuit à 02:00 UTC. Elle est gardée 14 jours dans
`/var/lib/vehicle-control/backups` sur le nœud. **Copiez ce dossier ailleurs régulièrement** : il est sur le même disque que la base.

Sauvegarde immédiate : [étape 3 du guide](EXPLOITATION-KUBERNETES.md#étape-3-sauvegarder).

Les commandes suivantes se lancent là où `kubectl` fonctionne, à la racine du projet. Tout se décompresse dans un conteneur : vous n'avez ni `tar` à installer, ni session
à ouvrir sur le nœud. Ouvrez d'abord l'accès aux sauvegardes et choisissez-en une :

```bash
kubectl apply -f deploy/chargement/load-pod.yaml
kubectl -n vehicle-control wait --for=condition=Ready pod/load --timeout=300s
kubectl -n vehicle-control exec load -- ls /load/backups

B=20261227-020000        # la sauvegarde choisie, sans extension
```

**Copier une sauvegarde sur votre machine :**

```bash
kubectl -n vehicle-control exec load -- cat /load/backups/$B.dump > $B.dump
kubectl -n vehicle-control exec load -- cat /load/backups/$B.files.tgz > $B.files.tgz
kubectl -n vehicle-control delete pod load
```

**Restaurer. Cela remplace les données actuelles** : faites donc d'abord une sauvegarde immédiate. Collez tout le bloc, parenthèses comprises :
il s'arrête à la première erreur.

```bash
(
set -e -o pipefail
kubectl -n vehicle-control exec load -- ls /load/backups/$B.dump /load/backups/$B.files.tgz
kubectl -n vehicle-control scale deployment auth rest storage functions --replicas=0
kubectl -n vehicle-control wait --for=delete pod -l 'app in (auth,rest,storage,functions)' --timeout=3m
kubectl -n vehicle-control exec load -- cat /load/backups/$B.dump | kubectl -n vehicle-control exec -i db-0 -c postgres -- \
  pg_restore -U supabase_admin -h localhost -d postgres --clean --if-exists --single-transaction
kubectl -n vehicle-control exec load -- tar xzf /load/backups/$B.files.tgz -C /load/files
# Obligatoire : la restauration rouvre des droits trop larges, « migrate » remet les droits exacts.
kubectl -n vehicle-control scale deployment auth rest storage functions --replicas=1
kubectl -n vehicle-control delete job migrate --ignore-not-found
kubectl apply -f deploy/k8s/21-migrate-job.yaml
kubectl -n vehicle-control wait --for=condition=complete job/migrate --timeout=20m
kubectl -n vehicle-control delete pod load
echo "Restauration terminée"
)
```

## 7. Tout supprimer

`kubectl delete -f deploy/k8s/` retire l'application. Les données restent dans `/var/lib/vehicle-control` et sont
reprises au déploiement suivant, avec le même `02-secrets.yaml`.

## 8. Fabriquer `02-secrets.yaml`

**Avant le premier déploiement seulement**, sur une machine avec Node.js, `openssl` et `kubectl`. Le modèle est
[modeles/02-secrets.exemple.yaml](modeles/02-secrets.exemple.yaml). À la racine du projet :

1. Créez le fichier avec des mots de passe et des clés tirés au hasard. La commande refuse d'écraser un fichier existant :
   ```bash
   node -e '
   const c = require("crypto"), f = require("fs"), b = (x) => Buffer.from(x).toString("base64url"), s = c.randomBytes(32).toString("hex"), n = Math.floor(Date.now() / 1000)
   const jwt = (role) => { const t = b(JSON.stringify({ alg: "HS256", typ: "JWT" })) + "." + b(JSON.stringify({ role, iss: "supabase", iat: n, exp: n + 315360000 })); return t + "." + c.createHmac("sha256", s).update(t).digest("base64url") }
   const v = { POSTGRES_PASSWORD: c.randomBytes(24).toString("hex"), JWT_SECRET: s, ANON_KEY: jwt("anon"), SERVICE_ROLE_KEY: jwt("service_role"), ADMIN_PASSWORD: c.randomBytes(8).toString("hex") }
   f.writeFileSync("deploy/k8s/02-secrets.yaml", f.readFileSync("deploy/modeles/02-secrets.exemple.yaml", "utf8").replace(/"__(\w+)__"/g, (_, k) => JSON.stringify(v[k])), { flag: "wx", mode: 0o600 })'
   ```
2. Ajoutez le certificat HTTPS, avec l'adresse de votre nœud :
   ```bash
   openssl req -x509 -newkey rsa:2048 -nodes -days 825 -subj "/CN=vehicle-control" -addext "subjectAltName=IP:<IP-du-noeud>" -keyout tls.key -out tls.crt
   kubectl -n vehicle-control create secret tls web-tls --cert=tls.crt --key=tls.key --dry-run=client -o yaml >> deploy/k8s/02-secrets.yaml
   rm tls.key tls.crt
   ```
3. Ouvrez `deploy/k8s/02-secrets.yaml` et choisissez `ADMIN_EMAIL` et `ADMIN_PASSWORD`. Gardez une copie du fichier en lieu sûr.

**Renouveler le certificat** (il dure 825 jours) : relancez la commande `openssl` ci-dessus, puis :

```bash
kubectl -n vehicle-control create secret tls web-tls --cert=tls.crt --key=tls.key --dry-run=client -o yaml
```

Collez le résultat à la place du second Secret du fichier, appliquez le fichier, puis lancez `kubectl -n vehicle-control rollout restart deployment/web`.

**Fichier perdu, mais l'application tourne encore :** n'en fabriquez pas un nouveau. Récupérez les valeurs, encodées en base64 :
`kubectl -n vehicle-control get secret supabase web-tls -o yaml`.
