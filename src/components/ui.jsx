import { ZONES } from '../lib/zones.js'

/** @typedef {import('../modules/shared/database.js').Row<'inspections'>} Inspection */

/** @param {{ inspection?: Inspection }} props */
export function StatusBadge({ inspection: i }) {
  if (!i) return <span className="badge justify-self-start border-2 border-dashed border-neutral-400">Jamais contrôlé</span>
  if (i.newCount > 0)
    return (
      <span className="badge justify-self-start bg-alert text-white">
        {i.newCount} nouveau{i.newCount > 1 ? 'x' : ''} dégât{i.newCount > 1 ? 's' : ''}
      </span>
    )
  // `detections` absent : la liste n'a pas l'information (contrôle ancien).
  if (i.detections && !analysed(i)) return <span className="badge justify-self-start border-2 border-taxi">Non vérifié par l’IA</span>
  return <span className="badge justify-self-start bg-neutral-300 dark:bg-neutral-700">Aucun nouveau dégât signalé</span>
}

/** Faux si l'IA n'a regardé aucune photo : « aucun dégât » serait alors trompeur. @param {Inspection} i */
export const analysed = (i) => Object.values(i.detections ?? {}).some(Boolean)

/** État d'une zone pour un contrôle donné. @param {Inspection} i */
export function zoneState(i, key) {
  if (!i?.photos?.[key]) return 'none'
  const d = i.detections?.[key]
  if (!d) return 'nodata'
  if (d.some((x) => x.isNew)) return 'new'
  if (d.length) return 'known'
  return 'ok'
}

const FILL = { new: 'var(--color-alert)', known: 'var(--color-taxi)', ok: '#9ca3af', nodata: 'transparent', none: 'transparent' }

/** Voiture vue de dessus : chaque zone se colore selon ce qu'on y a trouvé. @param {{ inspection?: Inspection, onZone?: (key: string) => void }} props */
export function CarDiagram({ inspection, onZone }) {
  const st = (k) => zoneState(inspection, k)
  const Z = ({ k, d, x, y, label }) => (
    <g onClick={() => onZone?.(k)} className={onZone ? 'cursor-pointer' : ''}>
      <path d={d} fill={FILL[st(k)]} stroke="currentColor" strokeWidth="2" strokeDasharray={['none', 'nodata'].includes(st(k)) ? '5 4' : undefined} />
      <text x={x} y={y} textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">
        {label}
      </text>
    </g>
  )
  return (
    <div className="grid gap-3">
      <svg viewBox="0 0 220 400" className="mx-auto w-full max-w-[260px]" role="img" aria-label="Schéma du véhicule vu de dessus">
        <Z k="interieur" d="M50 70 L170 70 L170 330 L50 330 Z" x={110} y={205} label="Intérieur" />
        <Z k="avant" d="M50 70 Q50 14 110 10 Q170 14 170 70 Z" x={110} y={50} label="Avant" />
        <Z k="arriere" d="M50 330 L170 330 Q170 386 110 390 Q50 386 50 330 Z" x={110} y={366} label="Arrière" />
        <Z k="gauche" d="M18 80 Q18 72 30 70 L50 70 L50 330 L30 330 Q18 328 18 320 Z" x={34} y={150} label="G" />
        <Z k="droit" d="M202 80 Q202 72 190 70 L170 70 L170 330 L190 330 Q202 328 202 320 Z" x={186} y={150} label="D" />
        <rect x="64" y="86" width="92" height="40" rx="10" fill="none" stroke="currentColor" opacity=".4" />
        <rect x="68" y="276" width="84" height="32" rx="10" fill="none" stroke="currentColor" opacity=".4" />
      </svg>
      <div className="flex flex-wrap justify-center gap-3 text-sm">
        {[
          ['var(--color-alert)', 'Nouveau dégât'],
          ['var(--color-taxi)', 'Dégât connu'],
          ['#9ca3af', 'RAS'],
        ].map(([c, l]) => (
          <span key={l} className="flex items-center gap-1">
            <i className="inline-block h-3.5 w-3.5 rounded-sm border border-current" style={{ background: c }} />
            {l}
          </span>
        ))}
      </div>
    </div>
  )
}

// Photo avec les dégâts encadrés (rouge = nouveau, jaune = déjà connu).
export function PhotoBoxes({ src, detections, alt, onOpen }) {
  if (!src) return <div className="grid aspect-[4/3] place-items-center rounded-xl border-2 border-dashed border-neutral-300 p-2 text-center text-sm text-neutral-500">Pas de photo</div>
  return (
    <button type="button" onClick={onOpen} className="relative block w-full overflow-hidden rounded-xl" aria-label={`Agrandir : ${alt}`}>
      <img src={src} alt={alt} className="block h-auto w-full" />
      {detections?.map((d, n) => (
        <span
          key={n}
          className={`absolute border-[3px] ${d.isNew ? 'border-alert' : 'border-taxi'}`}
          style={{ left: d.box[0] * 100 + '%', top: d.box[1] * 100 + '%', width: d.box[2] * 100 + '%', height: d.box[3] * 100 + '%' }}
        >
          <span className={`absolute -top-6 left-0 whitespace-nowrap rounded px-1 text-xs font-bold ${d.isNew ? 'bg-alert text-white' : 'bg-taxi text-neutral-900'}`}>
            {d.label}
          </span>
        </span>
      ))}
    </button>
  )
}

export function Lightbox({ src, onClose }) {
  if (!src) return null
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-4" onClick={onClose} role="dialog" aria-label="Photo agrandie">
      <img src={src} alt="" className="max-h-[90dvh] max-w-full rounded-lg" />
      <button className="btn absolute top-3 right-3 text-white" onClick={onClose}>
        Fermer
      </button>
    </div>
  )
}

export { ZONES }
