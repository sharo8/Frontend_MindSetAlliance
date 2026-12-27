import { api } from './client'

/**
 * Call center agence (support Colis na Nga). Tout passe par le relais du Core
 * (/api/callcenter/api/**) vers le module call center de Colis na Nga, qui tient le registre
 * de tous les appels. Le Core vérifie la tâche confiée à l'agent dans la branche CCA.
 */
const BASE = '/api/callcenter/api'

export type CallTask = 'VIEW_CALLCENTER' | 'ANSWER_CALLS' | 'MANAGE_CALL_LOG' | 'SUPERVISE_CALLS' | 'MANAGE_CALLCENTER_SETTINGS'
export type AgentStatus = 'AVAILABLE' | 'PAUSE' | 'ON_CALL' | 'WRAP_UP' | 'UNAVAILABLE'
export type CallStatus = 'QUEUED' | 'DIALING' | 'ONGOING' | 'COMPLETED' | 'MISSED' | 'ABANDONED' | 'CLOSED'
export type CallbackStatus = 'NONE' | 'TO_CALL' | 'DONE'

export type OrderSummary = {
  id: string
  reference: string
  status: string | null
  pickupAddress: string | null
  deliveryAddress: string | null
  createdAt: string | null
  active: boolean
}

export type PastCall = { id: string; createdAt: string; status: CallStatus; reason: string | null; reasonLabel: string | null; agentName: string | null }

export type CallerCard = {
  userId: string
  name: string | null
  role: string | null
  phone: string | null
  email: string | null
  photoUrl: string | null
  activeOrders: OrderSummary[]
  recentOrders: OrderSummary[]
  previousCalls: PastCall[]
}

export type CallRow = {
  id: string
  channel: 'APP' | 'PHONE'
  direction: 'INBOUND' | 'OUTBOUND'
  status: CallStatus
  callerId: string | null
  callerName: string | null
  callerRole: string | null
  callerPhone: string | null
  agentEmail: string | null
  agentName: string | null
  createdAt: string
  answeredAt: string | null
  endedAt: string | null
  waitSeconds: number | null
  talkSeconds: number | null
  reason: string | null
  reasonLabel: string | null
  note: string | null
  orderId: string | null
  relatedOrderId: string | null
  relatedOrderReference: string | null
  callbackStatus: CallbackStatus
  callbackBy: string | null
  callbackAt: string | null
  parentCallId: string | null
  qualified: boolean
  hasRecording: boolean
  /** Langue choisie par l'appelant. */
  language: CallLanguage | null
  /** Précision du motif « Autre ». */
  reasonDetail: string | null
  /** L'appel concerne-t-il une course ? (null tant que l'agent n'a pas répondu) */
  concernsOrder: boolean | null
  onHold: boolean
  holdSeconds: number | null
  /** Rappels tentés sans réponse et résultat du dernier. */
  callbackAttempts: number | null
  lastCallbackResult: string | null
  lastCallbackAttemptAt: string | null
  /** Rappel confié à un agent par la supervision. */
  assignedAgent: string | null
  assignedAgentName: string | null
}

export type AgentCall = {
  call: CallRow
  caller: CallerCard | null
  appId: string | null
  token: string | null
  channel: string | null
  uid: number | null
  ringSecondsLeft: number | null
}

export type CallLanguage = 'fr' | 'en' | 'ln' | 'sw'
export const LANGUAGES: CallLanguage[] = ['fr', 'en', 'ln', 'sw']
export const LANGUAGE_LABEL: Record<CallLanguage, string> = { fr: 'Français', en: 'Anglais', ln: 'Lingala', sw: 'Swahili' }

export type AgentView = {
  email: string
  name: string | null
  status: AgentStatus
  statusSince: string | null
  languages: CallLanguage[]
  /** Fin de l'après-appel (pause automatique de 1 min après chaque appel). */
  wrapUpUntil: string | null
  wrapUpExtended: boolean
  lastSeenAt: string | null
}
export type AgentStats = {
  agent: AgentView
  secondsByStatus: Record<AgentStatus, number>
  firstAvailableAt: string | null
  answered: number
  callbacks: number
  talkSeconds: number
  avgTalkSeconds: number | null
  assignedOpen: number
}
export type AgentSegment = { status: AgentStatus; from: string; to: string; changedBy: string | null }
export type AgentDay = { stats: AgentStats; segments: AgentSegment[]; calls: CallRow[] }
/** Compte MA Workspace de l'équipe du call center (MA Core). */
export type TeamMember = { id: number; nom: string; prenom: string; email: string; telephone: string | null; statut: string; roles: { role: string; libelle: string }[] }

