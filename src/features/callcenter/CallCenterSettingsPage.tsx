import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { Feedback } from '../../components/ui/feedback'
import { FieldLabel, Input, Select } from '../../components/ui/input'
import { PageHeader } from '../../components/ui/page-header'
import { SectionCard } from '../../components/ui/toolbar'
import { callCenter, type CallCenterSettings, type DayHours } from '../../lib/api/callcenter'
import { ApiError } from '../../lib/api/client'
import { useCallCenter } from '../../lib/callcenter/store'

const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']

/** Horaires du call center (heure de Kinshasa) et conservation des enregistrements. */
export function CallCenterSettingsPage() {
  const queryClient = useQueryClient()
  const tasks = useCallCenter((s) => s.tasks)
  const canEdit = tasks.includes('MANAGE_CALLCENTER_SETTINGS')
  const settings = useQuery({ queryKey: ['callcenter-settings'], queryFn: callCenter.settings })
  const [form, setForm] = useState<CallCenterSettings | null>(null)
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (settings.data) setForm(settings.data)
  }, [settings.data])

  function setDay(d: number, patch: Partial<DayHours>) {
    setForm((f) => (f ? { ...f, days: { ...f.days, [d]: { ...f.days[d], ...patch } } } : f))
  }

  async function save() {
    if (!form) return
    setSaving(true)
    setMessage(null)
    try {
      const saved = await callCenter.saveSettings(form)
      setForm(saved)
      await queryClient.invalidateQueries({ queryKey: ['callcenter-settings'] })
      setMessage({ tone: 'success', text: 'Réglages enregistrés.' })
    } catch (e) {
      setMessage({ tone: 'danger', text: e instanceof ApiError ? e.message : 'Enregistrement impossible.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Call center agence"
        title="Réglages"
        subtitle="En dehors des horaires et pendant la pause, l’appelant est prévenu et peut demander à être rappelé."
        actions={canEdit ? <Button onClick={save} disabled={saving || !form}>{saving ? 'Enregistrement…' : 'Enregistrer'}</Button> : undefined}
      />
      {message && <Feedback tone={message.tone}>{message.text}</Feedback>}
      {form && (
        <>
          <SectionCard title="Horaires" subtitle="Heure de Kinshasa" icon={<Clock size={18} />}>
            <div className="space-y-2">
              {DAYS.map((name, i) => {
                const d = i + 1
                const h = form.days[d]
                return (
                  <div key={d} className="grid items-center gap-2 rounded-[14px] bg-ink/[0.03] p-3 sm:grid-cols-[120px_130px_1fr_1fr] dark:bg-white/[0.04]">
                    <p className="font-semibold text-ink">{name}</p>
                    <Select disabled={!canEdit} value={h.open ? 'open' : 'closed'} onChange={(e) => setDay(d, { open: e.target.value === 'open' })}>
                      <option value="open">Ouvert</option>
                      <option value="closed">Fermé</option>
                    </Select>
                    {h.open ? (
                      <>
                        <div className="flex items-center gap-2">
                          <Input type="time" disabled={!canEdit} value={h.start} onChange={(e) => setDay(d, { start: e.target.value })} />
                          <span className="text-ink-3">à</span>
                          <Input type="time" disabled={!canEdit} value={h.end} onChange={(e) => setDay(d, { end: e.target.value })} />
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="whitespace-nowrap text-[12.5px] text-ink-3">Pause</span>
                          <Input type="time" disabled={!canEdit} value={h.pauseStart ?? ''} onChange={(e) => setDay(d, { pauseStart: e.target.value || null })} />
                          <span className="text-ink-3">à</span>
                          <Input type="time" disabled={!canEdit} value={h.pauseEnd ?? ''} onChange={(e) => setDay(d, { pauseEnd: e.target.value || null })} />
                        </div>
                      </>
                    ) : (
                      <p className="text-[13px] text-ink-3 sm:col-span-2">Fermé toute la journée</p>
                    )}
                  </div>
                )
              })}
            </div>
          </SectionCard>
          <SectionCard title="Enregistrements des appels" subtitle="Réécoute réservée à la supervision">
            <div className="max-w-xs">
              <FieldLabel>Durée de conservation</FieldLabel>
              <Select disabled={!canEdit} value={String(form.retentionMonths)} onChange={(e) => setForm({ ...form, retentionMonths: Number(e.target.value) })}>
                {[3, 6, 12, 18, 24].map((m) => (
                  <option key={m} value={m}>
                    {m === 12 ? '12 mois (1 an)' : m === 24 ? '24 mois (2 ans)' : `${m} mois`}
                  </option>
                ))}
              </Select>
              <p className="mt-2 text-[12.5px] text-ink-3">Passé ce délai, les enregistrements sont supprimés automatiquement.</p>
            </div>
          </SectionCard>
        </>
      )}
    </div>
  )
}
