import { useCan } from './access/ui/session.jsx'
import Admin from './access/ui/Admin.jsx'
import Drivers from './drivers/ui/Drivers.jsx'
import Incidents from './incidents/ui/Incidents.jsx'
import NewRemittance from './remittances/ui/NewRemittance.jsx'
import RemittanceDetail from './remittances/ui/RemittanceDetail.jsx'
import RemittanceList from './remittances/ui/RemittanceList.jsx'
import { Empty } from './shared/ui/components.jsx'

// Every version 2 screen, loaded on demand: a problem in here cannot stop the vehicle inspections.
export default function ModuleRoutes({ area, param }) {
  const can = useCan()
  const allowed = {
    remittances: param === 'new' ? can('remittance.send') : can('remittance.read.own') || can('remittance.read.all'),
    incidents: param === 'new' ? can('incident.report') : can('incident.report') || can('incident.handle') || can('incident.read.all'),
    drivers: can('driver.manage') || can('driver.manage.all'),
    admin: can('access.manage') || can('error.read'),
  }
  if (!allowed[area]) return <Empty>Votre rôle ne donne pas accès à cet écran.</Empty>
  if (area === 'remittances') return param === 'new' ? <NewRemittance /> : param ? <RemittanceDetail id={param} /> : <RemittanceList />
  if (area === 'incidents') return <Incidents route={param} />
  if (area === 'drivers') return <Drivers />
  return <Admin tab={param} />
}