export type Desk = {
  agent: AgentView
  ringing: AgentCall | null
  current: AgentCall | null
  open: boolean
  closedReason: 'CLOSED' | 'PAUSE' | null
  nextOpening: string | null
  queueSize: number
  callbacksToDo: number
  audioReady: boolean
  /** Le serveur garde les enregistrements (bucket configuré) : le poste enregistre l'appel. */
  recordingEnabled: boolean
}

export type Reason = { code: string; label: string }

export type CallEvent = { at: string; type: string; agentEmail: string | null; detail: string | null }
export type CallDetail = { call: CallRow; events: CallEvent[]; caller: CallerCard | null }

export type Page<T> = { content: T[]; totalElements: number; totalPages: number; number: number; size: number }

export type DayHours = { open: boolean; start: string; end: string; pauseStart: string | null; pauseEnd: string | null }
export type CallCenterSettings = { days: Record<string, DayHours>; retentionMonths: number }

export type CallStats = {
  day: string
  received: number
  answered: number
  missed: number
  abandoned: number
  closed: number
  outbound: number
  avgWaitSeconds: number | null
  avgTalkSeconds: number | null
  answerRate: number | null
  queueSize: number
  callbacksToDo: number
  agents: AgentView[]
  byReason: Record<string, number>
}

export type NameCount = { code: string; label: string; count: number }
export type CallAnalytics = {
  days: number
  from: string
  to: string
  received: number
  answered: number
  answerRate: number | null
  avgWaitSeconds: number | null
  avgTalkSeconds: number | null
  holdSeconds: number
  daily: { day: string; received: number; answered: number; missed: number; abandoned: number; closed: number; outbound: number }[]
  byHour: number[]
  byStatus: NameCount[]
  byReason: NameCount[]
  byLanguage: NameCount[]
  waitBuckets: NameCount[]
  agents: { email: string; name: string | null; answered: number; talkSeconds: number; avgTalkSeconds: number | null; avgWaitSeconds: number | null }[]
}

export type JournalFilters = {
  from?: string
  to?: string
  status?: string
  reason?: string
  agent?: string
  direction?: string
  callback?: string
  q?: string
  /** Seulement les appels enregistrés. */
  recorded?: boolean
  page: number
  size: number
}

function query(params: Record<string, string | number | boolean | undefined>) {
  const s = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') s.set(k, String(v))
  const text = s.toString()
  return text ? `?${text}` : ''
}

export const callCenter = {
  access: () => api.get<{ configured: boolean; tasks: CallTask[] }>('/api/callcenter/access'),
  desk: () => api.get<Desk>(`${BASE}/desk`),
  setStatus: (status: AgentStatus) => api.put<AgentView>(`${BASE}/desk/status`, { status }),
  accept: (id: string) => api.post<AgentCall>(`${BASE}/calls/${id}/accept`),
  decline: (id: string) => api.post<void>(`${BASE}/calls/${id}/decline`),
  end: (id: string) => api.post<CallRow>(`${BASE}/calls/${id}/end`),
  extendWrapUp: () => api.post<AgentView>(`${BASE}/desk/wrapup/extend`),
  endWrapUp: () => api.post<AgentView>(`${BASE}/desk/wrapup/end`),
  agentsOverview: (day?: string) => api.get<AgentStats[]>(`${BASE}/agents/overview${query({ day })}`),
  agentDay: (email: string, day?: string) => api.get<AgentDay>(`${BASE}/agents/${encodeURIComponent(email)}/day${query({ day })}`),
  registerAgent: (email: string, name: string, languages: CallLanguage[]) => api.post<AgentView>(`${BASE}/agents`, { email, name, languages }),
  superviseStatus: (email: string, status: AgentStatus) => api.put<AgentView>(`${BASE}/agents/${encodeURIComponent(email)}/status`, { status }),
  superviseLanguages: (email: string, languages: CallLanguage[]) => api.put<AgentView>(`${BASE}/agents/${encodeURIComponent(email)}/languages`, { languages }),
  assign: (id: string, agentEmail: string | null) => api.put<CallRow>(`${BASE}/calls/${id}/assign`, { agentEmail }),
  team: () => api.get<TeamMember[]>('/api/callcenter/team'),
  teamDepartements: () => api.get<{ id: number; nom: string }[]>('/api/callcenter/team/departements'),
  createTeamMember: (body: { nom: string; prenom: string; emailPro: string; telephone?: string; departementId: number; role: string }) =>
    api.post<{ motDePasseTemporaire?: string; message?: string; emailPro?: string }>('/api/callcenter/team', body),
  setLanguages: (languages: CallLanguage[]) => api.put<AgentView>(`${BASE}/desk/languages`, { languages }),
  hold: (id: string, hold: boolean) => api.post<CallRow>(`${BASE}/calls/${id}/hold`, { hold }),
  qualify: (id: string, body: { reason: string; reasonDetail?: string; concernsOrder: boolean; note?: string; relatedOrderId?: string | null }) =>
    api.put<CallRow>(`${BASE}/calls/${id}/qualification`, body),
  callback: (id: string) => api.post<AgentCall>(`${BASE}/calls/${id}/callback`),
  callbackDone: (id: string, note?: string) => api.post<CallRow>(`${BASE}/calls/${id}/callback-done`, { note }),
  journal: (f: JournalFilters) => api.get<Page<CallRow>>(`${BASE}/calls${query(f)}`),
  detail: (id: string) => api.get<CallDetail>(`${BASE}/calls/${id}`),
  uploadRecording: (id: string, audio: Blob) => api.post<CallRow>(`${BASE}/calls/${id}/recording`, audio),
  recordingAudio: (id: string) => api.get<ArrayBuffer>(`${BASE}/calls/${id}/recording`),
  callbacks: (page = 1, size = 25) => api.get<Page<CallRow>>(`${BASE}/callbacks${query({ page, size })}`),
  agents: () => api.get<AgentView[]>(`${BASE}/agents`),
  analytics: (days: number) => api.get<CallAnalytics>(`${BASE}/analytics${query({ days })}`),
  stats: (day?: string) => api.get<CallStats>(`${BASE}/stats${query({ day })}`),
  reasons: () => api.get<Reason[]>(`${BASE}/reasons`),
  settings: () => api.get<CallCenterSettings>(`${BASE}/settings`),
  saveSettings: (s: CallCenterSettings) => api.put<CallCenterSettings>(`${BASE}/settings`, s),
}

