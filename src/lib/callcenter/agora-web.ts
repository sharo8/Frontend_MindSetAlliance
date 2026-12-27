/**
 * Audio du call center dans le navigateur (SDK Agora Web), le même système que les appels de
 * l'application Colis na Nga. Le SDK n'est chargé qu'au premier appel.
 */
type AgoraModule = typeof import('agora-rtc-sdk-ng')
type Client = ReturnType<AgoraModule['default']['createClient']>
type MicTrack = Awaited<ReturnType<AgoraModule['default']['createMicrophoneAudioTrack']>>

let client: Client | null = null
let mic: MicTrack | null = null
let joinedChannel: string | null = null
let remoteTrack: { setVolume: (v: number) => void } | null = null
let onHold = false

// Enregistrement de l'appel : la voix de l'agent et celle de l'appelant, mélangées dans le navigateur.
let recCtx: AudioContext | null = null
let recDest: MediaStreamAudioDestinationNode | null = null
let recorder: MediaRecorder | null = null
let recChunks: Blob[] = []
let recWanted = false

function addToRecording(track: MediaStreamTrack | undefined) {
  if (!track || !recCtx || !recDest) return
  try {
    recCtx.createMediaStreamSource(new MediaStream([track])).connect(recDest)
  } catch {
    /* piste déjà terminée */
  }
}

function ensureRecorder() {
  if (!recWanted || recorder || typeof MediaRecorder === 'undefined') return
  recCtx = new AudioContext()
  recDest = recCtx.createMediaStreamDestination()
  // Voix seule : mono, 16 kbit/s (≈ 120 Ko par minute), pour un envoi rapide même avec une connexion lente.
  recDest.channelCount = 1
  void recCtx.resume()
  const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t))
  recorder = new MediaRecorder(recDest.stream, type ? { mimeType: type, audioBitsPerSecond: 16000 } : undefined)
  recChunks = []
  // La voix de l'agent rejoint l'enregistrement dès qu'il démarre.
  addToRecording(mic?.getMediaStreamTrack())
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) recChunks.push(e.data)
  }
  recorder.start(5000)
}

/** Arrête l'enregistrement et renvoie le fichier audio (ou null s'il n'y en a pas). */
export function stopRecording(): Promise<Blob | null> {
  const r = recorder
  recWanted = false
  if (!r) return Promise.resolve(null)
  return new Promise((resolve) => {
    r.onstop = () => {
      const blob = recChunks.length ? new Blob(recChunks, { type: r.mimeType || 'audio/webm' }) : null
      recChunks = []
      void recCtx?.close()
      recCtx = null
      recDest = null
      recorder = null
      resolve(blob)
    }
    try {
      r.stop()
    } catch {
      resolve(null)
    }
  })
}

export type AudioEvents = {
  onRemoteJoined?: () => void
  onRemoteLeft?: () => void
  onConnectionLost?: () => void
}

/**
 * Rejoindre le canal de l'appel. Un seul « rejoindre » à la fois : le poste se met à jour toutes
 * les 2 s et redemandait de rejoindre pendant que le premier était encore en cours ; le second
 * quittait le canal du premier en plein démarrage. Résultat : micro de l'agent jamais publié
 * (l'appelant n'entendait pas l'agent) ou voix de l'appelant jamais lue (l'agent ne l'entendait pas).
 */
let joining: { channel: string; promise: Promise<void> } | null = null

export function joinAudio(opts: { appId: string; token: string; channel: string; uid: number; record?: boolean; events?: AudioEvents }): Promise<void> {
  if (joinedChannel === opts.channel) return Promise.resolve()
  if (joining?.channel === opts.channel) return joining.promise
  const promise = doJoin(opts).finally(() => {
    if (joining?.promise === promise) joining = null
  })
  joining = { channel: opts.channel, promise }
  return promise
}

