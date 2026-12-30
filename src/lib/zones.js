// Les zones photographiées à chaque contrôle. ai: true = la détection IA s'y applique
// (les modèles libres sont entraînés sur la carrosserie, pas sur l'intérieur).
export const ZONES = [
  { key: 'avant', label: 'Avant', ai: true, tip: 'Face à la voiture, à 2 m, phares et pare-chocs entiers.' },
  { key: 'droit', label: 'Côté droit', ai: true, tip: 'Tout le flanc droit, des roues aux rétroviseurs.' },
  { key: 'arriere', label: 'Arrière', ai: true, tip: 'Face au coffre, feux et pare-chocs entiers.' },
  { key: 'gauche', label: 'Côté gauche', ai: true, tip: 'Tout le flanc gauche, des roues aux rétroviseurs.' },
  { key: 'interieur', label: 'Intérieur', ai: false, tip: 'Sièges avant et arrière depuis une portière.' },
  { key: 'compteur', label: 'Compteur', ai: false, tip: 'Kilométrage et voyants lisibles, moteur allumé.' },
]
export const ZONE = Object.fromEntries(ZONES.map((z) => [z.key, z]))
