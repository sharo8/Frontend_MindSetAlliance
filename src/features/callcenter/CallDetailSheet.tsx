import { useEffect, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircle2,
  Clock,
  Disc3,
  Headphones,
  Hourglass,
  Languages,
  Pause,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Play,
  Timer,
  UserRound,
} from 'lucide-react'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Feedback } from '../../components/ui/feedback'
import { Modal } from '../../components/ui/modal'
import { callCenter, callStatusLabel, CALL_STATUS_TONE, fmtDateTime, fmtDuration, LANGUAGE_LABEL, parseCnnDate, type CallRow } from '../../lib/api/callcenter'
import { ApiError } from '../../lib/api/client'
import { useCallCenter } from '../../lib/callcenter/store'
import { CallerCardPanel, QualificationForm } from './shared'

const EVENT_LABEL: Record<string, string> = {
  QUEUED: 'Entrée en file d’attente',
  RINGING: 'Sonnerie chez l’agent',
  NO_ANSWER: 'Pas de réponse de l’agent',
  ANSWERED: 'Décroché',
  ENDED: 'Fin de l’appel',
  MISSED: 'Appel manqué',
  ABANDONED: 'Raccroché pendant l’attente',
  CLOSED: 'Reçu hors horaires',
  QUALIFIED: 'Motif enregistré',
  CALLBACK_REQUESTED: 'Demande de rappel',
  CALLBACK_STARTED: 'Rappel lancé',
  CALLBACK_DONE: 'Rappel abouti',
  CALLBACK_NO_ANSWER: 'Rappel sans réponse',
  DIALING: 'Rappel : le téléphone sonne',
  NOT_REACHED: 'Sans réponse',
  HOLD: 'Mis en attente',
  RESUMED: 'Reprise après l’attente',
  RECORDED: 'Enregistrement reçu',
  RECORDING_PLAYED: 'Enregistrement écouté',
  RECORDING_DELETED: 'Enregistrement supprimé (conservation)',
}
const EVENT_TONE: Record<string, string> = {
  ANSWERED: 'bg-status-success',
  CALLBACK_DONE: 'bg-status-success',
  QUALIFIED: 'bg-status-success',
  MISSED: 'bg-status-danger',
  ABANDONED: 'bg-status-danger',
  NOT_REACHED: 'bg-status-danger',
  CALLBACK_NO_ANSWER: 'bg-status-danger',
  HOLD: 'bg-status-warning',
  CLOSED: 'bg-ink-3',
}

function Tile({ icon, label, value, wide }: { icon: ReactNode; label: string; value: ReactNode; wide?: boolean }) {
  return (
    <div className={`${wide ? 'sm:col-span-2 ' : ''}flex items-start gap-3 rounded-[16px] bg-ink/[0.035] px-3.5 py-3 dark:bg-white/[0.04]`}>
      <span className="mt-0.5 text-ink-3">{icon}</span>
      <div className="min-w-0">
        <p className="text-[11.5px] font-medium uppercase tracking-wide text-ink-3">{label}</p>
        <p className="break-words text-[14px] font-semibold leading-snug text-ink">{value}</p>
      </div>
    </div>
  )
}

function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="rounded-[20px] bg-surface p-4 ring-1 ring-hairline">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-[12.5px] font-bold uppercase tracking-wide text-ink-3">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