async function doJoin(opts: { appId: string; token: string; channel: string; uid: number; record?: boolean; events?: AudioEvents }) {
  await leaveAudio()
  recWanted = Boolean(opts.record)
  const { default: AgoraRTC } = await import('agora-rtc-sdk-ng')
  AgoraRTC.setLogLevel(3)
  const c = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' })
  client = c
  type RemoteUser = import('agora-rtc-sdk-ng').IAgoraRTCRemoteUser
  const playRemote = async (user: RemoteUser) => {
    await c.subscribe(user, 'audio')
    const track = user.audioTrack
    if (!track) return
    track.play()
    remoteTrack = track
    track.setVolume(onHold ? 0 : 100)
    ensureRecorder()
    addToRecording(track.getMediaStreamTrack())
    opts.events?.onRemoteJoined?.()
  }
  c.on('user-published', async (user, mediaType) => {
    if (mediaType !== 'audio' || client !== c) return
    // Réessayé : un abonnement refusé pendant une reconnexion laissait l'agent sans le son de l'appelant.
    for (let i = 0; i < 3; i++) {
      try {
        await playRemote(user)
        return
      } catch {
        await new Promise((r) => setTimeout(r, 600))
      }
    }
  })
  c.on('user-left', () => opts.events?.onRemoteLeft?.())
  c.on('connection-state-change', (state) => {
    if (state === 'DISCONNECTED') opts.events?.onConnectionLost?.()
  })
  // Le navigateur peut bloquer la lecture du son tant que la page n'a pas reçu de clic : relancé au premier clic.
  AgoraRTC.onAutoplayFailed = () => {
    const resume = () => {
      ;(remoteTrack as unknown as { play?: () => void } | null)?.play?.()
      window.removeEventListener('pointerdown', resume)
    }
    window.addEventListener('pointerdown', resume)
  }
  await c.join(opts.appId, opts.channel, opts.token, opts.uid)
  if (client !== c) return
  const track = await AgoraRTC.createMicrophoneAudioTrack({ AEC: true, ANS: true, AGC: true })
  if (client !== c) {
    track.close()
    return
  }
  mic = track
  await track.setMuted(false)
  await c.publish([track])
  // L'enregistrement ne démarre qu'une fois l'autre personne en ligne (appel décroché des deux
  // côtés) : un rappel qui sonne dans le vide n'est jamais enregistré.
  addToRecording(track.getMediaStreamTrack())
  joinedChannel = opts.channel
}

export async function setMuted(muted: boolean) {
  await mic?.setMuted(muted)
}

/** Mise en attente : l'appelant n'entend plus l'agent (il écoute la mélodie), l'agent ne l'entend plus. */
export async function setHold(hold: boolean, muted: boolean) {
  onHold = hold
  remoteTrack?.setVolume(hold ? 0 : 100)
  holdMusic(hold)
  await mic?.setMuted(hold || muted)
}

/** Mélodie d'attente jouée aussi chez l'agent, doucement, tant que l'appelant est en attente. */
let holdAudio: HTMLAudioElement | null = null
function holdMusic(on: boolean) {
  if (on) {
    if (!holdAudio) {
      holdAudio = new Audio('/sounds/musique_attente.mp3')
      holdAudio.loop = true
      holdAudio.volume = 0.35
    }
    void holdAudio.play().catch(() => undefined)
  } else if (holdAudio) {
    holdAudio.pause()
    holdAudio.currentTime = 0
  }
}

/** Annonce vocale à l'agent : « Appel entrant en lingala ». */
let announceAudio: HTMLAudioElement | null = null
/**
 * Annonce de l'appel entrant à l'agent : voix enregistrée (« Appel entrant, en lingala »), posée
 * dans public/sounds/annonce_<langue>.mp3. Sans fichier : un carillon doux à deux notes.
 */
