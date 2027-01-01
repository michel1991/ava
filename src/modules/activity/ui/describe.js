import { fmtDate, fmtNum } from '../../../lib/image.js'
import { INCIDENT_KINDS, PERMISSION_LABELS } from '../../shared/ui/messages.js'

/** @typedef {import('../../shared/database.js').Row<'activityLog'>} Entry */
/** @typedef {{ vehicles: Record<string, string>, roles: Record<string, string> }} Names What the identifiers stand for */

export const ACTIONS = { INSERT: 'Ajout', UPDATE: 'Modification', DELETE: 'Suppression' }

// Table -> its name on screen, and the field that says which record it is. A table missing here is still shown, under its own name.
const SUBJECTS = {
  vehicles: ['Véhicule', 'plate'],
  inspections: ['Contrôle', 'vehicleId'],
  incidents: ['Incident', 'plate'],
  drivers: ['Chauffeur', 'fullName'],
  roles: ['Rôle', 'label'],
  role_permissions: ['Droit', 'permission'],
  profiles: ['Compte', 'fullName'],
}
const HIDDEN = ['id', 'userId', 'key']
/** @type {Record<string, [string, ((value: any, names: Names) => string)?]>} */
const FIELDS = {
  plate: ['Immatriculation'],
  model: ['Modèle'],
  color: ['Couleur'],
  vehicleId: ['Véhicule', (v, names) => names.vehicles[v] ?? 'véhicule supprimé'],
  createdAt: ['Créé le', fmtDate],
  author: ['Fait par'],
  driver: ['Chauffeur'],
  km: ['Kilométrage', fmtNum],
  newCount: ['Nouveaux dégâts'],
  kind: ['Type', (v) => INCIDENT_KINDS[v] ?? v],
  status: ['État', (v) => (v === 'RESOLVED' ? 'Résolu' : 'Ouvert')],
  reporterName: ['Déclaré par'],
  fullName: ['Nom'],
  label: ['Nom'],
  permission: ['Droit', (v) => PERMISSION_LABELS[v] ?? v],
  roleKey: ['Rôle', (v, names) => names.roles[v] ?? v],
  isActive: ['Compte actif', (v) => (v ? 'oui' : 'non')],
}

/** One line of the log, in words. @param {Entry} entry @param {Names} names */
export function describe({ tableName, record, previous }, names) {
  const show = (field, value) => (value == null || value === '' ? 'aucun' : (FIELDS[field]?.[1]?.(value, names) ?? String(value)))
  const [subject, main] = SUBJECTS[tableName] ?? [tableName]
  return {
    title: main ? `${subject} : ${show(main, record[main])}` : subject,
    details: Object.keys(record)
      .filter((f) => !HIDDEN.includes(f) && (previous ? f in previous : f !== main && record[f] != null && record[f] !== ''))
      .map((f) => `${FIELDS[f]?.[0] ?? f} : ${previous ? `${show(f, previous[f])} → ` : ''}${show(f, record[f])}`),
  }
}
