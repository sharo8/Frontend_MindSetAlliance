import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Check, PhoneCall, PhoneMissed } from 'lucide-react'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Feedback } from '../../components/ui/feedback'
import { FieldLabel, Select, Textarea } from '../../components/ui/input'
import { Modal } from '../../components/ui/modal'
import { PageHeader } from '../../components/ui/page-header'
import { EmptyState } from '../../components/ui/scope-empty'
import { CellStack, Pagination, RowActions, Table, TableCard, TBody, Td, Th, THead, Tr } from '../../components/ui/table'
import { Segmented } from '../../components/ui/segmented'
import { callStatusLabel, CALL_STATUS_TONE, callCenter, fmtDateTime, fmtDuration, ROLE_LABEL, type CallRow } from '../../lib/api/callcenter'
import { ApiError } from '../../lib/api/client'
import { useCallCenter } from '../../lib/callcenter/store'

/** Appels manqués, abandonnés ou reçus hors horaires : à rappeler. */
export function CallbacksPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const tasks = useCallCenter((s) => s.tasks)
  const desk = useCallCenter((s) => s.desk)
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(25)
  const [done, setDone] = useState<CallRow | null>(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const list = useQuery({ queryKey: ['callcenter-callbacks', page, size], queryFn: () => callCenter.callbacks(page, size), refetchInterval: 15_000 })
  const rows = list.data?.content ?? []
  const canCall = tasks.includes('ANSWER_CALLS')
  const supervisor = tasks.includes('SUPERVISE_CALLS')
  const [mine, setMine] = useState<'all' | 'mine'>('all')
  const agents = useQuery({ queryKey: ['callcenter-agents'], queryFn: callCenter.agents, enabled: supervisor, staleTime: 30_000 })
  const me = desk?.agent.email
  const shown = mine === 'mine' && me ? rows.filter((r) => r.assignedAgent === me) : rows
  async function assign(row: CallRow, agentEmail: string) {
    setError(null)
    try {
      await callCenter.assign(row.id, agentEmail || null)
      await queryClient.invalidateQueries({ queryKey: ['callcenter-callbacks'] })
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Attribution impossible.')
    }
  }
  const busy = Boolean(desk?.current)

  async function callBack(row: CallRow) {
    setError(null)
    try {
      const call = await callCenter.callback(row.id)
      if (call.call.status === 'MISSED') {
        // Injoignable : noté sur la fiche, l'appel reste à rappeler.
        setError(`Sans réponse : ${call.call.lastCallbackResult ?? 'l\u2019utilisateur est injoignable'}. C\u2019est noté sur la fiche de l\u2019appel.`)
        await queryClient.invalidateQueries({ queryKey: ['callcenter-callbacks'] })
        return
      }
      if (desk) useCallCenter.getState().setDesk({ ...desk, current: call })
      await queryClient.invalidateQueries({ queryKey: ['callcenter-desk'] })
      navigate('/call-center/poste')
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Rappel impossible.')
    }
  }

  async function markDone() {
    if (!done) return
    try {
      await callCenter.callbackDone(done.id, note.trim() || undefined)
      setDone(null)
      setNote('')
      await queryClient.invalidateQueries({ queryKey: ['callcenter-callbacks'] })
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Enregistrement impossible.')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Call center agence"
        title="À rappeler"
        subtitle="Le rappel passe par l’application : le téléphone de l’utilisateur sonne avec l’écran d’appel habituel, au nom de « Support Colis na Nga »."
      />
      {error && <Feedback tone="danger">{error}</Feedback>}
      {canCall && me && (
        <Segmented
          ariaLabel="Rappels"
          value={mine}
          onChange={setMine}
          options={[
            { value: 'all', label: 'Tous les rappels' },
            { value: 'mine', label: `Confiés à moi (${rows.filter((r) => r.assignedAgent === me).length})` },
          ]}
        />
      )}
      <TableCard
        footer={list.data && list.data.totalPages > 0 ? (
          <Pagination page={page} pageCount={list.data.totalPages} total={list.data.totalElements} pageSize={size} onPage={setPage} onPageSize={setSize} unit="appels" />
        ) : undefined}
        empty={!list.isLoading && rows.length === 0 ? <EmptyState icon={<PhoneMissed />} title="Aucun appel à rappeler" /> : undefined}>
        <Table minWidth={820}>
          <THead>
            <Tr>
              <Th>Reçu le</Th>
              <Th>Appelant</Th>
              <Th>Ce qui s’est passé</Th>
              <Th align="right">Attente</Th>
              <Th>Confié à</Th>
              <Th align="right" />
            </Tr>
          </THead>
          <TBody>
            {shown.map((c) => (
              <Tr key={c.id}>
                <Td className="whitespace-nowrap">{fmtDateTime(c.createdAt)}</Td>
                <Td>
                  <CellStack title={c.callerName ?? '—'} meta={`${ROLE_LABEL[c.callerRole ?? ''] ?? ''} · ${c.callerPhone ?? ''}`} />
                </Td>
                <Td>
                  <Badge tone={CALL_STATUS_TONE[c.status]} dot>
                    {callStatusLabel(c)}
                  </Badge>
                  {(c.callbackAttempts ?? 0) > 0 && (
                    <p className="mt-1 text-[12px] text-status-danger">
                      {c.callbackAttempts} rappel{(c.callbackAttempts ?? 0) > 1 ? 's' : ''} sans réponse · {c.lastCallbackResult}
                    </p>
                  )}
                </Td>
                <Td align="right">{fmtDuration(c.waitSeconds)}</Td>
                <Td>
                  {supervisor ? (
                    <Select value={c.assignedAgent ?? ''} onChange={(e) => assign(c, e.target.value)} aria-label="Confier à un agent" className="!h-9 min-w-[160px]">
                      <option value="">Personne</option>
                      {(agents.data ?? []).map((a) => (
                        <option key={a.email} value={a.email}>
                          {a.name ?? a.email}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <span className="text-[13px] text-ink-2">{c.assignedAgentName ?? '—'}</span>
                  )}
                </Td>
                <Td align="right">
                  <RowActions>
                    {canCall && (
                      <Button size="sm" variant="navy" disabled={busy || !c.callerId} onClick={() => callBack(c)}>
                        <PhoneCall size={14} /> Rappeler
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => setDone(c)}>
                      <Check size={14} /> Fait
                    </Button>
                  </RowActions>
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      </TableCard>

      <Modal
        open={Boolean(done)}
        onClose={() => setDone(null)}
        title="Rappel fait"
        subtitle={done ? `${done.callerName ?? ''} · ${done.callerPhone ?? ''}` : undefined}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDone(null)}>
              Annuler
            </Button>
            <Button onClick={markDone}>Enregistrer</Button>
          </div>
        }
      >
        <FieldLabel hint="facultatif">Note</FieldLabel>
        <Textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Rappelé par téléphone, demande traitée…" />
      </Modal>
    </div>
  )
}
