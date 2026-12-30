// Configuration lue au démarrage. Vide = mode démo, ou valeurs du fichier .env si l'appli a été compilée avec.
// En production (Docker / Kubernetes), ce fichier est remplacé par la vraie configuration.
window.APP_CONFIG = {
  // SUPABASE_URL: 'https://xxxxxxxx.supabase.co',
  // SUPABASE_ANON_KEY: 'eyJhbGciOi...',
  // ENVIRONMENT: 'production',
  FEATURES: {
    remittances: true, // false = retour immédiat aux écrans de la version 1
  },
}
