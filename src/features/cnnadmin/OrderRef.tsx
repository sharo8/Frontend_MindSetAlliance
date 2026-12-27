import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Copy, Hash } from 'lucide-react'
import { cn } from '../../lib/utils'

/** Référence affichée partout : #CNB- suivi des 8 premiers caractères de l'identifiant. */
export const orderRef = (id: string) => `#CNB-${id.slice(0, 8).toUpperCase()}`

/** Normalise une saisie « #CNB-90EE519F », « cnb-90ee519f » ou « 90EE519F » pour la recherche. */
export const normalizeRefQuery = (q: string) => q.trim().replace(/^#/, '').replace(/^cnb-/i, '').toLowerCase()

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const { t } = useTranslation()
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      onClick={async (e) => {
        e.stopPropagation()
        if (await copy(text)) {
          setDone(true)
          window.setTimeout(() => setDone(false), 1600)
        }
      }}
      className={cn(
        'press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition-colors',
        done ? 'bg-status-success text-white' : 'bg-white text-[#9a5b00] shadow-sm hover:bg-white/90 dark:bg-white/10 dark:text-[#f5c451]',
      )}
    >
      {done ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {done ? t('cnnOrder.copied', 'Copié') : label}
    </button>
  )
}

/** Carte de la référence de la commande, bien visible, prête à copier (référence et identifiant complet). */
export function OrderRefCard({ id }: { id: string }) {
  const { t } = useTranslation()
  const ref = orderRef(id)
  return (
    <div className="relative overflow-hidden rounded-[18px] border border-[#f0c35a]/60 bg-gradient-to-br from-[#fff6dc] via-[#fff1cc] to-[#ffe6ad] p-4 dark:border-[#f5c451]/25 dark:from-[#3a2e12] dark:via-[#2f2610] dark:to-[#2a210d]">
      <Hash className="pointer-events-none absolute -right-3 -top-4 h-24 w-24 text-[#e0a800]/15" />
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9a5b00] dark:text-[#f5c451]">
        {t('cnnOrder.refTitle', 'Référence de la commande')}
      </p>
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3">
        <span className="select-all font-mono text-[24px] font-bold tracking-wide text-ink">{ref}</span>
        <CopyButton text={ref} label={t('cnnOrder.copyRef', 'Copier')} />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#e0a800]/20 pt-2.5">
        <span className="min-w-0">
          <span className="block text-[11px] text-ink-3">{t('cnnOrder.fullId', 'Identifiant complet')}</span>
          <span className="block select-all break-all font-mono text-[12px] text-ink-2">{id}</span>
        </span>
        <CopyButton text={id} label={t('cnnOrder.copyId', 'Copier l’ID')} />
      </div>
    </div>
  )
}
