// Dessins de l'aide. Dans le code, et non en photos : quelques Ko en tout, nets sur tous les écrans, lisibles même sans réseau.
// Couleurs fixes, comme une photo : ils ne changent pas en mode sombre.

const Scene = ({ children, sky = '#dbe7ee' }) => (
  <>
    <rect width="160" height="120" fill={sky} />
    <rect y="88" width="160" height="32" fill="#b9b4aa" />
    {children}
  </>
)
const Wheel = ({ x }) => (
  <>
    <circle cx={x} cy="88" r="13" fill="#222" />
    <circle cx={x} cy="88" r="6.5" fill="#c9ced3" />
  </>
)

// Avant et arrière ont la même carrosserie ; seuls les feux et la calandre changent.
const Body = ({ rear = false }) => (
  <Scene>
    <rect x="31" y="84" width="17" height="19" rx="4" fill="#222" />
    <rect x="112" y="84" width="17" height="19" rx="4" fill="#222" />
    <path d="M43 52 53 27q2-5 8-5h38q6 0 8 5l10 25Z" fill="#245a86" />
    <path d="M49 51 57 31q1-3 5-3h36q4 0 5 3l8 20Z" fill="#9fc3d8" />
    {!rear && <path d="M29 47h11v8H31q-4-3-2-8Zm102 0h-11v8h9q4-3 2-8Z" fill="#1d4a70" />}
    <path d="M27 92V64q0-9 11-13h84q11 4 11 13v28q0 4-5 4H32q-5 0-5-4Z" fill="#2f74ab" />
    <path d="M42 56h76" stroke="#245a86" strokeWidth="2" />
    <path d={rear ? 'M29 62h20v11H29Zm82 0h20v11h-20Z' : 'M31 62q11-1 20 7-9 6-20 3Zm98 0q-11-1-20 7 9 6 20 3Z'} fill={rear ? '#a33' : '#fff3c4'} stroke="#173b59" strokeWidth="1.5" />
    {!rear && <rect x="58" y="64" width="44" height="10" rx="4" fill="#173b59" />}
    <path d="M27 81h106" stroke="#245a86" strokeWidth="2" />
    <rect x="62" y="83" width="36" height="9" rx="1.5" fill="#fff" stroke="#222" />
    <path d="M67 87.5h26" stroke="#222" strokeWidth="3" strokeDasharray="5 2" />
  </Scene>
)
const Side = ({ flip = false }) => (
  <Scene>
    <g transform={flip ? 'matrix(-1 0 0 1 160 0)' : undefined}>
      <path d="M8 86V68q0-7 9-9l25-5 18-18q3-3 8-3h34q6 0 10 4l15 17 16 3q9 2 9 11v18Z" fill="#2f74ab" />
      <path d="m51 54 13-13q2-2 5-2h13v15Zm36 0V39h14q4 0 7 3l11 12Z" fill="#9fc3d8" />
      <path d="M84 54v32M50 56l-4 30M121 56v18" stroke="#245a86" strokeWidth="2" />
      <path d="M71 62h7m29 0h7" stroke="#173b59" strokeWidth="2.5" />
      <path d="M9 65h9v7H8Z" fill="#fff3c4" />
      <path d="M143 62h8v9h-8Z" fill="#a33" />
      <Wheel x={35} />
      <Wheel x={123} />
    </g>
  </Scene>
)

const SEAT = 'M0 46V20q0-7 7-7h4V6q0-4 4-4h12q4 0 4 4v7h4q7 0 7 7v26Z'
/** Dessin de chaque zone, par clé de src/lib/zones.js. */
export const DRAWINGS = {
  avant: <Body />,
  arriere: <Body rear />,
  droit: <Side flip />,
  gauche: <Side />,
  interieur: (
    <>
      <rect width="160" height="120" fill="#4a5158" />
      <path d="M14 8h132l-12 40H26Z" fill="#9fc3d8" />
      {[24, 94].map((x) => (
        <g key={x} transform={`translate(${x} 38)`}>
          <path d={SEAT} fill="#8d7459" stroke="#2c3136" strokeWidth="2" />
          <rect x="-3" y="46" width="48" height="20" rx="7" fill="#a58a6c" stroke="#2c3136" strokeWidth="2" />
        </g>
      ))}
    </>
  ),
  compteur: (
    <>
      <rect width="160" height="120" fill="#22272b" />
      {[48, 112].map((x, n) => (
        <g key={x} transform={`translate(${x} 48)`}>
          <circle r="28" fill="#111" stroke="#c9ced3" strokeWidth="3" />
          <circle r="21" fill="none" stroke="#c9ced3" strokeWidth="5" strokeDasharray="1.5 7" />
          <path d={n ? 'M0 0-14-8' : 'M0 0 10-14'} stroke="#f0533f" strokeWidth="3" strokeLinecap="round" />
          <circle r="4" fill="#c9ced3" />
        </g>
      ))}
      <rect x="46" y="86" width="68" height="22" rx="4" fill="#cfe6c8" />
      <text x="80" y="102" textAnchor="middle" fontSize="15" fontWeight="700" fill="#111">85 400</text>
    </>
  ),
}
// Contours seuls, aux mêmes places que les dessins : sur la caméra, ils montrent où mettre la voiture.
const BODY_OUTLINE = 'M27 92V64q0-9 11-13h5l10-24q2-5 8-5h38q6 0 8 5l10 24h5q11 4 11 13v28q0 4-5 4v7h-16v-7H48v7H32v-7q-5 0-5-4Z'
const SIDE_OUTLINE = 'M22 86H8V68q0-7 9-9l25-5 18-18q3-3 8-3h34q6 0 10 4l15 17 16 3q9 2 9 11v18H136a13 13 0 0 1-26 0H48a13 13 0 0 1-26 0Z'
/** Contour des vues extérieures, dans un cadre de 160 × 120. L'intérieur et le compteur n'en ont pas : ils changent trop d'une voiture à l'autre. */
export const OUTLINES = {
  avant: <path d={BODY_OUTLINE} />,
  arriere: <path d={BODY_OUTLINE} />,
  droit: <path d={SIDE_OUTLINE} transform="matrix(-1 0 0 1 160 0)" />,
  gauche: <path d={SIDE_OUTLINE} />,
}
/** La bosse de l'exemple, sur le pare-chocs avant. */
export const DENT = (
  <>
    <ellipse cx="110" cy="84" rx="8" ry="5" fill="#16405f" />
    <path d="m104 81 5 4 3-3 5 5" fill="none" stroke="#9fc3d8" strokeWidth="1.5" strokeLinejoin="round" />
  </>
)

/** @param {{ zone: string, alt?: string, className?: string, children?: any }} props */
export const CarPicture = ({ zone, alt, className = '', children }) => (
  <svg viewBox="0 0 160 120" className={`block w-full rounded-xl ${className}`} {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })}>
    {DRAWINGS[zone]}
    {children}
  </svg>
)
