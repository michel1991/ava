# Notifications sur téléphone

Quatre événements préviennent les personnes concernées, même application fermée : recette à réceptionner, écart de montant, incident déclaré, incident
résolu. Les destinataires sont ceux de la page « À faire » (`src/modules/tasks/domain/tasks.js`).

**Tant que les étapes ci-dessous ne sont pas faites, rien ne change** : l'encart « Activer les notifications » ne s'affiche pas.

## Comment ça marche

1. Une recette ou un incident est enregistré. Dans la même opération, la base ajoute une ligne par appareil inscrit dans `push_deliveries`.
   Si cet ajout échoue, la recette ou l'incident est quand même enregistré, et l'erreur apparaît dans **Admin > Erreurs**.
2. La base appelle la fonction serveur, qui garde les personnes concernées et envoie le message à Google, Apple, Mozilla ou Microsoft.
3. Une panne passagère (réseau, service saturé) est retentée après 1, 5, 30 puis 120 minutes environ. Après 5 essais, ou si l'envoi est refusé,
   on s'arrête et l'échec apparaît dans **Admin > Erreurs**. Si l'action a été faite entre-temps, rien n'est envoyé.
4. Un appareil désinscrit est oublié au premier refus. Se déconnecter désinscrit l'appareil : sur un téléphone partagé, chacun réactive les siennes.
5. Si l'application est ouverte, la page « À faire » et la pastille se mettent à jour dès l'arrivée de la notification. La mise à jour périodique
   (`TASKS_REFRESH_MINUTES`) reste utile aux personnes qui n'ont pas activé les notifications.

Le texte ne contient ni montant, ni nom, ni plaque : il peut s'afficher sur un écran verrouillé.

## Dans le code

```mermaid
sequenceDiagram
  participant A as Site ou fonction serveur
  participant B as Base
  participant F as Fonction serveur
  participant G as Google, Apple...
  participant T as Téléphone
  A->>B: enregistre la recette ou l'incident
  B->>B: queue_push() : une ligne par appareil
  B->>F: push_tick() appelle push/dispatch
  F->>B: claim_push_deliveries() réserve les lignes
  F->>F: la personne est-elle concernée ?
  F->>G: message chiffré
  G->>T: sw.js affiche la notification
  F->>B: SENT, ou heure du prochain essai
  loop chaque minute
    B->>B: push_tick() : un essai est-il dû ?
  end
```

| Fichier | Rôle |
|---|---|
| `supabase/updates/2027-01-02-notifications.sql` | Tables, file, et déclencheurs sur les recettes et les incidents |
| `supabase/push-schedule.sql` | Adresse de la fonction, appel chaque minute, nettoyage chaque nuit |
| `src/modules/notifications/domain/notification.js` | Les textes, l'écran ouvert, les délais de relance, les services autorisés |
| `src/modules/notifications/application/index.js` | Inscrire, désinscrire, envoyer, décider de relancer ou d'arrêter |
| `src/modules/notifications/adapters/` | Accès à la base (`supabase.js`) et envoi chiffré (`webPush.js`) |
| `src/modules/notifications/ui/` | L'encart de « À faire » (`NotificationCard.jsx`) et l'inscription de l'appareil (`device.js`) |
| `public/sw.js` | Sur le téléphone : affiche, ouvre le bon écran, prévient l'application ouverte |

| Table | Contenu |
|---|---|
| `push_subscriptions` | Une ligne par appareil : son adresse chez Google ou Apple, ses clés, son propriétaire |
| `push_deliveries` | Une ligne par événement et par appareil : état, nombre d'essais, heure du prochain. Gardée 30 jours |
| `private.push_schedule` | Adresse de la fonction et jeton qui autorise la base à l'appeler |

Le navigateur n'a accès à aucune des trois : tout passe par la fonction serveur.

**Changer un texte ou un délai** : `domain/notification.js` suffit. Le nombre d'essais, lui, est aussi dans le SQL (un test vérifie qu'ils sont égaux).

**Ajouter un événement** : il doit d'abord exister comme tâche dans `src/modules/tasks/domain/tasks.js`. Ajoutez ensuite son texte dans `domain/notification.js`, puis
un nouveau script dans `supabase/updates/` avec son déclencheur et son nom dans la liste `kind` autorisée. Adaptez le test qui compare les deux listes.

## Fabriquer les clés, une seule fois

Ces deux clés prouvent à Google et Apple que les messages viennent de vous. À la racine du projet, avec **votre** adresse e-mail :

```bash
node -e '
const { x, y, d } = require("crypto").generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" })
const publicKey = Buffer.concat([Buffer.from([4]), Buffer.from(x, "base64url"), Buffer.from(y, "base64url")]).toString("base64url")
require("fs").writeFileSync("vapid.env", `VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_KEY=${d}\nVAPID_SUBJECT=mailto:${process.argv[1]}\n`, { flag: "wx", mode: 0o600 })
' vous@exemple.com
```

Le fichier `vapid.env` est ignoré par Git. Gardez-en une copie en lieu sûr et ne mettez jamais la clé privée dans `config.js`.
**Ne changez plus ces clés** : chaque personne devrait désactiver puis réactiver ses notifications.

