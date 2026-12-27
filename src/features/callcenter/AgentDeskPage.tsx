import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Clock, Headphones, Mic, MicOff, Pause, PhoneCall, PhoneOff, PhoneMissed, Play, SkipForward } from 'lucide-react'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Card, CardBody } from '../../components/ui/card'
import { Feedback } from '../../components/ui/feedback'
import { PageHeader } from '../../components/ui/page-header'
import { SectionCard } from '../../components/ui/toolbar'
import {
  AGENT_STATUS_LABEL,
  AGENT_STATUS_TONE,
  callCenter,
  fmtDateTime,
  LANGUAGE_LABEL,
  parseCnnDate,
  type AgentStatus,
} from '../../lib/api/callcenter'
import { ApiError } from '../../lib/api/client'
import { setHold, setMuted as setMicMuted } from '../../lib/callcenter/agora-web'
import { useCallCenter } from '../../lib/callcenter/store'
import { CallerCardPanel, QualificationForm } from './shared'

const CHOICES: AgentStatus[] = ['AVAILABLE', 'PAUSE', 'UNAVAILABLE']

function useTicker(from: string | null | undefined) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!from) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [from])
  const start = parseCnnDate(from ?? null)
  if (!start) return null
  const s = Math.max(0, Math.floor((now - start.getTime()) / 1000))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

/**
 * Après-appel : 1 min (prolongeable une fois de 30 s) pour compléter la fiche. Aucun appel n'est
 * distribué ; l'agent redevient disponible tout seul à la fin du compte à rebours.
 */
function WrapUpBanner({ until, extended }: { until: string | null; extended: boolean }) {
  const queryClient = useQueryClient()
  const [now, setNow] = useState(() => Date.now())
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(id)
  }, [])
  const end = parseCnnDate(until)?.getTime() ?? now
  const left = Math.max(0, Math.ceil((end - now) / 1000))
  const total = extended ? 90 : 60
  const [skipping, setSkipping] = useState(false)
  // « Passer » : l'agent a fini (ou n'a pas besoin de la pause) et redevient disponible tout de suite.
  async function skip() {
    setError(null)
    setSkipping(true)
    try {
      await callCenter.endWrapUp()
      await queryClient.invalidateQueries({ queryKey: ['callcenter-desk'] })
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Impossible de passer l\u2019après-appel.')
    } finally {
      setSkipping(false)
    }
  }
  async function extend() {
    setError(null)
    try {
      await callCenter.extendWrapUp()
      await queryClient.invalidateQueries({ queryKey: ['callcenter-desk'] })
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Prolongation impossible.')
    }
  }
  return (
    <div className="overflow-hidden rounded-[20px] bg-status-warning/10 ring-1 ring-status-warning/30">
      <div className="flex flex-wrap items-center gap-4 px-5 py-4">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-status-warning/15 text-[17px] font-bold tabular-nums text-status-warning">
          {left}s
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold text-ink">Après-appel : complétez la fiche</p>
          <p className="text-[13px] text-ink-2">
            Aucun appel ne vous est envoyé pendant ce temps. Vous redevenez disponible automatiquement à la fin du décompte,
            ou tout de suite avec « Passer ».
          </p>
          {error && <p className="mt-1 text-[12.5px] text-status-danger">{error}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={extend} disabled={extended || left === 0 || skipping}>
            {extended ? '+30 s déjà utilisées' : '+30 s'}
          </Button>
          <Button variant="navy" onClick={skip} disabled={skipping || left === 0} className="!bg-status-success">
            <SkipForward className="h-4 w-4" />
            {skipping ? 'Un instant…' : 'Passer · disponible'}
          </Button>
        </div>
      </div>
      <div className="h-1.5 bg-status-warning/15">
        <div className="h-full bg-status-warning transition-[width] duration-500" style={{ width: `${Math.min(100, (left / total) * 100)}%` }} />
      </div>
    </div>
  )
}

