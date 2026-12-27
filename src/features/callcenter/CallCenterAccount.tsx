import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Check, Headphones, Languages, Pencil } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { Feedback } from '../../components/ui/feedback'
import { SectionCard } from '../../components/ui/toolbar'
import { callCenter, LANGUAGE_LABEL, LANGUAGES, type CallLanguage, type CallTask } from '../../lib/api/callcenter'
import { ApiError } from '../../lib/api/client'
import { useCallCenter } from '../../lib/callcenter/store'

const TASK_LABEL: Record<CallTask, { label: string; hint: string }> = {
  VIEW_CALLCENTER: { label: 'Tableau de bord', hint: 'Chiffres et analyses du call center' },
  ANSWER_CALLS: { label: 'Répondre aux appels', hint: 'Poste agent, mise en attente, motif et note' },
  MANAGE_CALL_LOG: { label: 'Journal et rappels', hint: 'Qualifier les appels, rappeler les utilisateurs' },
  SUPERVISE_CALLS: { label: 'Supervision', hint: 'Agents, statistiques, réécoute des enregistrements' },
  MANAGE_CALLCENTER_SETTINGS: { label: 'Réglages', hint: 'Horaires et durée de conservation' },
}

/** Mon compte, espace « Call center agence » : tâches confiées et langues parlées. */
export function CallCenterAccount() {
  const { tasks } = useCallCenter()
  return (
    <div className="space-y-5">
      <SectionCard title="Mes tâches au call center" subtitle="Confiées par l’administration" icon={<Headphones />} tone="navy">
        {tasks.length === 0 ? (
          <p className="text-[13.5px] text-ink-3">Aucune tâche du call center ne vous est confiée.</p>
        ) : (
          <ul className="divide-y divide-hairline">
            {tasks.map((t) => (
              <li key={t} className="flex items-start gap-3 py-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-status-success" strokeWidth={2.6} />
                <div>
                  <p className="text-[14px] font-semibold text-ink">{TASK_LABEL[t]?.label ?? t}</p>
                  <p className="text-[12.5px] text-ink-3">{TASK_LABEL[t]?.hint}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
      {tasks.includes('ANSWER_CALLS') && <LanguagesCard />}
    </div>
  )
}

/** Fiche des langues parlées : lecture, puis « Modifier » pour ajouter ou retirer des langues. */
export function LanguagesCard() {
  const queryClient = useQueryClient()
  const desk = useCallCenter((s) => s.desk)
  const saved = desk?.agent.languages ?? []
  const [draft, setDraft] = useState<CallLanguage[] | null>(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  const editing = draft !== null

  async function save() {
    if (!draft) return
    setSaving(true)
    setMessage(null)
    try {
      await callCenter.setLanguages(draft)
      await queryClient.invalidateQueries({ queryKey: ['callcenter-desk'] })
      setDraft(null)
      setMessage({ tone: 'success', text: 'Langues enregistrées.' })
    } catch (e) {
      setMessage({ tone: 'danger', text: e instanceof ApiError ? e.message : 'Enregistrement impossible.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <SectionCard
      title="Langues que je parle"
      subtitle="Obligatoire : les appels vous sont proposés selon la langue de l’appelant."
      icon={<Languages />}
      tone="gold"
      action={
        !editing ? (
          <Button size="sm" variant="outline" disabled={!desk} onClick={() => { setMessage(null); setDraft(saved) }}>
            <Pencil size={14} /> Modifier
          </Button>
        ) : undefined
      }
    >
      {!editing ? (
        saved.length === 0 ? (
          <Feedback tone="warning">Aucune langue indiquée : vous ne pouvez pas passer « Disponible ». Cliquez sur « Modifier ».</Feedback>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {saved.map((l) => (
              <li key={l} className="inline-flex items-center gap-1.5 rounded-full bg-ma-navy-700/10 px-3 py-1.5 text-[13.5px] font-semibold text-ma-navy-700 dark:bg-white/[0.1] dark:text-ink">
                <Check size={14} /> {LANGUAGE_LABEL[l]}
              </li>
            ))}
          </ul>
        )
      ) : (
        <div className="space-y-4">
          <p className="text-[13px] text-ink-3">Cochez les langues que vous parlez couramment.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {LANGUAGES.map((l) => {
              const on = draft.includes(l)
              return (
                <label key={l} className={`flex cursor-pointer items-center gap-3 rounded-[14px] px-3.5 py-3 ring-1 transition ${on ? 'bg-ma-navy-700/[0.07] ring-ma-navy-700/30' : 'ring-hairline hover:bg-ink/[0.03]'}`}>
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[#2f42a0]"
                    checked={on}
                    onChange={() => setDraft(on ? draft.filter((x) => x !== l) : LANGUAGES.filter((x) => x === l || draft.includes(x)))}
                  />
                  <span className="text-[14px] font-semibold text-ink">{LANGUAGE_LABEL[l]}</span>
                </label>
              )
            })}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDraft(null)}>
              Annuler
            </Button>
            <Button onClick={save} disabled={saving || draft.length === 0}>
              {saving ? 'Enregistrement…' : 'Enregistrer'}
            </Button>
          </div>
        </div>
      )}
      {message && <div className="mt-3"><Feedback tone={message.tone}>{message.text}</Feedback></div>}
    </SectionCard>
  )
}
