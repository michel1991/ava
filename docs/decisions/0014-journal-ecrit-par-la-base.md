# 0014. Un journal des suppressions et des droits, écrit par la base

- **Date** : 2027-01-01
- **Statut** : Acceptée

## Problème

Savoir qui a supprimé une fiche, ou changé un rôle, un droit ou un compte, et quand.

## Décision

- **La base écrit le journal elle-même**, dans la même opération que le changement : pas de suppression sans trace, même en contournant l'application.
  Une seule table et une seule fonction SQL servent à toutes les tables suivies, comme le propose [Supabase](https://supabase.com/blog/postgres-audit.md).
- Il suit les suppressions de véhicules, contrôles, incidents et chauffeurs, et tous les changements de rôles, de droits et de comptes.
- Il se lit dans **Admin > Journal**, avec le droit de gérer les accès. Ni l'application ni la fonction serveur ne peuvent le modifier.
- Chaque ligne est gardée un an : la [CNIL](https://cnil.fr/fr/securite-tracer-les-operations) recommande de six mois à un an.

## Solutions écartées

| Solution | Pourquoi non |
|---|---|
| Suivre tous les ajouts et modifications | L'important serait noyé |
| Garder une copie complète des fiches | La CNIL déconseille de dupliquer les données personnelles |

## Conséquences

- Le journal permet de reconnaître une fiche supprimée, **pas de la restaurer**.
- Un compte créé dans l'application apparaît « par le serveur ou la console de la base », car la fonction serveur écrit avec sa propre clé.
- Les changements de mot de passe ne sont pas suivis, et le mode démo n'a pas de journal.
- Le propriétaire de la base garde techniquement la main sur le journal.

## Où dans le code

`supabase/updates/20270101211639_activity_log.sql`, `src/modules/activity/`. Suivre une autre table :
[supabase/updates/LISEZMOI.md](../../supabase/updates/LISEZMOI.md)
