# 0009. Le site en ligne sur Cloudflare Workers

- **Date** : Cloudflare choisi le 2026-12-26, Worker gardé le 2027-01-01
- **Statut** : Acceptée

## Problème

Héberger gratuitement le site, lourd à la première ouverture à cause de l'IA, pour un usage professionnel et avec des mises en ligne fréquentes.

## Décision

Le site est publié sur un **Worker Cloudflare**, qui sert uniquement des fichiers. Les données et la fonction serveur restent chez Supabase.

Cloudflare Pages avait été choisi d'abord, mais le site avait été créé comme un Worker. On l'a gardé : l'adresse ne change pas, et Cloudflare conseille
Workers pour les nouveaux projets.

## Solutions écartées

Offres gratuites, telles que comparées le 2026-12-26 :

| Solution | Pourquoi non |
|---|---|
| Netlify | Environ 20 mises en ligne ou 15 Go par mois, et le site est coupé en cas de dépassement |
| Vercel | Réservé à un usage non commercial |
| GitHub Pages | Dépôt public obligatoire, et pas prévu pour une activité commerciale |
| Créer un projet Cloudflare Pages | L'adresse aurait changé, sans avantage |

## Conséquences

- Un fichier ne peut pas dépasser [25 Mio](https://developers.cloudflare.com/workers/platform/limits/), ce qui limite la taille du modèle IA.
- La variable GitHub s'appelle encore `CLOUDFLARE_PAGES_PROJECT`, mais contient le nom du Worker.

## Où dans le code

`.github/workflows/deploy.yml`. Guide : [deploy/DEPLOIEMENT-CLOUDFLARE.md](../../deploy/DEPLOIEMENT-CLOUDFLARE.md)
