import { useMemo, useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Headphones, Languages, PhoneIncoming, PhoneOutgoing, UserPlus, Users } from 'lucide-react'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Feedback } from '../../components/ui/feedback'
import { FieldLabel, Input, Select } from '../../components/ui/input'
import { Modal } from '../../components/ui/modal'
import { PageHeader } from '../../components/ui/page-header'
import { EmptyState } from '../../components/ui/scope-empty'
import { StatCard } from '../../components/ui/stat-card'
import { Table, TableCard, TBody, Td, Th, THead, Tr } from '../../components/ui/table'
import { DateField, FilterBar, SearchField } from '../../components/ui/toolbar'
import {
  AGENT_STATUS_LABEL,
  AGENT_STATUS_TONE,
  callCenter,
  callStatusLabel,
  CALL_STATUS_TONE,
  fmtDateTime,
  fmtDuration,
  LANGUAGE_LABEL,
  LANGUAGES,
  parseCnnDate,
  type AgentStats,
  type AgentStatus,
  type CallLanguage,
  type TeamMember,
} from '../../lib/api/callcenter'
import { ApiError } from '../../lib/api/client'
import { useCallCenter } from '../../lib/callcenter/store'

/** Couleurs des états (frise de la journée, totaux). */
const STATUS_COLOR: Record<AgentStatus, string> = {
  AVAILABLE: '#16a34a',
  ON_CALL: '#2563eb',
  WRAP_UP: '#d97706',
  PAUSE: '#a855f7',
  UNAVAILABLE: '#94a3b8',
}
const ORDER: AgentStatus[] = ['AVAILABLE', 'ON_CALL', 'WRAP_UP', 'PAUSE', 'UNAVAILABLE']

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Kinshasa' })
const hm = (s: number) => {
  if (!s) return '—'
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`
}

function Initials({ name }: { name: string | null | undefined }) {
  const letters = (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('')
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ma-navy-700/10 text-[13px] font-bold text-ma-navy-700 dark:bg-white/[0.1] dark:text-ink">
      {letters || '?'}
    </span>
  )
}

type Row = { email: string; name: string; member: TeamMember | null; stats: AgentStats | null }

/** Gestion des agents du call center : équipe, états en direct, temps par état, langues, création. */
export function AgentsPage() {
  const tasks = useCallCenter((s) => s.tasks)
  const supervisor = tasks.includes('SUPERVISE_CALLS')
  const [day, setDay] = useState(today())
  const [q, setQ] = useState('')
  const [openEmail, setOpenEmail] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const overview = useQuery({ queryKey: ['callcenter-agents-overview', day], queryFn: () => callCenter.agentsOverview(day), refetchInterval: 10_000, placeholderData: keepPreviousData, enabled: supervisor })
  const team = useQuery({ queryKey: ['callcenter-team'], queryFn: callCenter.team, enabled: supervisor, staleTime: 60_000 })

  // Équipe = comptes MA du call center + agents déjà vus par le poste (fusionnés par e-mail).
  const rows = useMemo<Row[]>(() => {
    const map = new Map<string, Row>()
    for (const m of team.data ?? []) map.set(m.email.toLowerCase(), { email: m.email.toLowerCase(), name: `${m.prenom} ${m.nom}`.trim(), member: m, stats: null })
    for (const s of overview.data ?? []) {
      const key = s.agent.email.toLowerCase()
      const prev = map.get(key)
      map.set(key, { email: key, name: prev?.name ?? s.agent.name ?? key, member: prev?.member ?? null, stats: s })
    }
    const needle = q.trim().toLowerCase()
    return [...map.values()]
      .filter((r) => !needle || `${r.name} ${r.email}`.toLowerCase().includes(needle))
      .sort((a, b) => ORDER.indexOf(a.stats?.agent.status ?? 'UNAVAILABLE') - ORDER.indexOf(b.stats?.agent.status ?? 'UNAVAILABLE') || a.name.localeCompare(b.name))
  }, [team.data, overview.data, q])

  if (!supervisor) {
    return (
      <div className="space-y-6">
        <PageHeader kicker="Call center agence" title="Agents" />
        <Feedback tone="warning">La gestion des agents est réservée à la supervision du call center.</Feedback>
      </div>
    )
  }

  const live = (overview.data ?? []).map((s) => s.agent.status)
  const count = (st: AgentStatus) => live.filter((x) => x === st).length

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Call center agence"
        title="Agents"
        subtitle="L’équipe en direct : état de chacun, temps passé par état, appels traités, langues parlées."
        actions={
          <Button variant="navy" onClick={() => setCreating(true)}>
            <UserPlus size={16} /> Nouvel agent
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Connectés" value={live.filter((x) => x !== 'UNAVAILABLE').length} icon={<Users size={18} />} hint={`${rows.length} dans l’équipe`} />
        <StatCard label="Disponibles" value={count('AVAILABLE')} accent="ok" hint="Prêts à décrocher" />
        <StatCard label="En appel" value={count('ON_CALL')} accent="info" icon={<Headphones size={18} />} hint={`${count('WRAP_UP')} en après-appel`} />
        <StatCard label="En pause" value={count('PAUSE')} accent="warn" hint="Pause choisie par l’agent" />
      </div>

      <FilterBar>
        <SearchField placeholder="Nom ou e-mail…" value={q} onChange={setQ} />
        <DateField label="Jour" value={day} max={today()} onChange={(e) => setDay(e.target.value || today())} />
      </FilterBar>

      <TableCard empty={!overview.isLoading && rows.length === 0 ? <EmptyState icon={<Users />} title="Aucun agent" hint="Créez un agent ou attribuez le rôle « Agent call center » à un compte." /> : undefined}>
        <Table minWidth={980} className="table-fixed">
          <THead>
            <Tr>
              <Th className="w-[26%]">Agent</Th>
              <Th className="w-[150px]">État</Th>
              <Th className="w-[16%]">Langues</Th>
              <Th>Répartition de la journée</Th>
              <Th align="right" className="w-[90px]">Appels</Th>
              <Th align="right" className="w-[110px]">Conversation</Th>
              <Th className="w-8" />
            </Tr>
          </THead>
          <TBody>
            {rows.map((r) => {
              const st = r.stats?.agent.status ?? 'UNAVAILABLE'
              const secs = r.stats?.secondsByStatus
              const total = secs ? ORDER.filter((s) => s !== 'UNAVAILABLE').reduce((n, s) => n + (secs[s] ?? 0), 0) : 0
              return (
                <Tr key={r.email} onClick={() => setOpenEmail(r.email)}>
                  <Td>
                    <div className="flex min-w-0 items-center gap-3">
                      <Initials name={r.name} />
                      <div className="min-w-0 leading-tight">
                        <p className="truncate text-[14px] font-semibold text-ink">{r.name}</p>
                        <p className="truncate text-[12px] text-ink-3">
                          {r.member?.roles.map((x) => x.libelle).join(', ') || 'Agent'} · {r.email}
                        </p>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    {r.stats ? (
                      <div className="leading-tight">
                        <Badge tone={AGENT_STATUS_TONE[st]} dot>
                          {AGENT_STATUS_LABEL[st]}
                        </Badge>
                        <p className="mt-1 text-[11.5px] text-ink-3">depuis {fmtDateTime(r.stats.agent.statusSince)}</p>
                      </div>
                    ) : (
                      <span className="text-[12.5px] text-ink-3">Jamais connecté</span>
                    )}
                  </Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      {(r.stats?.agent.languages ?? []).map((l) => (
                        <span key={l} className="rounded-md bg-ink/[0.05] px-1.5 py-0.5 text-[11px] font-bold uppercase text-ink-2 dark:bg-white/[0.07]" title={LANGUAGE_LABEL[l]}>
                          {l}
                        </span>
                      ))}
                      {!r.stats?.agent.languages.length && <span className="text-[12px] text-status-warning">À renseigner</span>}
                    </div>
                  </Td>
                  <Td>
                    {total > 0 && secs ? (
                      <div>
                        <div className="flex h-2.5 overflow-hidden rounded-full bg-ink/[0.05] dark:bg-white/[0.06]">
                          {ORDER.filter((s) => s !== 'UNAVAILABLE').map((s) =>
                            secs[s] ? <div key={s} style={{ width: `${(secs[s] / total) * 100}%`, background: STATUS_COLOR[s] }} title={`${AGENT_STATUS_LABEL[s]} : ${hm(secs[s])}`} /> : null,
                          )}
                        </div>
                        <p className="mt-1 truncate text-[11.5px] text-ink-3">
                          Disponible {hm(secs.AVAILABLE)} · en appel {hm(secs.ON_CALL)} · pause {hm(secs.PAUSE)}
                        </p>
                      </div>
                    ) : (
                      <span className="text-[12.5px] text-ink-3">Pas en service ce jour</span>
                    )}
                  </Td>
                  <Td align="right">
                    <p className="text-[14px] font-semibold tabular-nums text-ink">{(r.stats?.answered ?? 0) + (r.stats?.callbacks ?? 0)}</p>
                    <p className="text-[11.5px] text-ink-3">{r.stats?.callbacks ?? 0} rappel(s)</p>
                  </Td>
                  <Td align="right">
                    <p className="text-[14px] font-semibold tabular-nums text-ink">{hm(r.stats?.talkSeconds ?? 0)}</p>
                    <p className="text-[11.5px] text-ink-3">moy. {fmtDuration(r.stats?.avgTalkSeconds)}</p>
                  </Td>
                  <Td align="right" className="w-8 pl-0">
                    <ChevronRight size={16} className="text-ink-3" />
                  </Td>
                </Tr>
              )
            })}
          </TBody>
        </Table>
      </TableCard>

      <AgentSheet email={openEmail} day={day} member={rows.find((r) => r.email === openEmail)?.member ?? null} onClose={() => setOpenEmail(null)} />
      <CreateAgentModal open={creating} onClose={() => setCreating(false)} />
    </div>
  )
}

/** Fiche d'un agent : état modifiable, langues, frise de la journée, totaux, appels. */
function AgentSheet({ email, day, member, onClose }: { email: string | null; day: string; member: TeamMember | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const data = useQuery({ queryKey: ['callcenter-agent-day', email, day], queryFn: () => callCenter.agentDay(email!, day), enabled: Boolean(email), refetchInterval: 10_000, retry: false })
  const [langs, setLangs] = useState<CallLanguage[] | null>(null)
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  const d = data.data
  const s = d?.stats
  const agent = s?.agent

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['callcenter-agent-day'] })
    await queryClient.invalidateQueries({ queryKey: ['callcenter-agents-overview'] })
  }
  async function setStatus(st: AgentStatus) {
    if (!email) return
    setMessage(null)
    try {
      await callCenter.superviseStatus(email, st)
      setMessage({ tone: 'success', text: `État changé : ${AGENT_STATUS_LABEL[st]}.` })
      await refresh()
    } catch (e) {
      setMessage({ tone: 'danger', text: e instanceof ApiError ? e.message : 'Changement impossible.' })
    }
  }
  async function saveLangs() {
    if (!email || !langs) return
    setMessage(null)
    try {
      await callCenter.superviseLanguages(email, langs)
      setLangs(null)
      setMessage({ tone: 'success', text: 'Langues enregistrées.' })
      await refresh()
    } catch (e) {
      setMessage({ tone: 'danger', text: e instanceof ApiError ? e.message : 'Enregistrement impossible.' })
    }
  }

  // Frise : de la première activité à la fin (ou maintenant).
  const segs = d?.segments ?? []
  const start = segs.length ? parseCnnDate(segs[0].from)!.getTime() : 0
  const end = segs.length ? parseCnnDate(segs[segs.length - 1].to)!.getTime() : 0
  const span = Math.max(1, end - start)
  const draft = langs ?? agent?.languages ?? []
  const time = (v: string) => parseCnnDate(v)?.toLocaleTimeString('fr-FR', { timeZone: 'Africa/Kinshasa', hour: '2-digit', minute: '2-digit' }) ?? ''

  return (
    <Modal open={Boolean(email)} onClose={() => { setLangs(null); setMessage(null); onClose() }} title="Fiche de l’agent" size="xl">
      {data.isError ? (
        <Feedback tone="warning">Cet agent n’a encore jamais ouvert son poste : ses chiffres apparaîtront après sa première connexion.</Feedback>
      ) : !d || !s || !agent ? (
        <p className="py-10 text-center text-[13.5px] text-ink-3">Chargement…</p>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-col gap-4 rounded-[22px] bg-ink/[0.035] p-4 dark:bg-white/[0.04] sm:flex-row sm:items-center">
            <Initials name={agent.name} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[19px] font-bold tracking-[-0.02em] text-ink">{agent.name ?? agent.email}</p>
              <p className="truncate text-[13px] text-ink-3">
                {member?.roles.map((x) => x.libelle).join(', ') || 'Agent'} · {agent.email}
                {member?.telephone ? ` · ${member.telephone}` : ''}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <Badge tone={AGENT_STATUS_TONE[agent.status]} dot>
                  {AGENT_STATUS_LABEL[agent.status]}
                </Badge>
                <span className="text-[12px] text-ink-3">depuis {fmtDateTime(agent.statusSince)} · vu {fmtDateTime(agent.lastSeenAt)}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {(['AVAILABLE', 'PAUSE', 'UNAVAILABLE'] as AgentStatus[]).map((st) => (
                <Button key={st} size="sm" variant={agent.status === st ? 'navy' : 'outline'} disabled={agent.status === 'ON_CALL' || agent.status === st} onClick={() => setStatus(st)}>
                  {AGENT_STATUS_LABEL[st]}
                </Button>
              ))}
            </div>
          </div>
          {message && <Feedback tone={message.tone}>{message.text}</Feedback>}

          <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {ORDER.map((st) => (
              <div key={st} className="rounded-[16px] bg-ink/[0.035] px-3.5 py-3 dark:bg-white/[0.04]">
                <p className="flex items-center gap-1.5 text-[11.5px] font-medium uppercase tracking-wide text-ink-3">
                  <span className="h-2 w-2 rounded-full" style={{ background: STATUS_COLOR[st] }} />
                  {AGENT_STATUS_LABEL[st]}
                </p>
                <p className="text-[16px] font-bold tabular-nums text-ink">{hm(s.secondsByStatus[st] ?? 0)}</p>
              </div>
            ))}
            <div className="rounded-[16px] bg-ink/[0.035] px-3.5 py-3 dark:bg-white/[0.04]">
              <p className="text-[11.5px] font-medium uppercase tracking-wide text-ink-3">Première dispo.</p>
              <p className="text-[16px] font-bold tabular-nums text-ink">{s.firstAvailableAt ? time(s.firstAvailableAt) : '—'}</p>
            </div>
          </div>

          <section className="rounded-[20px] bg-surface p-4 ring-1 ring-hairline">
            <h3 className="mb-3 text-[12.5px] font-bold uppercase tracking-wide text-ink-3">Journée du {new Date(`${day}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}</h3>
            {segs.length === 0 ? (
              <p className="text-[13px] text-ink-3">Aucune activité ce jour.</p>
            ) : (
              <>
                <div className="flex h-7 overflow-hidden rounded-[10px] bg-ink/[0.05] dark:bg-white/[0.06]">
                  {segs.map((g, i) => {
                    const w = ((parseCnnDate(g.to)!.getTime() - parseCnnDate(g.from)!.getTime()) / span) * 100
                    return <div key={i} style={{ width: `${w}%`, background: STATUS_COLOR[g.status] }} title={`${AGENT_STATUS_LABEL[g.status]} : ${time(g.from)} – ${time(g.to)}`} />
                  })}
                </div>
                <div className="mt-1 flex justify-between text-[11.5px] tabular-nums text-ink-3">
                  <span>{time(segs[0].from)}</span>
                  <span>{time(segs[segs.length - 1].to)}</span>
                </div>
                <ul className="mt-3 max-h-[180px] space-y-1 overflow-y-auto pr-1">
                  {[...segs].reverse().map((g, i) => (
                    <li key={i} className="flex items-center gap-2 text-[12.5px]">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: STATUS_COLOR[g.status] }} />
                      <span className="w-[92px] shrink-0 tabular-nums text-ink-3">
                        {time(g.from)} – {time(g.to)}
                      </span>
                      <span className="font-semibold text-ink">{AGENT_STATUS_LABEL[g.status]}</span>
                      {g.changedBy && <span className="truncate text-ink-3">· {g.changedBy}</span>}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
            <section className="rounded-[20px] bg-surface p-4 ring-1 ring-hairline">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-[12.5px] font-bold uppercase tracking-wide text-ink-3">
                  <Languages size={14} /> Langues parlées
                </h3>
                {langs === null ? (
                  <Button size="sm" variant="outline" onClick={() => setLangs(agent.languages)}>
                    Modifier
                  </Button>
                ) : (
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setLangs(null)}>
                      Annuler
                    </Button>
                    <Button size="sm" onClick={saveLangs} disabled={draft.length === 0}>
                      Enregistrer
                    </Button>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {LANGUAGES.map((l) => {
                  const on = draft.includes(l)
                  return (
                    <button
                      key={l}
                      type="button"
                      disabled={langs === null}
                      onClick={() => setLangs(on ? draft.filter((x) => x !== l) : LANGUAGES.filter((x) => x === l || draft.includes(x)))}
                      className={`rounded-full px-3 py-1.5 text-[13px] font-semibold ring-1 transition ${on ? 'bg-ma-navy-700 text-white ring-ma-navy-700' : 'text-ink-3 ring-hairline'} ${langs === null ? 'cursor-default' : 'hover:ring-ma-navy-700/40'}`}
                    >
                      {LANGUAGE_LABEL[l]}
                    </button>
                  )
                })}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="rounded-[14px] bg-ink/[0.035] px-3 py-2.5 dark:bg-white/[0.04]">
                  <p className="text-[11.5px] text-ink-3">Appels reçus</p>
                  <p className="text-[18px] font-bold tabular-nums text-ink">{s.answered}</p>
                </div>
                <div className="rounded-[14px] bg-ink/[0.035] px-3 py-2.5 dark:bg-white/[0.04]">
                  <p className="text-[11.5px] text-ink-3">Rappels</p>
                  <p className="text-[18px] font-bold tabular-nums text-ink">{s.callbacks}</p>
                </div>
                <div className="rounded-[14px] bg-ink/[0.035] px-3 py-2.5 dark:bg-white/[0.04]">
                  <p className="text-[11.5px] text-ink-3">Durée moyenne</p>
                  <p className="text-[18px] font-bold tabular-nums text-ink">{fmtDuration(s.avgTalkSeconds)}</p>
                </div>
                <div className="rounded-[14px] bg-ink/[0.035] px-3 py-2.5 dark:bg-white/[0.04]">
                  <p className="text-[11.5px] text-ink-3">Rappels confiés en cours</p>
                  <p className="text-[18px] font-bold tabular-nums text-ink">{s.assignedOpen}</p>
                </div>
              </div>
            </section>
            <section className="rounded-[20px] bg-surface p-4 ring-1 ring-hairline">
              <h3 className="mb-3 text-[12.5px] font-bold uppercase tracking-wide text-ink-3">Appels du jour</h3>
              {d.calls.length === 0 ? (
                <p className="text-[13px] text-ink-3">Aucun appel ce jour.</p>
              ) : (
                <ul className="max-h-[300px] divide-y divide-hairline overflow-y-auto pr-1">
                  {d.calls.map((c) => (
                    <li key={c.id} className="flex items-center gap-3 py-2">
                      {c.direction === 'OUTBOUND' ? <PhoneOutgoing size={15} className="shrink-0 text-status-info" /> : <PhoneIncoming size={15} className="shrink-0 text-status-success" />}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-semibold text-ink">{c.callerName ?? '—'}</p>
                        <p className="truncate text-[12px] text-ink-3">
                          {time(c.createdAt)} · {fmtDuration(c.talkSeconds)} · {c.reasonLabel ?? 'Sans motif'}
                        </p>
                      </div>
                      <Badge tone={CALL_STATUS_TONE[c.status]}>{callStatusLabel(c)}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </Modal>
  )
}

/** Nouvel agent : compte MA Workspace + rôle du call center + langues. */
function CreateAgentModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient()
  const deps = useQuery({ queryKey: ['callcenter-team-deps'], queryFn: callCenter.teamDepartements, enabled: open })
  const [form, setForm] = useState({ prenom: '', nom: '', emailPro: '', telephone: '', departementId: '', role: 'AGENT_CALL_CENTER' })
  const [langs, setLangs] = useState<CallLanguage[]>(['fr'])
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }))
  const ready = form.prenom.trim() && form.nom.trim() && /\S+@\S+\.\S+/.test(form.emailPro) && form.departementId && langs.length > 0

  async function save() {
    setSaving(true)
    setResult(null)
    try {
      const res = await callCenter.createTeamMember({
        prenom: form.prenom.trim(),
        nom: form.nom.trim(),
        emailPro: form.emailPro.trim(),
        telephone: form.telephone.trim() || undefined,
        departementId: Number(form.departementId),
        role: form.role,
      })
      await callCenter.registerAgent(form.emailPro.trim().toLowerCase(), `${form.prenom.trim()} ${form.nom.trim()}`, langs)
      await queryClient.invalidateQueries({ queryKey: ['callcenter-team'] })
      await queryClient.invalidateQueries({ queryKey: ['callcenter-agents-overview'] })
      setResult({
        tone: 'success',
        text: `${res.message ?? 'Agent créé.'}${res.motDePasseTemporaire ? ` Mot de passe temporaire : ${res.motDePasseTemporaire} (à transmettre une seule fois).` : ''}`,
      })
      setForm({ prenom: '', nom: '', emailPro: '', telephone: '', departementId: form.departementId, role: 'AGENT_CALL_CENTER' })
    } catch (e) {
      setResult({ tone: 'danger', text: e instanceof ApiError ? e.message : 'Création impossible.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => { setResult(null); onClose() }}
      title="Nouvel agent"
      subtitle="Un compte MA Workspace est créé avec le rôle choisi dans la branche « Call center agence »."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={() => { setResult(null); onClose() }}>
            Fermer
          </Button>
          <Button onClick={save} disabled={!ready || saving}>
            {saving ? 'Création…' : 'Créer l’agent'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <FieldLabel>Prénom *</FieldLabel>
            <Input value={form.prenom} onChange={(e) => set('prenom', e.target.value)} autoComplete="off" />
          </label>
          <label className="block">
            <FieldLabel>Nom *</FieldLabel>
            <Input value={form.nom} onChange={(e) => set('nom', e.target.value)} autoComplete="off" />
          </label>
          <label className="block">
            <FieldLabel>E-mail professionnel *</FieldLabel>
            <Input type="email" value={form.emailPro} onChange={(e) => set('emailPro', e.target.value)} autoComplete="off" />
          </label>
          <label className="block">
            <FieldLabel hint="facultatif">Téléphone</FieldLabel>
            <Input type="tel" value={form.telephone} onChange={(e) => set('telephone', e.target.value)} autoComplete="off" />
          </label>
          <label className="block">
            <FieldLabel>Département *</FieldLabel>
            <Select value={form.departementId} onChange={(e) => set('departementId', e.target.value)}>
              <option value="">Choisir…</option>
              {(deps.data ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nom}
                </option>
              ))}
            </Select>
          </label>
          <label className="block">
            <FieldLabel>Rôle *</FieldLabel>
            <Select value={form.role} onChange={(e) => set('role', e.target.value)}>
              <option value="AGENT_CALL_CENTER">Agent call center</option>
              <option value="SUPERVISEUR_CALL_CENTER">Superviseur call center</option>
            </Select>
          </label>
        </div>
        <div>
          <FieldLabel>Langues parlées *</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {LANGUAGES.map((l) => {
              const on = langs.includes(l)
              return (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLangs(on ? langs.filter((x) => x !== l) : LANGUAGES.filter((x) => x === l || langs.includes(x)))}
                  className={`rounded-full px-3 py-1.5 text-[13px] font-semibold ring-1 transition ${on ? 'bg-ma-navy-700 text-white ring-ma-navy-700' : 'text-ink-3 ring-hairline hover:ring-ma-navy-700/40'}`}
                >
                  {LANGUAGE_LABEL[l]}
                </button>
              )
            })}
          </div>
        </div>
        {result && <Feedback tone={result.tone}>{result.text}</Feedback>}
      </div>
    </Modal>
  )
}
