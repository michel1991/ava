# Contrôle véhicule

Application web libre (licence MIT) pour contrôler l'état d'un véhicule de location à chaque inspection.
On photographie toujours les mêmes zones (avant, côtés, arrière, intérieur, compteur). L'IA repère les
dégâts sur la carrosserie et signale en rouge ceux qui n'étaient pas là au contrôle précédent.

- Fonctionne sur Android, iPhone et ordinateur, dans le navigateur. S'installe sur l'écran d'accueil comme une appli.
- Plusieurs comptes (vous, votre collaborateur) qui voient les mêmes véhicules et le même historique.
- Gratuit : hébergement Netlify ou Vercel, données sur Supabase (offre gratuite), IA exécutée sur le téléphone.

## Ce qui la rend simple

| Brique | Rôle | Pourquoi |
|---|---|---|
| React + Vite + Tailwind | L'interface | Un seul dossier `src/`, 10 fichiers, pas de bibliothèque de routage ni de gestion d'état |
| Supabase | Comptes, base de données, photos | Pas de serveur à écrire : un seul fichier SQL (`supabase/schema.sql`) |
| ONNX Runtime Web + modèle YOLO | Détection des dégâts | Tourne dans le navigateur : pas de serveur IA, pas de coût par photo |
| Service worker de 30 lignes | Appli installable, ouverture même avec un réseau faible | Pas de plugin |

Deux idées font la qualité de la comparaison :

1. **Le calque fantôme.** Quand on prend une photo, celle du contrôle précédent s'affiche en transparence sur la caméra.
   On se place pour que les deux se superposent. Les photos d'une zone sont donc prises du même point à chaque fois.
2. **Nouveau ou déjà connu ?** Grâce au calque, un dégât déjà vu réapparaît au même endroit. L'appli compare chaque
   dégât détecté avec ceux du contrôle précédent dans la même zone : même type et même position = « connu »,
   sinon « nouveau ». Le premier contrôle sert de référence.

Les photos sont réduites à 1600 px (environ 250 Ko) avant l'envoi : moins de données mobiles, et le stockage
gratuit de Supabase (1 Go) contient environ 4 000 photos, soit plus de 600 contrôles complets.

## Essayer tout de suite (mode démo)

Sans aucune configuration, l'appli démarre en **mode démo** : tout reste dans le navigateur, sans compte.

```bash
npm install
npm run dev
```

## Mise en ligne (environ 15 minutes, une seule fois)

### 1. Créer la base Supabase (gratuit)

