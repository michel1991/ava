// Configuration lue au démarrage. Vide = mode démo, ou valeurs du fichier .env si l'appli a été compilée avec.
// En production (Docker / Kubernetes), ce fichier est remplacé par la vraie configuration.
window.APP_CONFIG = {
  // SUPABASE_URL: 'https://xxxxxxxx.supabase.co',
  // SUPABASE_ANON_KEY: 'eyJhbGciOi...',
  // ENVIRONMENT: 'production',
  TASKS_REFRESH_MINUTES: 5, // mise à jour de « À faire » quand l'appli est à l'écran ; 0 = seulement à l'ouverture et au retour
  FEATURES: {
    remittances: true, // false = retour immédiat aux écrans de la version 1
  },
}
