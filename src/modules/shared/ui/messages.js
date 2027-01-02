// The only place where error codes become sentences.
const MESSAGES = {
  UNAUTHENTICATED: 'Votre session a expiré. Reconnectez-vous.',
  FORBIDDEN: 'Votre rôle ne permet pas cette action.',
  NOT_FOUND: 'Élément introuvable.',
  CONFLICT: 'Cet élément existe déjà.',
  NETWORK: 'Pas de connexion au serveur. Vérifiez le réseau et réessayez : votre saisie est conservée.',
  NOT_INSTALLED: 'La base de données n’est pas à jour : exécutez supabase/remittances.sql, puis les fichiers de supabase/updates/.',
  FUNCTION_MISSING: 'La fonction serveur « api » n’est pas déployée.',
  INVALID_AMOUNT: 'Le montant doit être un nombre entier de FCFA, supérieur à zéro.',
  INVALID_DATE: 'Cette date n’existe pas.',
  DATE_IN_FUTURE: 'La journée ne peut pas être dans le futur.',
  DATE_TOO_OLD: 'La journée de travail ne peut pas remonter à plus de 7 jours.',
  ALREADY_SENT: 'Cette recette a déjà été enregistrée lors du premier envoi, avec les informations d’avant votre correction. Ouvrez-la dans la liste des recettes. Si elle est fausse, demandez à l’administrateur de l’annuler, puis refaites la saisie.',
  ALREADY_RECORDED: 'Déjà enregistré lors du premier envoi, avec les informations d’avant votre correction. Ouvrez la liste pour le retrouver.',
  DRIVER_NOT_FOUND: 'Ce chauffeur n’existe pas ou n’est plus actif.',
  NOT_YOUR_DRIVER: 'Ce chauffeur est rattaché à un autre superviseur.',
  SAME_PERSON: 'Une même personne ne peut pas remettre et recevoir la même recette.',
  HANDLER_CANNOT_CANCEL: 'Vous avez envoyé ou réceptionné cette recette : une autre personne doit l’annuler.',
  CONSENT_REQUIRED: 'Le chauffeur doit cocher « Lu et approuvé ».',
  PHOTO_REQUIRED: 'La photo de l’argent est obligatoire.',
  SIGNATURE_REQUIRED: 'La signature du chauffeur est obligatoire.',
  INVALID_IMAGE: 'Ce fichier n’est pas une photo lisible (JPEG ou PNG).',
  PAYLOAD_TOO_LARGE: 'La photo est trop lourde.',
  ALREADY_PROCESSED: 'Cette recette a déjà été traitée. Rechargez la page.',
  COMMENT_REQUIRED: 'Le montant est différent : expliquez l’écart dans le commentaire.',
  REASON_REQUIRED: 'Indiquez le motif de l’annulation.',
  TEXT_TOO_LONG: 'Ce texte est trop long (1 000 caractères au maximum).',
  EMAIL_TAKEN: 'Un compte existe déjà avec cette adresse.',
  INVALID_EMAIL: 'Cette adresse e-mail n’est pas valable.',
  NAME_REQUIRED: 'Le nom est obligatoire.',
  ROLE_REQUIRED: 'Choisissez un rôle.',
  WEAK_PASSWORD: 'Le mot de passe doit avoir au moins 8 caractères.',
  LAST_ADMIN: 'Impossible : il ne resterait personne pour gérer les droits.',
  ROLE_IN_USE: 'Ce rôle est encore attribué à des comptes.',
  INCIDENT_IS_CLOSED: 'Cet incident est déjà résolu.',
  ALREADY_TAKEN: 'Une autre personne vient de prendre cet incident en charge.',
  ALREADY_SETTLED: 'Une autre personne vient de régler cette dépense.',
  OWN_EXPENSE: 'Une autre personne doit régler votre dépense.',
  DEMO_ONLY: 'Indisponible en mode démo : il n’y a pas de vrais comptes.',
}

export function messageFor(error) {
  const known = MESSAGES[error?.code]
  if (known) return known
  const ref = error?.details?.requestId
  return `Une erreur inattendue s’est produite. Elle a été signalée à l’administrateur${ref ? ` (référence ${ref.slice(0, 8)})` : ''}.`
}

// PGRST116: the database answered, but no row was deleted. It hides which of the two reasons applies.
export const deletionMessage = (error) => error?.code === 'PGRST116'
  ? 'Rien n’a été supprimé : cette fiche n’existe plus, ou votre rôle ne permet pas de la supprimer.'
  : 'Suppression impossible. Vérifiez la connexion et réessayez.'

export const PERMISSION_GROUPS = [
  ['Recettes', {
    'remittance.read.own': 'Voir ses propres recettes',
    'remittance.read.all': 'Voir toutes les recettes',
    'remittance.send': 'Recevoir l’argent du chauffeur et envoyer la recette',
    'remittance.receive': 'Réceptionner les recettes',
    'remittance.cancel': 'Annuler une recette',
    'event.read': 'Voir le journal des actions',
  }],
  ['Véhicules et contrôles', {
    'vehicle.read': 'Voir les véhicules',
    'vehicle.manage': 'Ajouter, modifier et supprimer des véhicules',
    'inspection.read': 'Voir les contrôles',
    'inspection.create': 'Faire un contrôle',
    'inspection.delete': 'Supprimer un contrôle',
  }],
  ['Chauffeurs', {
    'driver.manage': 'Gérer ses chauffeurs',
    'driver.manage.all': 'Gérer tous les chauffeurs',
  }],
  ['Incidents', {
    'incident.report': 'Déclarer un incident',
    'incident.handle': 'Suivre et résoudre ses incidents et ceux de ses chauffeurs',
    'incident.read.all': 'Voir tous les incidents. Avec le droit de suivre : les résoudre et régler les dépenses',
  }],
  ['Administration', {
    'access.manage': 'Gérer les rôles, les droits et les comptes',
    'error.read': 'Voir les erreurs techniques',
  }],
]
export const PERMISSION_LABELS = Object.assign({}, ...PERMISSION_GROUPS.map(([, p]) => p))
export const INCIDENT_KINDS = { BREAKDOWN: 'Panne', ACCIDENT: 'Accident', DAMAGE: 'Dégât', OTHER: 'Autre' }