export const AGENT_STATUS_LABEL: Record<AgentStatus, string> = {
  AVAILABLE: 'Disponible',
  PAUSE: 'En pause',
  ON_CALL: 'En appel',
  WRAP_UP: 'Après-appel',
  UNAVAILABLE: 'Indisponible',
}
export const AGENT_STATUS_TONE: Record<AgentStatus, 'success' | 'warning' | 'info' | 'muted'> = {
  AVAILABLE: 'success',
  PAUSE: 'warning',
  ON_CALL: 'info',
  WRAP_UP: 'warning',
  UNAVAILABLE: 'muted',
}
export const CALL_STATUS_LABEL: Record<CallStatus, string> = {
  QUEUED: 'En attente',
  DIALING: 'Rappel en cours',
  ONGOING: 'En communication',
  COMPLETED: 'Traité',
  MISSED: 'Manqué',
  ABANDONED: 'Raccroché pendant l\u2019attente',
  CLOSED: 'Hors horaires',
}
/** Libellé d'état : un rappel non abouti est « Sans réponse ». */
export function callStatusLabel(c: { status: CallStatus; direction: string }) {
  return c.direction === 'OUTBOUND' && c.status === 'MISSED' ? 'Sans réponse' : CALL_STATUS_LABEL[c.status]
}

export const CALL_STATUS_TONE: Record<CallStatus, 'success' | 'warning' | 'info' | 'danger' | 'muted'> = {
  QUEUED: 'warning',
  DIALING: 'info',
  ONGOING: 'info',
  COMPLETED: 'success',
  MISSED: 'danger',
  ABANDONED: 'danger',
  CLOSED: 'muted',
}
export const ROLE_LABEL: Record<string, string> = {
  CLIENT: 'Client',
  DELIVERY_AGENT: 'Livreur',
  PARTNER_MOTARD: 'Motard partenaire',
  ASSOCIATION: 'Association',
  ADMIN: 'Administrateur',
  SUPER_ADMIN: 'Super administrateur',
}
export const ORDER_STATUS_LABEL: Record<string, string> = {
  PENDING: 'En attente',
  PENDING_MOTARD_ACCEPTANCE: 'En attente du motard',
  AGENT_EN_ROUTE: 'Coursier en route',
  LIVREUR_EN_ROUTE: 'Coursier en route',
  COURIER_AT_PICKUP: 'Au point de collecte',
  AWAITING_PICKUP_PAYMENT: 'Paiement à la collecte',
  COLLECTED: 'Collecté',
  IN_TRANSIT: 'En route',
  AWAITING_DELIVERY_PAYMENT: 'Paiement à la livraison',
  DELIVERED: 'Livré',
  CANCELLED: 'Annulé',
}

export function fmtDuration(seconds: number | null | undefined) {
  if (seconds == null) return '—'
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return m ? `${m} min ${String(s).padStart(2, '0')} s` : `${s} s`
}

/** Les dates du serveur Colis na Nga arrivent sans fuseau (UTC). */
export function parseCnnDate(value: string | null | undefined) {
  if (!value) return null
  const d = new Date(/Z$|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`)
  return Number.isNaN(d.getTime()) ? null : d
}

export function fmtDateTime(value: string | null | undefined) {
  const d = parseCnnDate(value)
  return d ? d.toLocaleString('fr-FR', { timeZone: 'Africa/Kinshasa', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'
}