/** Poste de l'agent : état, appel en cours avec la fiche de l'appelant, motif et note. */
export function AgentDeskPage() {
  const queryClient = useQueryClient()
  const { desk, deskError, tasks, muted, setMuted, wrapUp, setWrapUp } = useCallCenter()
  const [error, setError] = useState<string | null>(null)
  const current = desk?.current ?? null
  const timer = useTicker(current?.call.answeredAt ?? current?.call.createdAt)
  const [holdBusy, setHoldBusy] = useState(false)
  const onHold = Boolean(current?.call.onHold)

  if (!tasks.includes('ANSWER_CALLS')) {
    return (
      <div className="space-y-6">
        <PageHeader kicker="Call center agence" title="Poste agent" />
        <Feedback tone="warning">La tâche « Répondre aux appels » ne vous est pas confiée. Demandez-la à l’administration.</Feedback>
      </div>
    )
  }

  async function changeStatus(status: AgentStatus) {
    setError(null)
    try {
      await callCenter.setStatus(status)
      await queryClient.invalidateQueries({ queryKey: ['callcenter-desk'] })
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Changement d’état impossible.')
    }
  }

  async function toggleHold() {
    if (!current) return
    setHoldBusy(true)
    try {
      await callCenter.hold(current.call.id, !onHold)
      await setHold(!onHold, muted)
      await queryClient.invalidateQueries({ queryKey: ['callcenter-desk'] })
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Mise en attente impossible.')
    } finally {
      setHoldBusy(false)
    }
  }

  async function hangUp() {
    if (!current) return
    await callCenter.end(current.call.id).catch(() => undefined)
    await queryClient.invalidateQueries({ queryKey: ['callcenter-desk'] })
  }

  const status = desk?.agent.status ?? 'UNAVAILABLE'
  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Call center agence"
        title="Poste agent"
        subtitle="Restez sur cet espace pendant votre service : les appels sonnent sur toutes les pages du call center."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={AGENT_STATUS_TONE[status]} dot>
              {AGENT_STATUS_LABEL[status]}
            </Badge>
            {CHOICES.map((s) => (
              <Button key={s} size="sm" variant={status === s ? 'navy' : 'outline'} disabled={status === 'ON_CALL' || (s === 'AVAILABLE' && (status === 'WRAP_UP' || (desk?.agent.languages.length ?? 0) === 0))} onClick={() => changeStatus(s)}>
                {AGENT_STATUS_LABEL[s]}
              </Button>
            ))}
          </div>
        }
      />

      {deskError && <Feedback tone="danger">{deskError}</Feedback>}
      {desk?.agent.status === 'WRAP_UP' && <WrapUpBanner until={desk.agent.wrapUpUntil} extended={desk.agent.wrapUpExtended} />}
      {error && <Feedback tone="danger">{error}</Feedback>}
      {desk && !desk.audioReady && <Feedback tone="warning">L’audio n’est pas configuré sur le serveur Colis na Nga (identifiants Agora).</Feedback>}
      {desk && !desk.open && (
        <Feedback tone="warning">
          {desk.closedReason === 'PAUSE' ? 'Pause du call center' : 'Call center fermé'} : les appels sont notés et placés dans « À rappeler ».
          {desk.nextOpening ? ` Réouverture : ${new Date(desk.nextOpening).toLocaleString('fr-FR', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}.` : ''}
        </Feedback>
      )}

      {desk && desk.agent.languages.length === 0 && (
        <Feedback tone="warning">
          Indiquez d’abord les langues que vous parlez dans{' '}
          <Link to="/compte" className="font-semibold underline">
            Mon compte
          </Link>{' '}
          : c’est obligatoire pour passer « Disponible ».
        </Feedback>
      )}
      {desk && desk.agent.languages.length > 0 && (
        <p className="text-[13px] text-ink-3">
          Langues : <span className="font-semibold text-ink-2">{desk.agent.languages.map((l) => LANGUAGE_LABEL[l]).join(', ')}</span> ·{' '}
          <Link to="/compte" className="underline">
            modifier
          </Link>
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardBody className="flex items-center gap-3">
            <Clock className="text-ink-3" size={20} />
            <div>
              <p className="text-[12px] text-ink-3">En file d’attente</p>
              <p className="text-[22px] font-bold text-ink">{desk?.queueSize ?? 0}</p>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center gap-3">
            <PhoneMissed className="text-ink-3" size={20} />
            <div>
              <p className="text-[12px] text-ink-3">À rappeler</p>
              <p className="text-[22px] font-bold text-ink">{desk?.callbacksToDo ?? 0}</p>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center gap-3">
            <Headphones className="text-ink-3" size={20} />
            <div>
              <p className="text-[12px] text-ink-3">Mon état depuis</p>
              <p className="text-[15px] font-semibold text-ink">{fmtDateTime(desk?.agent.statusSince)}</p>
            </div>
          </CardBody>
        </Card>
      </div>

      {current ? (
        <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
          <SectionCard
            title={current.call.status === 'DIALING' ? 'Rappel en cours…' : onHold ? 'En attente' : 'En communication'}
            subtitle={timer ? `Durée ${timer}` : undefined}
            icon={<PhoneCall size={18} />}
            tone="teal"
            action={
              <div className="flex flex-wrap gap-2">
                {current.call.direction === 'INBOUND' && current.call.status === 'ONGOING' && (
                  <Button size="sm" variant={onHold ? 'navy' : 'outline'} disabled={holdBusy} onClick={toggleHold}>
                    {onHold ? <Play size={15} /> : <Pause size={15} />} {onHold ? 'Reprendre' : 'Mettre en attente'}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={onHold}
                  onClick={() => {
                    void setMicMuted(!muted)
                    setMuted(!muted)
                  }}
                >
                  {muted ? <MicOff size={15} /> : <Mic size={15} />} {muted ? 'Micro coupé' : 'Couper le micro'}
                </Button>
                <Button size="sm" variant="danger" onClick={hangUp}>
                  <PhoneOff size={15} /> Raccrocher
                </Button>
              </div>
            }
          >
            {onHold && <Feedback tone="warning">L’appelant entend la mélodie et le message d’attente dans sa langue. Vous ne l’entendez plus jusqu’à « Reprendre ».</Feedback>}
            <CallerCardPanel card={current.caller} fallbackName={current.call.callerName} fallbackPhone={current.call.callerPhone} language={current.call.language} />
          </SectionCard>
          <SectionCard title="Motif et note" subtitle="À remplir pendant ou juste après l’appel." icon={<Headphones size={18} />}>
            <QualificationForm call={current.call} card={current.caller} compact />
          </SectionCard>
        </div>
      ) : wrapUp ? (
        <SectionCard
          title={wrapUp.direction === 'OUTBOUND' ? (wrapUp.status === 'MISSED' ? 'Rappel sans réponse : motif du rappel' : 'Rappel terminé : motif et note') : 'Appel terminé : motif et note'}
          subtitle={`${wrapUp.callerName ?? 'Utilisateur'} · ${fmtDateTime(wrapUp.createdAt)}`}
          icon={<Headphones size={18} />}
          action={
            <Button size="sm" variant="ghost" onClick={() => setWrapUp(null)}>
              Fermer la fiche
            </Button>
          }
        >
          <QualificationForm call={wrapUp} card={null} onDone={(row) => setWrapUp(row)} />
        </SectionCard>
      ) : (
        <Card>
          <CardBody className="py-12 text-center">
            <Headphones className="mx-auto text-ink-3" size={32} />
            <p className="mt-3 text-[16px] font-semibold text-ink">
              {status === 'AVAILABLE' ? 'En attente d’un appel' : 'Passez « Disponible » pour recevoir les appels'}
            </p>
            <p className="mt-1 text-[13.5px] text-ink-3">
              Les appels vous sont distribués à tour de rôle : l’agent libre depuis le plus longtemps sonne en premier, 20 secondes avant de passer au suivant.
            </p>
          </CardBody>
        </Card>
      )}
    </div>
  )
}
