import { PageHeader } from '../../components/ui/page-header'
import { Stagger, StaggerItem } from '../../components/motion/page-fade'
import { useProjectStore } from '../../lib/projects/project-store'
import { CallCenterAccount } from '../callcenter/CallCenterAccount'
import { IdentityCard, PasswordCard, workspaceLabel } from './AccountSections'
import { MesAcces } from './MesAcces'

/** Mon compte : informations personnelles (tous les espaces) et ce qui concerne l'espace choisi. */
export function AccountPage() {
  const project = useProjectStore((s) => s.currentProject)
  return (
    <div className="space-y-6">
      <PageHeader kicker={workspaceLabel(project)} title="Mon compte" subtitle="Vos informations, votre mot de passe et vos accès dans cet espace." />
      <Stagger>
        <StaggerItem>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
            <div className="min-w-0 space-y-5">
              <IdentityCard />
              <PasswordCard />
            </div>
            <div className="min-w-0">{project === 'CCA' ? <CallCenterAccount /> : <MesAcces />}</div>
          </div>
        </StaggerItem>
      </Stagger>
    </div>
  )
}
