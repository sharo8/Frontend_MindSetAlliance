import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Headphones, PhoneIncoming, PhoneMissed } from 'lucide-react'
import { DashboardDonutChart } from '../../components/charts/DashboardDonutChart'
import { DashboardHistogram } from '../../components/charts/DashboardHistogram'
import { Segmented } from '../../components/ui/segmented'
import { HorizontalBars, HoursChart, StackedDaysChart, STATUS_COLORS } from './charts'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Feedback } from '../../components/ui/feedback'
import { PageHeader } from '../../components/ui/page-header'
import { StatCard } from '../../components/ui/stat-card'
import { SectionCard } from '../../components/ui/toolbar'
import { AGENT_STATUS_LABEL, AGENT_STATUS_TONE, callCenter, fmtDateTime, fmtDuration, parseCnnDate } from '../../lib/api/callcenter'
import { useCallCenter } from '../../lib/callcenter/store'

/** Accueil de l'espace « Call center agence » : la journée en chiffres, les agents, la file. */
export function CallCenterDashboard() {
  const navigate = useNavigate()
  const tasks = useCallCenter((s) => s.tasks)
  const canStats = tasks.includes('VIEW_CALLCENTER') || tasks.includes('SUPERVISE_CALLS')
  const stats = useQuery({ queryKey: ['callcenter-stats'], queryFn: () => callCenter.stats(), enabled: canStats, refetchInterval: 10_000 })
  const [days, setDays] = useState<'7' | '30' | '90'>('7')
  const analytics = useQuery({ queryKey: ['callcenter-analytics', days], queryFn: () => callCenter.analytics(Number(days)), enabled: canStats, refetchInterval: 30_000, placeholderData: keepPreviousData })
  const s = stats.data
  const a = analytics.data
  const dayRows = (a?.daily ?? []).map((d) => {
    const date = parseCnnDate(`${d.day}T12:00:00Z`)
    return {
      label: date ? date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', timeZone: 'UTC' }) : d.day,
      full: date ? date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }) : d.day,
      COMPLETED: d.answered,
      MISSED: d.missed,
      ABANDONED: d.abandoned,
      CLOSED: d.closed,
    }
  })

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Call center agence"
        title="Aujourd’hui"
        subtitle="Appels du support Colis na Nga, à l’heure de Kinshasa."
        actions={
          tasks.includes('ANSWER_CALLS') ? (
            <Button variant="navy" onClick={() => navigate('/call-center/poste')}>
              <Headphones size={16} /> Ouvrir mon poste
            </Button>
          ) : undefined
        }
      />
      {!canStats && <Feedback tone="warning">Le tableau de bord n’est pas dans vos tâches. Ouvrez votre poste ou le journal depuis le menu.</Feedback>}
      {stats.isError && <Feedback tone="danger">Colis na Nga ne répond pas. Réessayez dans un instant.</Feedback>}
      {s && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Appels reçus" value={s.received} icon={<PhoneIncoming size={18} />} hint={`${s.outbound} rappel(s) passés`} />
            <StatCard label="Décrochés" value={s.answered} accent="ok" hint={s.answerRate == null ? '—' : `${s.answerRate} % des appels dans les horaires`} />
            <StatCard label="Manqués ou abandonnés" value={s.missed + s.abandoned} accent="danger" icon={<PhoneMissed size={18} />} hint={`${s.closed} hors horaires`} />
            <StatCard label="À rappeler" value={s.callbacksToDo} accent="warn" hint={`${s.queueSize} en file maintenant`} />
          </div>
          <div className="grid gap-4">
            <SectionCard title="Agents" subtitle={`${s.agents.filter((a) => a.status === 'AVAILABLE').length} disponible(s)`} icon={<Headphones size={18} />}>
              {s.agents.length === 0 ? (
                <p className="text-[13px] text-ink-3">Aucun agent n’a encore ouvert son poste.</p>
              ) : (
                <ul className="divide-y divide-hairline">
                  {s.agents.map((a) => (
                    <li key={a.email} className="flex items-center justify-between gap-3 py-2">
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold text-ink">{a.name ?? a.email}</p>
                        <p className="text-[12px] text-ink-3">depuis {fmtDateTime(a.statusSince)}</p>
                      </div>
                      <Badge tone={AGENT_STATUS_TONE[a.status]} dot>
                        {AGENT_STATUS_LABEL[a.status]}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </div>
        </>
      )}

      {canStats && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 pt-2">
            <div>
              <h2 className="text-[20px] font-bold tracking-[-0.02em] text-ink">Analyse de la période</h2>
              <p className="text-[13px] text-ink-3">Appels reçus depuis l’application, à l’heure de Kinshasa.</p>
            </div>
            <Segmented
              ariaLabel="Période"
              value={days}
              onChange={setDays}
              options={[
                { value: '7', label: '7 jours' },
                { value: '30', label: '30 jours' },
                { value: '90', label: '90 jours' },
              ]}
            />
          </div>
          {a && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Taux de décroché" value={a.answerRate ?? 0} suffix="%" accent="ok" hint={`${a.answered} décrochés sur ${a.received} reçus (hors horaires exclus)`} />
                <StatCard label="Attente moyenne" value={a.avgWaitSeconds ?? 0} format={(n) => fmtDuration(Math.round(n))} accent="info" hint="Avant qu’un agent décroche" />
                <StatCard label="Durée moyenne d’un appel" value={a.avgTalkSeconds ?? 0} format={(n) => fmtDuration(Math.round(n))} accent="gold" hint="Temps de conversation" />
                <StatCard label="Temps en attente" value={a.holdSeconds} format={(n) => fmtDuration(Math.round(n))} accent="warn" hint="Total des mises en attente par les agents" />
              </div>
              <div className="grid gap-4 xl:grid-cols-3">
                <StackedDaysChart
                  className="h-[380px] xl:col-span-2"
                  title="Appels par jour"
                  subtitle="Chaque barre se lit par état : traités, manqués, raccrochés, hors horaires."
                  data={dayRows}
                  series={[
                    { key: 'COMPLETED', label: 'Traités', color: STATUS_COLORS.COMPLETED },
                    { key: 'MISSED', label: 'Manqués', color: STATUS_COLORS.MISSED },
                    { key: 'ABANDONED', label: 'Raccrochés', color: STATUS_COLORS.ABANDONED },
                    { key: 'CLOSED', label: 'Hors horaires', color: STATUS_COLORS.CLOSED },
                  ]}
                />
                <DashboardDonutChart
                  className="h-[380px]"
                  title="Issue des appels"
                  subtitle="Part de chaque état sur la période"
                  dataColors
                  centerLabel="Appels"
                  centerValue={a.received}
                  data={a.byStatus.map((x) => ({ label: x.label, valeur: x.count, couleur: STATUS_COLORS[x.code] ?? '#94a3b8' }))}
                />
              </div>
              <div className="grid gap-4 xl:grid-cols-3">
                <HoursChart className="h-[340px] xl:col-span-2" title="Heures d’appel" subtitle="Quand les utilisateurs appellent : pour placer les agents aux bonnes heures." byHour={a.byHour} />
                <DashboardDonutChart
                  className="h-[340px]"
                  title="Langues des appelants"
                  subtitle="Langue choisie avant l’appel"
                  centerLabel="Appels"
                  centerValue={a.byLanguage.reduce((n, x) => n + x.count, 0)}
                  data={a.byLanguage.map((x) => ({ label: x.label, valeur: x.count, couleur: '' }))}
                />
              </div>
              <div className="grid gap-4 lg:grid-cols-3">
                <HorizontalBars className="h-[360px]" title="Motifs des appels" subtitle="Pourquoi on nous appelle" color={4} rows={a.byReason.map((x) => ({ label: x.label, value: x.count }))} emptyMessage="Aucun appel qualifié sur cette période" />
                <DashboardHistogram className="h-[360px]" title="Temps d’attente" subtitle="Avant qu’un agent décroche" bins={a.waitBuckets.map((x) => ({ tranche: x.label, occurrences: x.count }))} highlightMax />
                <HorizontalBars
                  className="h-[360px]"
                  title="Agents"
                  subtitle="Appels décrochés par agent"
                  color={3}
                  rows={a.agents.map((x) => ({ label: x.name ?? x.email, value: x.answered, hint: `Durée moyenne ${fmtDuration(x.avgTalkSeconds)} · attente moyenne ${fmtDuration(x.avgWaitSeconds)}` }))}
                  emptyMessage="Aucun appel décroché sur cette période"
                />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
