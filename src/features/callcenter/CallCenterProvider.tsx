import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Mic, MicOff, Phone, PhoneIncoming, PhoneOff } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { callCenter, LANGUAGE_LABEL, ROLE_LABEL, type AgentCall } from '../../lib/api/callcenter'
import { announceIncoming, joinAudio, leaveAudio, setHold, startRingback, stopAnnounce, stopRingback, setMuted as setMicMuted, startRing, stopRecording, stopRing } from '../../lib/callcenter/agora-web'
import { useCallCenter } from '../../lib/callcenter/store'
import { ApiError } from '../../lib/api/client'

/**
 * Poste du call center, actif sur toutes les pages de l'espace « Call center agence » :
 * signe de vie toutes les 2 s, sonnerie quand un appel arrive (même sur une autre page),
 * audio de l'appel en cours. Monté par AppLayout quand l'espace CCA est choisi.
 */
/** Envoi de l'enregistrement : 3 essais (connexion lente ou coupure), puis message clair. */
async function sendRecording(callId: string, audio: Blob, onError: (m: string | null) => void) {
  const waits = [0, 5000, 15000]
  let last: unknown = null
  for (const wait of waits) {
    if (wait) await new Promise((r) => window.setTimeout(r, wait))
    try {
      await callCenter.uploadRecording(callId, audio)
      return
    } catch (e) {
      last = e
      // Refus du serveur (pas activé, appel d'un autre agent…) : inutile de réessayer.
      if (e instanceof ApiError && e.status >= 400 && e.status < 500) break
    }
  }
  onError(`Enregistrement de l\u2019appel non envoyé : ${last instanceof ApiError ? last.message : 'connexion interrompue'}.`)
}

const ANNOUNCE_LANG: Record<string, string> = { fr: 'français', en: 'anglais', ln: 'lingala', sw: 'swahili' }