| Valeur de `vapid.env` | Où elle va | Secrète ? |
|---|---|---|
| `VAPID_PUBLIC_KEY` | Secrets de la fonction. Elle la donne elle-même aux téléphones | Non |
| `VAPID_PRIVATE_KEY` | Secrets de la fonction, **nulle part ailleurs** : ni GitHub, ni Cloudflare, ni `config.js`, ni un message | **Oui** |
| `VAPID_SUBJECT` | Secrets de la fonction. Google et Apple peuvent vous écrire à cette adresse en cas de problème | Non, mais c'est votre adresse |

## Site en ligne (Supabase et Cloudflare)

Dans cet ordre. Les commandes se lancent dans un terminal Bash (Linux, macOS, WSL ou Git Bash), avec Node.js.

1. **La base.** Supabase > SQL Editor : collez `supabase/updates/2027-01-02-notifications.sql`, puis **Run**. Si Supabase demande une confirmation, acceptez : le script
   remplace seulement ses propres déclencheurs. Contrôle, qui doit afficher `push_deliveries` :
   ```sql
   select to_regclass('public.push_deliveries');
   ```
2. **Les clés.** Lancez la commande de la partie précédente, avec votre adresse.
3. **Les secrets**, dans le dossier qui contient `vapid.env` :
   ```bash
   npx supabase@3.8.0 login
   npx supabase@3.8.0 secrets set --env-file vapid.env --remote=<reference-du-projet>
   npx supabase@3.8.0 secrets list --remote=<reference-du-projet>
   ```
   La dernière commande doit montrer les trois noms `VAPID_...`. Sans ces commandes : **Edge Functions > Secrets**, une ligne par valeur.
4. **La fonction et le site.** Fusionnez la pull request de version, et attendez la fin de **Mise en production** dans **Actions**.
   `https://<reference>.supabase.co/functions/v1/api/health` doit donner le nouveau numéro. Le bouton apparaît alors dans « À faire ».
5. **Le déclenchement, tout de suite après.** SQL Editor : collez `supabase/push-schedule.sql`, remplacez `<reference>` par celle du projet dans la ligne `insert`, puis **Run**.
   Sans cette étape, les messages restent en attente. Contrôle, qui doit afficher `push-cleanup` et `push-retry` :
   ```sql
   select jobname from cron.job order by jobname;
   ```
6. **L'essai**, avec 2 ou 3 personnes, dont un Android et un iPhone. Un administrateur ouvre **À faire > Activer les notifications** sur son téléphone, puis
   verrouille l'écran. Une autre personne, avec son propre compte, déclare un incident : on n'est jamais prévenu de sa propre action.

## Cluster Kubernetes

Les téléphones refusent les notifications si le certificat du site n'est pas reconnu. C'est le cas du certificat fabriqué par le guide : l'application
marche, sans notifications. Il faut d'abord un nom de domaine et un certificat reconnu (Let's Encrypt, par exemple), et que le cluster accède à Internet.

Si c'est votre cas, après une [mise en ligne normale](EXPLOITATION-KUBERNETES.md#1-compiler-lancer-vérifier) (`migrate` exécute le script de la base) :

```bash
kubectl -n vehicle-control create secret generic push --from-env-file=vapid.env
kubectl -n vehicle-control rollout restart deployment/functions
sed "s#'https://<reference>.supabase.co/functions/v1/api/push/dispatch'#'http://functions:9000/api/push/dispatch'#" supabase/push-schedule.sql |
  kubectl -n vehicle-control exec -i db-0 -c postgres -- psql -U postgres -h localhost -d postgres -v ON_ERROR_STOP=1
```

## Si une notification n'arrive pas

| Constat | Cause probable |
|---|---|
| Pas d'encart dans « À faire » | Clés absentes de la fonction, ou ancienne version du site |
| « Ajoutez d'abord l'application à l'écran d'accueil » | iPhone ou iPad : obligatoire pour Apple, à partir d'iOS 16.4 |
| « Cet appareil ne peut pas recevoir » | Adresse en `http://`, certificat non reconnu, ou navigation privée |
| Activées, mais rien n'arrive | Économie de batterie du téléphone, ou étape 5 oubliée. Voyez la requête ci-dessous |
| `PUSH_FAILED` dans **Admin > Erreurs** | Le message donne la réponse de Google ou d'Apple. `401` ou `403` : mauvaises clés |

```sql
select kind, status, attempts, next_attempt_at, created_at from public.push_deliveries order by id desc limit 20;
select status_code, error_msg, created from net._http_response order by id desc limit 5;
```

`SENT` : accepté par Google ou Apple, sans garantie d'affichage. `SKIPPED` : personne non concernée, ou action déjà faite. `PENDING` avec 0 essai : la fonction
n'est pas appelée (étape 5).

## Tout arrêter

Exécutez les deux lignes de commentaire à la fin de `supabase/push-schedule.sql`, puis retirez les clés : `npx supabase@3.8.0 secrets unset VAPID_PRIVATE_KEY --remote=<reference>`, ou
`kubectl -n vehicle-control delete secret push` puis `rollout restart deployment/functions`. L'application continue normalement.
