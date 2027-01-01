# 0012. « À faire » toutes les 5 minutes, sans Realtime ; notifications plus tard

- **Date** : 2027-01-01
- **Statut** : Acceptée. La page « À faire » est en place. Les notifications sont **reportées** : voir [0013](0013-relance-des-notifications.md)

## Problème

Personne n'est prévenu qu'une recette ou une panne l'attend. Il faut informer les bonnes personnes, sans service lourd ni coût.

## Décision

Deux moyens qui se complètent. Seul le premier est dans l'application aujourd'hui :

1. **Une page « À faire »**, pour tous. L'application redemande la liste à l'ouverture, au retour sur l'application, et toutes les 5 minutes tant qu'elle
   est à l'écran. Le délai se règle avec `TASKS_REFRESH_MINUTES` ; `0` coupe cette répétition.
2. **Plus tard, des notifications sur le téléphone**, pour ceux qui les acceptent, seulement quand il y a une action à faire ou un résultat attendu.

Le même jour, le code des notifications a été jugé trop long et trop complexe pour le besoin actuel. La page « À faire » suffit pour commencer.

## Solutions écartées

| Solution | Pourquoi non |
|---|---|
| [Supabase Realtime](https://supabase.com/docs/guides/realtime/limits) | Une connexion ouverte en permanence, et un service de plus dans le cluster. Ne prévient pas quand l'application est fermée |
| Les notifications seules | Refusées, effacées d'un geste, ou impossibles sur un iPhone sans l'application sur l'écran d'accueil |
| Redemander chaque minute | Plus que nécessaire : 5 minutes fait jusqu'à 5 fois moins de requêtes |
| E-mail, SMS ou WhatsApp | Un service externe, souvent payant |

Trois IA ont été consultées, sans connaître le choix envisagé. Elles ne sont pas d'accord entre elles :

| IA | Son conseil | Son argument |
|---|---|---|
| Gemma 4 (Google) | 5 minutes et notifications, **la cible retenue** | Une connexion permanente use les données et la batterie, pour une application qui reste dans la poche |
| Qwen3.6 (Alibaba) | 5 minutes, sans notifications, **ce qui est en place** | Le plus simple, et suffisant pour quelques dizaines d'événements par jour |
| gpt-oss (OpenAI) | Realtime | Immédiat, sans requêtes répétées. Sa réponse s'appuyait sur une table qui n'existe pas, et oubliait le service de plus dans le cluster |

## Conséquences

- **Application fermée, personne n'est prévenu** : il faut l'ouvrir pour voir ce qui attend. C'est ce que les notifications régleraient.
- Un écran resté ouvert peut avoir jusqu'à 5 minutes de retard.
- Quelques requêtes ne rapportent rien de nouveau.
- **À revoir si** plusieurs personnes doivent suivre le même écran à la seconde près.

## Où dans le code

`src/modules/tasks/`
