import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Disc3, PhoneIncoming, PhoneOutgoing, Play } from 'lucide-react'
import { Segmented } from '../../components/ui/segmented'
import { Button } from '../../components/ui/button'
import { Feedback } from '../../components/ui/feedback'
import { Modal } from '../../components/ui/modal'
import { PageHeader } from '../../components/ui/page-header'
import { EmptyState } from '../../components/ui/scope-empty'
import { CellStack, Pagination, RowActions, Table, TableCard, TBody, Td, Th, THead, Tr } from '../../components/ui/table'
import { DateField, FilterBar, FilterSelect, SearchField } from '../../components/ui/toolbar'
import { callCenter, fmtDateTime, fmtDuration, ROLE_LABEL, type CallRow, type JournalFilters } from '../../lib/api/callcenter'
import { ApiError } from '../../lib/api/client'
import { useCallCenter } from '../../lib/callcenter/store'

/** Enregistrements des appels : réécoute réservée à la supervision, chaque écoute est tracée. */
export function RecordingsPage() {
  const tasks = useCallCenter((s) => s.tasks)
  const [f, setF] = useState<JournalFilters>({ page: 1, size: 25, recorded: true })
  const [playing, setPlaying] = useState<CallRow | null>(null)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const settings = useQuery({ queryKey: ['callcenter-settings'], queryFn: callCenter.settings })
  const agents = useQuery({ queryKey: ['callcenter-agents'], queryFn: callCenter.agents })
  const list = useQuery({ queryKey: ['callcenter-recordings', f], queryFn: () => callCenter.journal(f), placeholderData: keepPreviousData })
  const set = (patch: Partial<JournalFilters>) => setF((o) => ({ ...o, ...patch, page: patch.page ?? 1 }))
  const rows = list.data?.content ?? []

  useEffect(() => () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl)
  }, [audioUrl])

  if (!tasks.includes('SUPERVISE_CALLS')) {
    return (
      <div className="space-y-6">
        <PageHeader kicker="Call center agence" title="Enregistrements" />
        <Feedback tone="warning">La réécoute des appels est réservée à la supervision du call center.</Feedback>
      </div>
    )
  }

  async function play(row: CallRow) {
    setError(null)
    setPlaying(row)
    setAudioUrl(null)
    try {
      const data = await callCenter.recordingAudio(row.id)
      setAudioUrl(URL.createObjectURL(new Blob([data], { type: 'audio/webm' })))
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Lecture impossible.')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Call center agence"
        title="Enregistrements"
        subtitle={`Appels enregistrés, conservés ${settings.data ? `${settings.data.retentionMonths} mois` : ''} puis supprimés automatiquement. Chaque écoute est notée dans le déroulé de l’appel.`}
      />
      <FilterBar>
        <Segmented
          ariaLabel="Sens de l’appel"
          value={f.direction ?? ''}
          onChange={(direction) => set({ direction: direction || undefined })}
          options={[
            { value: '', label: 'Tous' },
            { value: 'INBOUND', label: 'Entrants' },
            { value: 'OUTBOUND', label: 'Sortants (rappels)' },
          ]}
        />
        <SearchField placeholder="Nom, téléphone ou note…" value={f.q ?? ''} onChange={(q) => set({ q })} />
        <DateField label="Du" value={f.from ?? ''} onChange={(e) => set({ from: e.target.value })} />
        <DateField label="Au" value={f.to ?? ''} onChange={(e) => set({ to: e.target.value })} />
        <FilterSelect value={f.agent ?? ''} active={Boolean(f.agent)} onChange={(e) => set({ agent: e.target.value })}>
          <option value="">Tous les agents</option>
          {(agents.data ?? []).map((a) => (
            <option key={a.email} value={a.email}>
              {a.name ?? a.email}
            </option>
          ))}
        </FilterSelect>
      </FilterBar>

      <TableCard
        footer={list.data && list.data.totalPages > 0 ? (
          <Pagination page={f.page} pageCount={list.data.totalPages} total={list.data.totalElements} pageSize={f.size} onPage={(page) => setF((o) => ({ ...o, page }))} onPageSize={(size) => set({ size })} unit="enregistrements" />
        ) : undefined}
        empty={!list.isLoading && rows.length === 0 ? <EmptyState icon={<Disc3 />} title="Aucun enregistrement" hint="Les appels sont enregistrés dès que le stockage est activé sur le serveur." /> : undefined}>
        <Table minWidth={820}>
          <THead>
            <Tr>
              <Th>Date</Th>
              <Th>Sens</Th>
              <Th>Appelant</Th>
              <Th>Agent</Th>
              <Th align="right">Durée</Th>
              <Th>Motif</Th>
              <Th align="right" />
            </Tr>
          </THead>
          <TBody>
            {rows.map((c) => (
              <Tr key={c.id}>
                <Td className="whitespace-nowrap">{fmtDateTime(c.createdAt)}</Td>
                <Td className="whitespace-nowrap">
                  {c.direction === 'OUTBOUND' ? (
                    <span className="inline-flex items-center gap-1.5 text-[13px] text-status-info">
                      <PhoneOutgoing size={14} /> Sortant
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[13px] text-status-success">
                      <PhoneIncoming size={14} /> Entrant
                    </span>
                  )}
                </Td>
                <Td>
                  <CellStack title={c.callerName ?? '—'} meta={`${ROLE_LABEL[c.callerRole ?? ''] ?? ''} · ${c.callerPhone ?? ''}`} />
                </Td>
                <Td>{c.agentName ?? '—'}</Td>
                <Td align="right">{fmtDuration(c.talkSeconds)}</Td>
                <Td>{c.reasonLabel ? `${c.reasonLabel}${c.reasonDetail ? ` : ${c.reasonDetail}` : ''}` : '—'}</Td>
                <Td align="right">
                  <RowActions>
                    <Button size="sm" variant="outline" onClick={() => play(c)}>
                      <Play size={14} /> Écouter
                    </Button>
                  </RowActions>
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </TableCard>

      <Modal open={Boolean(playing)} onClose={() => setPlaying(null)} title="Réécoute" subtitle={playing ? `${playing.callerName ?? ''} · ${fmtDateTime(playing.createdAt)} · ${playing.agentName ?? ''}` : undefined}>
        {error && <Feedback tone="danger">{error}</Feedback>}
        {!error && !audioUrl && <p className="text-[13.5px] text-ink-3">Chargement…</p>}
        {audioUrl && <audio controls autoPlay src={audioUrl} className="w-full" />}
        {playing?.note && <p className="mt-4 text-[13.5px] text-ink-2">{playing.note}</p>}
      </Modal>
    </div>
  )
}