1. Créez un compte sur [supabase.com](https://supabase.com) puis **New project** (région la plus proche : Europe, par exemple).
2. Ouvrez **SQL Editor > New query**, collez le contenu de `supabase/schema.sql`, cliquez **Run**.
3. **Authentication > Sign In / Providers > Email** : désactivez **Allow new users to sign up**.
   Ainsi, personne d'autre que vous ne peut créer de compte.
4. **Authentication > Users > Add user > Create new user** : créez votre compte puis celui de votre collaborateur
   (e-mail + mot de passe, cochez **Auto Confirm User**).
5. **Project Settings > API** : notez la **Project URL** et la clé **anon public**.

### 2. Publier le site (gratuit)

**Netlify, le plus simple :**

1. Sur votre ordinateur : copiez `.env.example` en `.env`, collez-y l'URL et la clé, puis lancez `npm install` et `npm run build`.
2. Allez sur [app.netlify.com/drop](https://app.netlify.com/drop) et glissez-y le dossier `dist`.
3. Netlify vous donne une adresse en `https://…netlify.app`. C'est votre appli.

**Ou avec GitHub (mises à jour automatiques) :** mettez ce dossier sur GitHub, puis importez-le dans Netlify ou Vercel.
Réglages : commande `npm run build`, dossier `dist`, et ajoutez les variables `VITE_SUPABASE_URL` et
`VITE_SUPABASE_ANON_KEY` dans les paramètres du site.

La clé « anon » n'est pas secrète : elle est faite pour être dans le site. La sécurité vient des règles du fichier SQL,
qui n'ouvrent les données qu'aux personnes connectées.

### 3. Installer sur les téléphones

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

Le modèle (6 à 25 Mo selon la taille) est téléchargé une seule fois par téléphone, puis gardé en cache.
Vérifiez la licence du modèle que vous utilisez, et sa précision sur vos propres véhicules : l'IA aide à repérer,
la décision reste humaine (les photos avant / après sont toujours affichées).

## Organisation du code

```
src/
  App.jsx                   navigation (#/, #/v/<id>, #/v/<id>/nouveau, #/i/<id>) et en-tête
  lib/store.js              accès aux données : Supabase, ou mode démo dans le navigateur
  lib/detect.js             IA : chargement du modèle, détection, « nouveau ou connu ? »
  lib/image.js              réduction des photos, formats de date
  lib/zones.js              les 6 zones photographiées (à modifier ici si besoin)
  components/
    Login.jsx               connexion
    Vehicles.jsx            liste des véhicules, ajout
    VehicleView.jsx         fiche véhicule, historique
    NewInspection.jsx       nouveau contrôle : photos, détection, enregistrement
    Camera.jsx              caméra avec calque fantôme
    InspectionView.jsx      résultat : schéma, photos avant / après, dégâts
    ui.jsx                  schéma de la voiture, badges, photo avec cadres
supabase/schema.sql         tables, règles d'accès, stockage des photos
scripts/export_model.py     conversion d'un modèle YOLO pour l'appli
public/                     icônes, manifeste PWA, service worker, modèle IA
```

## Licence

MIT : vous pouvez utiliser, modifier et redistribuer ce code librement.

## Déployer sur un Kubernetes local (minikube, kind, k3s, Docker Desktop)

Aucune image à construire : on utilise les images officielles `node` et `nginx`, des volumes et des ConfigMaps.
Tout est dans `deploy/k8s/`.

```
 votre dossier ──(volume source, lecture seule)──> pod Node : npm ci + npm run build
                                                          │
                                                   (volume site)
                                                          ▼
 nginx.conf + config.js ──(ConfigMaps)──────────> pod Nginx ──> Service :30080
```

| Fichier | Rôle |
|---|---|
| `namespace.yaml` | Espace `controle-vehicule` |
| `volumes.yaml` | Volume « source » (le dossier du projet) et volume « site » (le résultat compilé, dans `/data/controle-site` sur le nœud), déclarés à la main : aucune StorageClass requise |
| `build-job.yaml` | Pod Node (Job) : compile le code et dépose le site dans le volume |
| `nginx.yaml` | Pod Nginx : sert le volume ; sa config et celle de l'appli sont montées depuis des ConfigMaps |
| `nginx.conf` | Configuration Nginx, devenue la ConfigMap `controle-nginx` |
| `config.js` | Adresse et clé Supabase (vides = mode démo), devenue la ConfigMap `controle-config` |
| `service.yaml` | Accès sur le port 30080 du nœud (NodePort) |
| `ingress.yaml` | Facultatif : accès par `http://controle.local` |
| `kustomization.yaml` | Assemble le tout et fabrique les deux ConfigMaps à partir des fichiers |

### 1. Rendre le dossier du projet visible du cluster

Dans `volumes.yaml`, le chemin est `/src/inspection-vehicule`.

- **minikube** : laissez tourner dans un terminal `minikube mount "$PWD":/src/inspection-vehicule`.
- **kind** : créez le cluster avec ce montage :
  ```yaml
  kind: Cluster
  apiVersion: kind.x-k8s.io/v1alpha4
  nodes:
    - role: control-plane
      extraMounts:
        - hostPath: /chemin/vers/inspection-vehicule
          containerPath: /src/inspection-vehicule
  ```
- **k3s, Docker Desktop** : remplacez `/src/inspection-vehicule` par le chemin réel du dossier dans `volumes.yaml`.

### 2. Déployer

```bash
# Renseignez Supabase dans deploy/k8s/config.js (ou laissez vide pour le mode démo)
kubectl apply -k deploy/k8s
kubectl -n controle-vehicule logs -f job/controle-build     # compilation (environ 1 minute)
kubectl -n controle-vehicule get pods                       # Nginx passe « Ready » une fois le site déposé
kubectl -n controle-vehicule port-forward svc/controle-web 8080:80   # puis http://localhost:8080
```

### Au quotidien

- **Changer Supabase ou Nginx** : modifiez `config.js` ou `nginx.conf`, puis `kubectl apply -k deploy/k8s`.
  Les ConfigMaps changent de nom à chaque modification, donc le pod Nginx redémarre tout seul.
- **Après une modification du code** : relancez la compilation, Nginx sert le nouveau site sans redémarrer.
  ```bash
  kubectl -n controle-vehicule delete job controle-build && kubectl apply -k deploy/k8s
  ```

**Caméra sur téléphone :** les navigateurs n'autorisent la caméra en direct qu'en HTTPS (ou sur `localhost`).
Sur le réseau local en HTTP, le bouton « Choisir une photo » reste disponible et ouvre l'appareil photo du téléphone,
mais sans le calque fantôme. Pour l'avoir, servez l'appli en HTTPS (Ingress avec certificat, ou un tunnel).

**Supabase** reste dans le cloud (offre gratuite) : le cluster ne sert que le site.
