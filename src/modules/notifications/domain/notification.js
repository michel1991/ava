import { taskForIncident, taskForRemittance } from '../../tasks/domain/tasks.js'

// What is sent. Each kind is a task of the "À faire" page: that page alone decides who is concerned.
// The text shows on a locked screen: no amount, no name, no plate.
export const NOTIFICATIONS = {
  RECEIVE_REMITTANCE: { table: 'remittances', title: 'Recette à réceptionner', body: 'Une recette attend d’être réceptionnée.' },
  CHECK_DISCREPANCY: { table: 'remittances', title: 'Écart sur une recette', body: 'Une recette a été réceptionnée avec un écart.' },
  HANDLE_INCIDENT: { table: 'incidents', title: 'Incident à traiter', body: 'Une panne ou un incident a été déclaré.' },
  INCIDENT_RESOLVED: { table: 'incidents', title: 'Incident résolu', body: 'L’incident que vous avez déclaré est résolu.' },
}
const TASK_OF = { remittances: taskForRemittance, incidents: taskForIncident }

/** Is this still something for this person? `subject`: the remittance or the incident. */
export const concerns = (kind, person, subject, now) => TASK_OF[NOTIFICATIONS[kind].table](person, subject, now) === kind

export const contentOf = ({ kind, subjectId }) => {
  const { table, title, body } = NOTIFICATIONS[kind]
  // Same tag = the phone replaces the notification instead of showing a second one.
  return { title, body, tag: `${kind}-${subjectId}`, url: `#/${table}/${subjectId}` }
}

// Waiting time before each new attempt; after the last one, we stop. claim_push_deliveries() has the same limit of 5.
const RETRY_MINUTES = [1, 5, 30, 120]

/** When to try again after this failure, or null to give up. No `status` = no answer at all (network). */
export function retryAt({ status, attempts, now }) {
  const temporary = !status || status === 429 || status >= 500
  const minutes = RETRY_MINUTES[attempts - 1]
  return temporary && minutes ? new Date(now.getTime() + minutes * 60_000).toISOString() : null
}

// The push services of the browsers. The server calls this address: never let a user choose another one.
const PUSH_SERVICES = /^(fcm\.googleapis\.com|.+\.push\.services\.mozilla\.com|.+\.push\.apple\.com|.+\.notify\.windows\.com)$/
export const isPushService = (endpoint) => {
  const url = URL.parse(String(endpoint))
  return url?.protocol === 'https:' && !url.port && PUSH_SERVICES.test(url.hostname)
}
