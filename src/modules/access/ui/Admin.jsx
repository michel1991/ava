import { useCan } from './session.jsx'
import Accounts from './Accounts.jsx'
import Roles from './Roles.jsx'
import ActivityLog from '../../activity/ui/ActivityLog.jsx'
import ErrorLog from '../../monitoring/ui/ErrorLog.jsx'
import { Page } from '../../shared/ui/components.jsx'

export default function Admin({ tab }) {
  const can = useCan()
  const tabs = [
    ['roles', 'Rôles et droits', 'access.manage', Roles],
    ['accounts', 'Comptes', 'access.manage', Accounts],
    ['activity', 'Journal', 'access.manage', ActivityLog],
    ['errors', 'Erreurs', 'error.read', ErrorLog],
  ].filter(([, , permission]) => can(permission))
  const [key, , , Screen] = tabs.find(([k]) => k === tab) ?? tabs[0]
  return (
    <Page title="Administration">
      <nav className="chips flex-wrap" aria-label="Administration">
        {tabs.map(([k, label]) => <a key={k} href={`#/admin/${k}`} className="chip" aria-current={k === key ? 'page' : undefined}>{label}</a>)}
      </nav>
      <Screen />
    </Page>
  )
}
