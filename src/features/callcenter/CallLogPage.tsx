import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ChevronRight, Disc3, PhoneIncoming, PhoneMissed, PhoneOutgoing } from 'lucide-react'
import { Segmented } from '../../components/ui/segmented'
import { Badge } from '../../components/ui/badge'
import { PageHeader } from '../../components/ui/page-header'
import { EmptyState } from '../../components/ui/scope-empty'
import { Pagination, Table, TableCard, TBody, Td, Th, THead, Tr } from '../../components/ui/table'
import { DateField, FilterBar, FilterSelect, SearchField } from '../../components/ui/toolbar'
import {
  callStatusLabel,
  CALL_STATUS_TONE,
  callCenter,
  fmtDuration,
  LANGUAGE_LABEL,
  parseCnnDate,
  ROLE_LABEL,
  type JournalFilters,
} from '../../lib/api/callcenter'
import { useCallCenter } from '../../lib/callcenter/store'
import { CallDetailSheet } from './CallDetailSheet'


/** Pastille d'initiales (appelant, agent). */
function Initials({ name, small }: { name: string | null | undefined; small?: boolean }) {
  const letters = (name ?? '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-ma-navy-700/10 font-bold text-ma-navy-700 dark:bg-white/[0.1] dark:text-ink ${small ? 'h-7 w-7 text-[11px]' : 'h-9 w-9 text-[12.5px]'}`}>
      {letters || '?'}
    </span>
  )
}

