import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Mail, Package, Phone, User } from 'lucide-react'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Feedback } from '../../components/ui/feedback'
import { FieldLabel, Input, Select, Textarea } from '../../components/ui/input'
import { Segmented } from '../../components/ui/segmented'
import {
  callCenter,
  CALL_STATUS_LABEL,
  CALL_STATUS_TONE,
  fmtDateTime,
  LANGUAGE_LABEL,
  ORDER_STATUS_LABEL,
  ROLE_LABEL,
  type CallerCard,
  type CallRow,
} from '../../lib/api/callcenter'
import { ApiError } from '../../lib/api/client'

/** Fiche de l'appelant : identité, courses en cours, dernières courses, appels précédents. */
export function CallerCardPanel({ card, fallbackName, fallbackPhone, language }: { card: CallerCard | null; fallbackName?: string | null; fallbackPhone?: string | null; language?: CallRow['language'] }) {
  const orders = card ? [...card.activeOrders, ...card.recentOrders.filter((o) => !card.activeOrders.some((a) => a.id === o.id))].slice(0, 6) : []
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        {card?.photoUrl ? (
          <img src={card.photoUrl} alt="" className="h-12 w-12 rounded-full object-cover" />
        ) : (
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-ink/[0.06] text-ink-3">
            <User size={22} />
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-[17px] font-bold text-ink">{card?.name ?? fallbackName ?? 'Utilisateur inconnu'}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12.5px] text-ink-3">
            {card?.role && <Badge tone="navy">{ROLE_LABEL[card.role] ?? card.role}</Badge>}
            {language && <Badge tone="info">{LANGUAGE_LABEL[language]}</Badge>}
            <span className="inline-flex items-center gap-1">
              <Phone size={12} /> {card?.phone ?? fallbackPhone ?? '—'}
            </span>
            {card?.email && (
              <span className="inline-flex items-center gap-1">
                <Mail size={12} /> {card.email}
              </span>
            )}
          </div>
        </div>
      </div>
      <div>
        <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-ink-3">Courses</p>
        {orders.length === 0 ? (
          <p className="text-[13px] text-ink-3">Aucune course.</p>
        ) : (
          <ul className="space-y-1.5">
            {orders.map((o) => (
              <li key={o.id} className="flex items-start gap-2 rounded-[12px] bg-ink/[0.035] px-3 py-2 dark:bg-white/[0.04]">
                <Package size={14} className="mt-0.5 shrink-0 text-ink-3" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <a href={`/colis-na-nga/carte?commande=${o.id}`} className="font-mono text-[12.5px] font-semibold text-ink hover:underline">
                      {o.reference}
                    </a>
                    <Badge tone={o.active ? 'info' : 'muted'} dot>
                      {ORDER_STATUS_LABEL[o.status ?? ''] ?? o.status}
                    </Badge>
                    <span className="text-[11.5px] text-ink-3">{fmtDateTime(o.createdAt)}</span>
                  </div>
                  <p className="truncate text-[12px] text-ink-3">
                    {o.pickupAddress} → {o.deliveryAddress}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {card && card.previousCalls.length > 1 && (
        <div>
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-ink-3">Appels précédents</p>
          <ul className="space-y-1">
            {card.previousCalls.slice(1, 5).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 text-[12.5px] text-ink-2">
                <span className="text-ink-3">{fmtDateTime(c.createdAt)}</span>
                <Badge tone={CALL_STATUS_TONE[c.status]}>{CALL_STATUS_LABEL[c.status]}</Badge>
                {c.reasonLabel && <span>{c.reasonLabel}</span>}
                {c.agentName && <span className="text-ink-3">· {c.agentName}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/** Motif (précisé pour « Autre »), course concernée ou non (toujours indiqué), note. */
export function QualificationForm({ call, card, onDone, compact }: { call: CallRow; card: CallerCard | null; onDone?: (row: CallRow) => void; compact?: boolean }) {
  const reasons = useQuery({ queryKey: ['callcenter-reasons'], queryFn: callCenter.reasons, staleTime: Infinity })
  const [reason, setReason] = useState(call.reason ?? '')
  const [detail, setDetail] = useState(call.reasonDetail ?? '')
  const [concerns, setConcerns] = useState<'' | 'yes' | 'no'>(call.concernsOrder == null ? '' : call.concernsOrder ? 'yes' : 'no')
  const [note, setNote] = useState(call.note ?? '')
  const [orderId, setOrderId] = useState(call.relatedOrderId ?? call.orderId ?? '')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  useEffect(() => {
    setReason(call.reason ?? '')
    setDetail(call.reasonDetail ?? '')
    setConcerns(call.concernsOrder == null ? '' : call.concernsOrder ? 'yes' : 'no')
    setNote(call.note ?? '')
    setOrderId(call.relatedOrderId ?? call.orderId ?? '')
  }, [call.id, call.reason, call.reasonDetail, call.concernsOrder, call.note, call.relatedOrderId, call.orderId])
  const ready = Boolean(reason) && (reason !== 'AUTRE' || detail.trim().length > 0) && concerns !== '' && (concerns === 'no' || Boolean(orderId))
  // Après l'appel, la fiche n'est plus dans le poste : on la relit pour proposer les courses.
  const detailQuery = useQuery({ queryKey: ['callcenter-call', call.id], queryFn: () => callCenter.detail(call.id), enabled: !card })
  const source = card ?? detailQuery.data?.caller ?? null
  const orders = source ? [...source.activeOrders, ...source.recentOrders.filter((o) => !source.activeOrders.some((a) => a.id === o.id))] : []

  async function save() {
    setSaving(true)
    setMessage(null)
    try {
      const row = await callCenter.qualify(call.id, {
        reason,
        reasonDetail: reason === 'AUTRE' ? detail.trim() : undefined,
        concernsOrder: concerns === 'yes',
        note: note.trim() || undefined,
        relatedOrderId: concerns === 'yes' ? orderId || null : null,
      })
      setMessage({ tone: 'success', text: 'Motif et note enregistrés.' })
      onDone?.(row)
    } catch (e) {
      setMessage({ tone: 'danger', text: e instanceof ApiError ? e.message : 'Enregistrement impossible.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className={compact ? 'grid gap-3' : 'grid gap-3 sm:grid-cols-2'}>
        <div className="space-y-3">
          <FieldLabel>Motif de l’appel *</FieldLabel>
          <Select value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="">Choisir…</option>
            {(reasons.data ?? []).map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </Select>
          {reason === 'AUTRE' && (
            <div>
              <FieldLabel>Précisez le motif *</FieldLabel>
              <Input value={detail} maxLength={200} onChange={(e) => setDetail(e.target.value)} placeholder="Par exemple : demande de stage, partenariat presse…" />
            </div>
          )}
        </div>
        <div className="space-y-3">
          <FieldLabel>L’appel concerne-t-il une course ? *</FieldLabel>
          <Segmented
            ariaLabel="L’appel concerne-t-il une course ?"
            value={concerns}
            onChange={(v) => setConcerns(v)}
            options={[
              { value: 'yes', label: 'Oui' },
              { value: 'no', label: 'Non' },
            ]}
          />
          {concerns === 'yes' && (
          <Select value={orderId} onChange={(e) => setOrderId(e.target.value)}>
            <option value="">Choisir la course…</option>
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.reference} · {ORDER_STATUS_LABEL[o.status ?? ''] ?? o.status}
              </option>
            ))}
          </Select>
          )}
          {concerns === 'yes' && orders.length === 0 && <p className="text-[12.5px] text-ink-3">Aucune course trouvée pour cet appelant.</p>}
        </div>
      </div>
      <div>
        <FieldLabel hint="facultatif">Note</FieldLabel>
        <Textarea rows={compact ? 3 : 4} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ce que l’appelant a demandé, la réponse donnée, la suite prévue…" />
      </div>
      {message && <Feedback tone={message.tone}>{message.text}</Feedback>}
      <div className="flex justify-end">
        <Button onClick={save} disabled={saving || !ready}>
          {saving ? 'Enregistrement…' : 'Enregistrer'}
        </Button>
      </div>
    </div>
  )
}