/** Fiche détaillée d'un appel : en-tête avec actions, chiffres clés, appelant, déroulé, qualification. */
export function CallDetailSheet({ callId, onClose }: { callId: string | null; onClose: () => void }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const tasks = useCallCenter((s) => s.tasks)
  const desk = useCallCenter((s) => s.desk)
  const detail = useQuery({ queryKey: ['callcenter-call', callId], queryFn: () => callCenter.detail(callId!), enabled: Boolean(callId) })
  const [message, setMessage] = useState<{ tone: 'success' | 'danger' | 'warning'; text: string } | null>(null)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [loadingAudio, setLoadingAudio] = useState(false)
  useEffect(() => {
    setMessage(null)
    setAudioUrl(null)
  }, [callId])
  useEffect(() => () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl)
  }, [audioUrl])

  const d = detail.data
  const c = d?.call
  const canCall = tasks.includes('ANSWER_CALLS') && Boolean(c?.callerId) && !desk?.current
  const canListen = tasks.includes('SUPERVISE_CALLS') && Boolean(c?.hasRecording)

  async function callBack(row: CallRow) {
    setMessage(null)
    try {
      // Chaque rappel ouvre son propre journal, rattaché à l'appel d'où il part.
      const call = await callCenter.callback(row.id)
      if (call.call.status === 'MISSED') {
        setMessage({ tone: 'warning', text: 'Sans réponse : l’utilisateur est injoignable. Le rappel est noté dans le journal et passe « à rappeler ».' })
        await queryClient.invalidateQueries({ queryKey: ['callcenter-journal'] })
        void detail.refetch()
        return
      }
      if (desk) useCallCenter.getState().setDesk({ ...desk, current: call })
      await queryClient.invalidateQueries({ queryKey: ['callcenter-desk'] })
      onClose()
      navigate('/call-center/poste')
    } catch (e) {
      setMessage({ tone: 'danger', text: e instanceof ApiError ? e.message : 'Rappel impossible.' })
    }
  }

  async function listen(row: CallRow) {
    setLoadingAudio(true)
    try {
      const data = await callCenter.recordingAudio(row.id)
      setAudioUrl(URL.createObjectURL(new Blob([data], { type: 'audio/webm' })))
    } catch (e) {
      setMessage({ tone: 'danger', text: e instanceof ApiError ? e.message : 'Lecture impossible.' })
    } finally {
      setLoadingAudio(false)
    }
  }

  const lost = c && (c.status === 'MISSED' || c.status === 'ABANDONED')
  const Icon = c?.direction === 'OUTBOUND' ? PhoneOutgoing : lost ? PhoneMissed : PhoneIncoming
  const iconTone = c?.direction === 'OUTBOUND' ? 'bg-status-info/12 text-status-info' : lost ? 'bg-status-danger/10 text-status-danger' : 'bg-status-success/12 text-status-success'
  const when = parseCnnDate(c?.createdAt)

  return (
    <Modal open={Boolean(callId)} onClose={onClose} title="Fiche de l’appel" size="xl">
      {!d || !c ? (
        <p className="py-10 text-center text-[13.5px] text-ink-3">Chargement…</p>
      ) : (
        <div className="space-y-5">
          {/* En-tête : qui, quoi, et les actions */}
          <div className="flex flex-col gap-4 rounded-[22px] bg-ink/[0.035] p-4 dark:bg-white/[0.04] sm:flex-row sm:items-center">
            <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${iconTone}`}>
              <Icon size={22} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[19px] font-bold tracking-[-0.02em] text-ink">{c.callerName ?? 'Utilisateur'}</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <Badge tone={CALL_STATUS_TONE[c.status]} dot>
                  {callStatusLabel(c)}
                </Badge>
                <Badge tone={c.direction === 'OUTBOUND' ? 'info' : 'muted'}>{c.direction === 'OUTBOUND' ? 'Rappel (sortant)' : 'Appel reçu (entrant)'}</Badge>
                {(c.callbackAttempts ?? 0) > 0 && c.callbackStatus === 'TO_CALL' && (
                  <Badge tone="danger">
                    {c.callbackAttempts} essai{(c.callbackAttempts ?? 0) > 1 ? 's' : ''} sans réponse
                  </Badge>
                )}
                {c.callbackStatus === 'TO_CALL' && <Badge tone="danger">À rappeler</Badge>}
                {c.callbackStatus === 'DONE' && <Badge tone="success">Rappelé</Badge>}
                {c.hasRecording && (
                  <Badge tone="muted">
                    <Disc3 size={12} /> Enregistré
                  </Badge>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {canListen && (
                <Button variant="outline" onClick={() => listen(c)} disabled={loadingAudio}>
                  <Play size={15} /> {loadingAudio ? 'Chargement…' : 'Écouter'}
                </Button>
              )}
              {tasks.includes('ANSWER_CALLS') && (
                <Button variant="navy" onClick={() => callBack(c)} disabled={!canCall}>
                  <PhoneCall size={15} /> Rappeler
                </Button>
              )}
            </div>
          </div>
          {message && <Feedback tone={message.tone}>{message.text}</Feedback>}
          {audioUrl && <audio controls autoPlay src={audioUrl} className="w-full" />}

          {/* Chiffres clés */}
          <div className="grid gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
            <Tile
              wide
              icon={<Clock size={16} />}
              label="Date et heure"
              value={
                when
                  ? `${when.toLocaleDateString('fr-FR', { timeZone: 'Africa/Kinshasa', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} à ${when.toLocaleTimeString('fr-FR', { timeZone: 'Africa/Kinshasa', hour: '2-digit', minute: '2-digit' })}`
                  : '—'
              }
            />
            <Tile icon={<Headphones size={16} />} label="Agent" value={c.agentName ?? '—'} />
            <Tile icon={<Hourglass size={16} />} label="Attente" value={fmtDuration(c.waitSeconds)} />
            <Tile icon={<Timer size={16} />} label="Durée" value={fmtDuration(c.talkSeconds)} />
            <Tile icon={<Pause size={16} />} label="Mise en attente" value={c.holdSeconds ? fmtDuration(c.holdSeconds) : 'Aucune'} />
            <Tile icon={<Languages size={16} />} label="Langue" value={c.language ? LANGUAGE_LABEL[c.language] : '—'} />
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.05fr_1fr]">
            <div className="space-y-4">
              <Section title="Appelant" action={<UserRound size={15} className="text-ink-3" />}>
                <CallerCardPanel card={d.caller} fallbackName={c.callerName} fallbackPhone={c.callerPhone} language={c.language} />
              </Section>
              <Section title="Déroulé de l’appel">
                <ol className="relative space-y-3 pl-5 before:absolute before:bottom-1 before:left-[5px] before:top-1 before:w-px before:bg-hairline">
                  {d.events.map((e, i) => (
                    <li key={i} className="relative">
                      <span className={`absolute -left-5 top-1.5 h-[11px] w-[11px] rounded-full ring-2 ring-surface ${EVENT_TONE[e.type] ?? 'bg-status-info'}`} />
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <span className="text-[13.5px] font-semibold text-ink">{EVENT_LABEL[e.type] ?? e.type}</span>
                        <span className="text-[12px] tabular-nums text-ink-3">{fmtDateTime(e.at)}</span>
                      </div>
                      {(e.detail || e.agentEmail) && (
                        <p className="text-[12.5px] text-ink-3">
                          {e.detail}
                          {e.detail && e.agentEmail ? ' · ' : ''}
                          {e.agentEmail}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              </Section>
            </div>
            <div className="space-y-4">
              {(c.callbackStatus !== 'NONE' || (c.callbackAttempts ?? 0) > 0) && (
                <Section title="Suivi">
                  <div className="space-y-1.5 text-[13.5px]">
                    <p className="flex items-center gap-2 text-ink">
                      {c.callbackStatus === 'DONE' ? <CheckCircle2 size={16} className="text-status-success" /> : <PhoneMissed size={16} className="text-status-danger" />}
                      {c.callbackStatus === 'DONE' ? `Rappelé${c.callbackAt ? ` le ${fmtDateTime(c.callbackAt)}` : ''}` : 'À rappeler'}
                    </p>
                    {(c.callbackAttempts ?? 0) > 0 && (
                      <p className="text-ink-2">
                        {c.callbackAttempts} rappel{(c.callbackAttempts ?? 0) > 1 ? 's' : ''} sans réponse
                        {c.lastCallbackAttemptAt ? ` · dernier le ${fmtDateTime(c.lastCallbackAttemptAt)}` : ''}
                      </p>
                    )}
                    {c.lastCallbackResult && <p className="text-[12.5px] text-ink-3">{c.lastCallbackResult}</p>}
                  </div>
                </Section>
              )}
              <Section title="Motif et note">
                {tasks.includes('MANAGE_CALL_LOG') || tasks.includes('ANSWER_CALLS') ? (
                  <QualificationForm call={c} card={d.caller} compact onDone={() => void detail.refetch()} />
                ) : (
                  <p className="text-[13.5px] text-ink-2">
                    {c.reasonLabel ? `${c.reasonLabel}${c.reasonDetail ? ` : ${c.reasonDetail}` : ''}` : 'Pas de motif'}
                    {c.note ? ` — ${c.note}` : ''}
                  </p>
                )}
              </Section>
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}