export function CallCenterProvider() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { setTasks, setDesk, desk, muted, setMuted, setWrapUp } = useCallCenter()
  const access = useQuery({ queryKey: ['callcenter-access'], queryFn: callCenter.access, staleTime: 60_000 })
  const canAnswer = Boolean(access.data?.tasks.includes('ANSWER_CALLS'))

  useEffect(() => {
    setTasks(access.data?.tasks ?? [])
  }, [access.data, setTasks])

  const deskQuery = useQuery({
    queryKey: ['callcenter-desk'],
    queryFn: callCenter.desk,
    enabled: canAnswer,
    refetchInterval: 2000,
    refetchIntervalInBackground: true,
    retry: false,
  })

  useEffect(() => {
    if (deskQuery.data) setDesk(deskQuery.data)
    else if (deskQuery.error) setDesk(null, deskQuery.error instanceof ApiError ? deskQuery.error.message : 'Colis na Nga ne répond pas.')
  }, [deskQuery.data, deskQuery.error, setDesk])

  // Sonnerie tant qu'un appel attend l'agent.
  const ringingId = desk?.ringing?.call.id ?? null
  // Décroché : la sonnerie et l'annonce s'arrêtent à l'instant, sans attendre la réponse du serveur.
  const answering = useRef(false)
  const ringingLang = desk?.ringing?.call.language ?? null
  useEffect(() => {
    if (!ringingId) {
      stopRing()
      return
    }
    // Annonce de la langue (voix puis sonnerie), répétée une fois si l'agent n'a pas décroché.
    answering.current = false
    announceIncoming(ringingLang)
    const ring = window.setTimeout(() => {
      if (!answering.current) startRing()
    }, 2200)
    return () => {
      window.clearTimeout(ring)
      stopAnnounce()
      stopRing()
    }
  }, [ringingId, ringingLang])

  // Audio : rejoindre le canal de l'appel en cours, le quitter quand l'appel se termine.
  const current = desk?.current ?? null
  const lastCall = useRef<AgentCall | null>(null)
  const [audioError, setAudioError] = useState<string | null>(null)
  useEffect(() => {
    if (current?.token && current.appId && current.channel && current.uid != null) {
      lastCall.current = current
      joinAudio({ appId: current.appId, token: current.token, channel: current.channel, uid: current.uid, record: Boolean(desk?.recordingEnabled) })
        .then(() => setAudioError(null))
        .catch(() => setAudioError('Micro indisponible : autorisez le micro pour ce site, puis réessayez.'))
    } else if (!current && lastCall.current) {
      const ended = lastCall.current
      lastCall.current = null
      // Enregistrement : arrêté puis envoyé au serveur avant de quitter le canal audio.
      void stopRecording().then((audio) => {
        void leaveAudio()
        if (audio && audio.size > 0) void sendRecording(ended.call.id, audio, setAudioError)
      })
      setMuted(false)
      // Appel terminé (par l'appelant ou par l'agent) : motif et note à remplir.
      if (ended.call.status === 'DIALING') {
        // Rappel jamais décroché (refusé, pas de réponse, injoignable) : « sans réponse », il passe
        // « à rappeler ». Son journal reste à remplir (motif, course, note) comme tout appel.
        setAudioError('Rappel sans réponse : il passe « à rappeler ». Remplissez le motif du rappel.')
        setWrapUp({ ...ended.call, status: 'MISSED' })
      } else if (!ended.call.qualified) setWrapUp(ended.call)
      void queryClient.invalidateQueries({ queryKey: ['callcenter-journal'] })
      void queryClient.invalidateQueries({ queryKey: ['callcenter-callbacks'] })
    }
  }, [current, queryClient, setMuted, setWrapUp, desk?.recordingEnabled])

  // Rappel : tonalité de retour tant que le téléphone de l'utilisateur sonne.
  const dialing = current?.call.status === 'DIALING'
  useEffect(() => {
    if (dialing) startRingback()
    else stopRingback()
    return () => stopRingback()
  }, [dialing])

  // Attente : suit l'état du serveur (aussi après un rechargement de la page).
  const held = Boolean(current?.call.onHold)
  useEffect(() => {
    void setHold(held, muted)
  }, [held, muted])

  useEffect(() => () => void leaveAudio(), [])

  // Les messages d'erreur disparaissent seuls.
  useEffect(() => {
    if (!audioError) return
    const id = window.setTimeout(() => setAudioError(null), 10_000)
    return () => window.clearTimeout(id)
  }, [audioError])

  if (!canAnswer) return null
  const ringing = desk?.ringing ?? null

  async function accept() {
    if (!ringing) return
    answering.current = true
    stopAnnounce()
    stopRing()
    try {
      const call = await callCenter.accept(ringing.call.id)
      useCallCenter.getState().setDesk(desk ? { ...desk, ringing: null, current: call } : null)
      navigate('/call-center/poste')
    } catch (e) {
      setAudioError(e instanceof ApiError ? e.message : 'Impossible de prendre l\u2019appel.')
    } finally {
      void deskQuery.refetch()
    }
  }

  async function decline() {
    if (!ringing) return
    answering.current = true
    stopAnnounce()
    stopRing()
    await callCenter.decline(ringing.call.id).catch(() => undefined)
    void deskQuery.refetch()
  }

  async function hangUp() {
    if (!current) return
    await callCenter.end(current.call.id).catch(() => undefined)
    void deskQuery.refetch()
  }

  return (
    <>
      {ringing && (
        <div className="fixed bottom-5 right-5 z-[80] w-[min(92vw,380px)] rounded-[22px] bg-surface p-4 shadow-[0_24px_60px_-18px_rgb(0_0_0/0.55)] ring-1 ring-hairline">
          <div className="flex items-center gap-3">
            <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-status-success/15 text-status-success">
              <span className="absolute inset-0 animate-ping rounded-full bg-status-success/25" />
              <PhoneIncoming size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-ink-3">
                Appel entrant{ringing.call.language ? ` en ${ANNOUNCE_LANG[ringing.call.language]}` : ''} · {ringing.ringSecondsLeft ?? 0} s
              </p>
              <p className="truncate text-[16px] font-bold text-ink">{ringing.caller?.name ?? ringing.call.callerName ?? 'Utilisateur'}</p>
              {ringing.call.language && (
                <p className="mt-0.5 inline-flex rounded-full bg-status-info/15 px-2 py-0.5 text-[12px] font-bold text-status-info">Langue : {LANGUAGE_LABEL[ringing.call.language]}</p>
              )}
              <p className="truncate text-[12.5px] text-ink-3">
                {ROLE_LABEL[ringing.call.callerRole ?? ''] ?? ringing.call.callerRole} · {ringing.call.callerPhone}
              </p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={decline}>
              <PhoneOff size={16} /> Refuser
            </Button>
            <Button variant="navy" onClick={accept} className="!bg-status-success">
              <Phone size={16} /> Décrocher
            </Button>
          </div>
        </div>
      )}
      {current && (
        <div className="fixed bottom-5 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-3 rounded-full bg-ma-navy-950 py-2 pl-4 pr-2 text-white shadow-[0_18px_40px_-14px_rgb(0_0_0/0.6)]">
          <span className="h-2 w-2 animate-pulse rounded-full bg-status-success" />
          <button type="button" className="max-w-[40vw] truncate text-[13.5px] font-semibold" onClick={() => navigate('/call-center/poste')}>
            {current.call.status === 'DIALING' ? 'Rappel : ' : held ? 'En attente : ' : 'En appel : '}
            {current.caller?.name ?? current.call.callerName}
          </button>
          <button
            type="button"
            aria-label={muted ? 'Activer le micro' : 'Couper le micro'}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
            onClick={() => {
              void setMicMuted(!muted)
              setMuted(!muted)
            }}
          >
            {muted ? <MicOff size={16} /> : <Mic size={16} />}
          </button>
          <button type="button" aria-label="Raccrocher" className="flex h-9 w-9 items-center justify-center rounded-full bg-status-danger hover:brightness-110" onClick={hangUp}>
            <PhoneOff size={16} />
          </button>
        </div>
      )}
      {audioError && (
        <div className="fixed bottom-20 left-1/2 z-[70] -translate-x-1/2 rounded-full bg-status-danger px-4 py-2 text-[13px] font-semibold text-white" role="alert">
          {audioError}
        </div>
      )}
    </>
  )
}