export function announceIncoming(lang: string | null) {
  stopAnnounce()
  const a = new Audio(`/sounds/annonce_${lang ?? 'fr'}.mp3`)
  a.volume = 0.9
  announceAudio = a
  let fallback = false
  const once = () => {
    if (fallback) return
    fallback = true
    chime()
  }
  a.play().catch(once)
  a.onerror = once
}
export function stopAnnounce() {
  announceAudio?.pause()
  announceAudio = null
}
function chime() {
  try {
    const ctx = new AudioContext()
    const now = ctx.currentTime
    for (const [i, f] of [659.25, 880].entries()) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'sine'
      o.frequency.value = f
      g.gain.setValueAtTime(0.0001, now + i * 0.28)
      g.gain.exponentialRampToValueAtTime(0.16, now + i * 0.28 + 0.03)
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.28 + 0.9)
      o.connect(g).connect(ctx.destination)
      o.start(now + i * 0.28)
      o.stop(now + i * 0.28 + 0.95)
    }
    window.setTimeout(() => void ctx.close(), 1600)
  } catch {
    /* pas de son possible */
  }
}

/** Tonalité de retour d'appel (le téléphone de l'utilisateur sonne) pendant un rappel. */
let ringbackCtx: AudioContext | null = null
let ringbackTimer: number | null = null
export function startRingback() {
  if (ringbackTimer !== null) return
  try {
    ringbackCtx = new AudioContext()
  } catch {
    return
  }
  const tone = () => {
    if (!ringbackCtx) return
    const now = ringbackCtx.currentTime
    const o = ringbackCtx.createOscillator()
    const g = ringbackCtx.createGain()
    o.frequency.value = 425
    g.gain.setValueAtTime(0.0001, now)
    g.gain.exponentialRampToValueAtTime(0.12, now + 0.04)
    g.gain.setValueAtTime(0.12, now + 1.4)
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.5)
    o.connect(g).connect(ringbackCtx.destination)
    o.start(now)
    o.stop(now + 1.55)
  }
  tone()
  ringbackTimer = window.setInterval(tone, 4500)
}
export function stopRingback() {
  if (ringbackTimer !== null) window.clearInterval(ringbackTimer)
  ringbackTimer = null
  void ringbackCtx?.close()
  ringbackCtx = null
}

export function announce(text: string) {
  try {
    const synth = window.speechSynthesis
    if (!synth) return
    synth.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'fr-FR'
    u.rate = 1
    const voice = synth.getVoices().find((v) => v.lang?.toLowerCase().startsWith('fr'))
    if (voice) u.voice = voice
    synth.speak(u)
  } catch {
    /* pas de synthèse vocale dans ce navigateur */
  }
}

export async function leaveAudio() {
  try {
    mic?.stop()
    mic?.close()
    await client?.leave()
  } catch {
    /* déjà quitté */
  }
  mic = null
  client = null
  joinedChannel = null
  remoteTrack = null
  onHold = false
  holdMusic(false)
}

export function inAudio() {
  return joinedChannel !== null
}

/** Sonnerie du poste (sans fichier son) : deux tonalités répétées. */
let ringCtx: AudioContext | null = null
let ringTimer: number | null = null
export function startRing() {
  if (ringTimer !== null) return
  try {
    ringCtx = new AudioContext()
  } catch {
    return
  }
  const beep = () => {
    if (!ringCtx) return
    const now = ringCtx.currentTime
    for (const [i, f] of [440, 480].entries()) {
      const o = ringCtx.createOscillator()
      const g = ringCtx.createGain()
      o.frequency.value = f
      g.gain.setValueAtTime(0.0001, now)
      g.gain.exponentialRampToValueAtTime(0.18, now + 0.05)
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.2)
      o.connect(g).connect(ringCtx.destination)
      o.start(now + i * 0.01)
      o.stop(now + 1.25)
    }
  }
  beep()
  ringTimer = window.setInterval(beep, 3000)
}
export function stopRing() {
  if (ringTimer !== null) window.clearInterval(ringTimer)
  ringTimer = null
  void ringCtx?.close()
  ringCtx = null
}