/** Journal de tous les appels du call center, avec le déroulé de chacun. */
export function CallLogPage() {
  const tasks = useCallCenter((s) => s.tasks)
  const [f, setF] = useState<JournalFilters>({ page: 1, size: 25 })
  const [openId, setOpenId] = useState<string | null>(null)
  const reasons = useQuery({ queryKey: ['callcenter-reasons'], queryFn: callCenter.reasons, staleTime: Infinity })
  const agents = useQuery({ queryKey: ['callcenter-agents'], queryFn: callCenter.agents, enabled: tasks.includes('SUPERVISE_CALLS') || tasks.includes('VIEW_CALLCENTER') })
  const list = useQuery({ queryKey: ['callcenter-journal', f], queryFn: () => callCenter.journal(f), placeholderData: keepPreviousData, refetchInterval: 15_000 })
  const set = (patch: Partial<JournalFilters>) => setF((old) => ({ ...old, ...patch, page: patch.page ?? 1 }))
  const rows = list.data?.content ?? []

  const tab = f.callback === 'TO_CALL' ? 'TO_CALL' : (f.status ?? '')
  const setTab = (v: string) => set(v === 'TO_CALL' ? { status: undefined, callback: 'TO_CALL' } : { status: v || undefined, callback: undefined })

  return (
    <div className="space-y-5">
      <PageHeader kicker="Call center agence" title="Journal des appels" subtitle="Chaque appel est répertorié : attente, agent, durée, motif, note et rappel." />

      <div className="flex flex-col gap-3">
        <Segmented
          ariaLabel="État des appels"
          value={tab}
          onChange={setTab}
          options={[
            { value: '', label: 'Tous' },
            { value: 'COMPLETED', label: 'Traités' },
            { value: 'MISSED', label: 'Manqués' },
            { value: 'ABANDONED', label: 'Raccrochés' },
            { value: 'CLOSED', label: 'Hors horaires' },
            { value: 'TO_CALL', label: 'À rappeler' },
          ]}
        />
        <FilterBar>
          <SearchField placeholder="Nom, téléphone ou note…" value={f.q ?? ''} onChange={(q) => set({ q })} className="sm:max-w-[20rem]" />
          <DateField label="Du" value={f.from ?? ''} onChange={(e) => set({ from: e.target.value })} />
          <DateField label="Au" value={f.to ?? ''} onChange={(e) => set({ to: e.target.value })} />
          <FilterSelect className="!w-auto flex-none" value={f.reason ?? ''} active={Boolean(f.reason)} onChange={(e) => set({ reason: e.target.value })}>
            <option value="">Tous les motifs</option>
            {(reasons.data ?? []).map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </FilterSelect>
          {agents.data && (
            <FilterSelect className="!w-auto flex-none" value={f.agent ?? ''} active={Boolean(f.agent)} onChange={(e) => set({ agent: e.target.value })}>
              <option value="">Tous les agents</option>
              {agents.data.map((a) => (
                <option key={a.email} value={a.email}>
                  {a.name ?? a.email}
                </option>
              ))}
            </FilterSelect>
          )}
          <FilterSelect className="!w-auto flex-none" value={f.direction ?? ''} active={Boolean(f.direction)} onChange={(e) => set({ direction: e.target.value })}>
            <option value="">Reçus et rappels</option>
            <option value="INBOUND">Appels reçus</option>
            <option value="OUTBOUND">Rappels</option>
          </FilterSelect>
        </FilterBar>
      </div>

      <TableCard
        footer={list.data && list.data.totalPages > 0 ? (
          <Pagination
            page={f.page}
            pageCount={list.data.totalPages}
            total={list.data.totalElements}
            pageSize={f.size}
            onPage={(page) => setF((o) => ({ ...o, page }))}
            onPageSize={(size) => set({ size })}
            unit="appels"
          />
        ) : undefined}
        empty={!list.isLoading && rows.length === 0 ? <EmptyState icon={<PhoneIncoming />} title="Aucun appel" hint="Aucun appel ne correspond à ces filtres." /> : undefined}>
        <Table minWidth={900} className="table-fixed">
          <THead>
            <Tr>
              <Th className="w-[118px]">Appel</Th>
              <Th className="w-[24%]">Appelant</Th>
              <Th className="w-[112px]">État</Th>
              <Th className="w-[15%]">Agent</Th>
              <Th align="right" className="w-[104px]">Durée</Th>
              <Th>Motif</Th>
              <Th className="w-[118px]">Suivi</Th>
              <Th className="w-8" />
            </Tr>
          </THead>
          <TBody>
            {rows.map((c) => {
              const lost = c.status === 'MISSED' || c.status === 'ABANDONED'
              const Icon = c.direction === 'OUTBOUND' ? PhoneOutgoing : lost ? PhoneMissed : PhoneIncoming
              const iconTone = c.direction === 'OUTBOUND' ? 'bg-status-info/12 text-status-info' : lost ? 'bg-status-danger/10 text-status-danger' : 'bg-status-success/12 text-status-success'
              const d = parseCnnDate(c.createdAt)
              return (
                <Tr key={c.id} onClick={() => setOpenId(c.id)} accent={c.callbackStatus === 'TO_CALL' ? 'danger' : undefined}>
                  <Td className="whitespace-nowrap">
                    <div className="flex items-center gap-3">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${iconTone}`}>
                        <Icon size={16} />
                      </span>
                      <div className="leading-tight">
                        <p className="text-[13.5px] font-semibold text-ink">{d ? d.toLocaleDateString('fr-FR', { timeZone: 'Africa/Kinshasa', day: '2-digit', month: 'short' }) : '—'}</p>
                        <p className="text-[12px] tabular-nums text-ink-3">
                          {d ? d.toLocaleTimeString('fr-FR', { timeZone: 'Africa/Kinshasa', hour: '2-digit', minute: '2-digit' }) : ''}
                          {c.direction === 'OUTBOUND' ? ' · rappel' : ''}
                        </p>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <div className="flex min-w-0 items-center gap-3">
                      <Initials name={c.callerName} />
                      <div className="min-w-0 leading-tight">
                        <p className="truncate text-[13.5px] font-semibold text-ink">{c.callerName ?? '—'}</p>
                        <p className="truncate text-[12px] text-ink-3">
                          {ROLE_LABEL[c.callerRole ?? ''] ?? c.callerRole ?? ''}
                          {c.callerPhone ? ` · ${c.callerPhone}` : ''}
                        </p>
                      </div>
                      {c.language && (
                        <span className="shrink-0 rounded-md bg-ink/[0.05] px-1.5 py-0.5 text-[10.5px] font-bold uppercase text-ink-2 dark:bg-white/[0.07]" title={LANGUAGE_LABEL[c.language]}>
                          {c.language}
                        </span>
                      )}
                    </div>
                  </Td>
                  <Td>
                    <Badge tone={CALL_STATUS_TONE[c.status]} dot>
                      {callStatusLabel(c)}
                    </Badge>
                  </Td>
                  <Td>
                    {c.agentName ? (
                      <div className="flex min-w-0 items-center gap-2">
                        <Initials name={c.agentName} small />
                        <span className="truncate text-[13px] text-ink">{c.agentName}</span>
                      </div>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </Td>
                  <Td align="right" className="whitespace-nowrap">
                    <p className="text-[13.5px] font-semibold tabular-nums text-ink">{c.talkSeconds != null ? fmtDuration(c.talkSeconds) : '—'}</p>
                    <p className="text-[12px] tabular-nums text-ink-3">attente {fmtDuration(c.waitSeconds)}</p>
                  </Td>
                  <Td className="min-w-0">
                    {c.reasonLabel ? (
                      <div className="leading-tight">
                        <p className="truncate text-[13.5px] text-ink">{c.reasonLabel}</p>
                        <p className="truncate text-[12px] text-ink-3">
                          {c.reasonDetail ?? (c.relatedOrderReference ? `Course ${c.relatedOrderReference}` : c.concernsOrder === false ? 'Sans course' : c.note ?? '')}
                        </p>
                      </div>
                    ) : c.status === 'COMPLETED' || c.direction === 'OUTBOUND' ? (
                      <Badge tone="warning">À qualifier</Badge>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </Td>
                  <Td>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {c.callbackStatus === 'TO_CALL' && <Badge tone="danger">À rappeler</Badge>}
                      {c.callbackStatus === 'TO_CALL' && (c.callbackAttempts ?? 0) > 0 && (
                        <span className="text-[11.5px] font-semibold text-status-danger" title={c.lastCallbackResult ?? undefined}>
                          {c.callbackAttempts} essai{(c.callbackAttempts ?? 0) > 1 ? 's' : ''} sans réponse
                        </span>
                      )}
                      {c.callbackStatus === 'DONE' && <Badge tone="success">Rappelé</Badge>}
                      {c.hasRecording && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-ink/[0.05] px-2 py-0.5 text-[11.5px] font-semibold text-ink-2 dark:bg-white/[0.07]" title="Appel enregistré">
                          <Disc3 size={12} /> Enregistré
                        </span>
                      )}
                      {c.callbackStatus === 'NONE' && !c.hasRecording && <span className="text-ink-3">—</span>}
                    </div>
                  </Td>
                  <Td align="right" className="w-8 pl-0">
                    <ChevronRight size={16} className="text-ink-3" aria-hidden />
                  </Td>
                </Tr>
              )
            })}
          </TBody>
        </Table>
      </TableCard>

      <CallDetailSheet callId={openId} onClose={() => setOpenId(null)} />
    </div>
  )
}
