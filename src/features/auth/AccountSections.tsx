import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Circle, Eye, EyeOff, KeyRound, Lock, Pencil, ShieldCheck, UserRound } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { AgentPhotoField } from '../../components/ui/AgentPhotoField'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Card } from '../../components/ui/card'
import { Feedback } from '../../components/ui/feedback'
import { FieldLabel, Input } from '../../components/ui/input'
import { RoleScopeBadges } from '../../components/ui/role-scope-badges'
import { Skeleton } from '../../components/ui/skeleton'
import { SectionCard } from '../../components/ui/toolbar'
import { ApiError } from '../../lib/api/client'
import { changePassword, fetchMe, updateMe } from '../../lib/api/auth'
import { useAuthStore } from '../../lib/auth/auth-store'
import { useProjectStore } from '../../lib/projects/project-store'
import { PROJECT_LABELS } from '../../lib/rbac/rbac'
import { cn } from '../../lib/utils'

const COMPLEXITY = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/

/** Nom de l'espace choisi dans l'en-tête. */
export function workspaceLabel(code: string) {
  return code === 'ENTREPRISE' ? 'Mindset Alliance' : PROJECT_LABELS[code] ?? code
}

/** Ligne de la fiche : libellé à gauche, valeur à droite (empilés sur petit écran). */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-center sm:gap-4">
      <dt className="text-[12.5px] font-medium text-ink-3">{label}</dt>
      <dd className="min-w-0 text-[14px] text-ink">{children}</dd>
    </div>
  )
}

/** En-tête + informations personnelles : fiche en lecture, bouton « Modifier » pour éditer. */
export function IdentityCard() {
  const queryClient = useQueryClient()
  const project = useProjectStore((s) => s.currentProject)
  const profile = useQuery({ queryKey: ['agents-me'], queryFn: fetchMe })
  const agent = profile.data
  const [editing, setEditing] = useState(false)
  const [prenom, setPrenom] = useState('')
  const [nom, setNom] = useState('')
  const [telephone, setTelephone] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)

  const reset = () => {
    setPrenom(agent?.prenom ?? '')
    setNom(agent?.nom ?? '')
    setTelephone(agent?.telephone ?? '')
    setPhoto(agent?.photo ?? null)
    setPhotoError(null)
  }
  useEffect(reset, [agent]) // eslint-disable-line react-hooks/exhaustive-deps

  const save = useMutation({
    mutationFn: () => updateMe({ nom: nom.trim(), prenom: prenom.trim(), telephone: telephone.trim(), photo }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['agents-me'], updated)
      void queryClient.invalidateQueries({ queryKey: ['agents-me'] })
      void queryClient.invalidateQueries({ queryKey: ['agent-photo'] })
      setEditing(false)
      setMessage({ tone: 'success', text: 'Informations enregistrées.' })
    },
    onError: (e) => setMessage({ tone: 'danger', text: e instanceof ApiError ? e.message : 'Enregistrement impossible.' }),
  })

  // Rôles de l'espace choisi (les rôles valables partout sont gardés).
  const roles = (agent?.roles ?? []).filter((r) => !r.projectCode || project === 'ENTREPRISE' || r.projectCode === project)
  const fullName = `${agent?.prenom ?? ''} ${agent?.nom ?? ''}`.trim()

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden">
        <div className="flex flex-col items-center gap-5 px-5 py-6 text-center sm:flex-row sm:px-7 sm:text-left">
          {editing ? (
            <AgentPhotoField prenom={prenom} nom={nom} value={photo} error={photoError} onError={setPhotoError} onChange={setPhoto} size="lg" layout="avatar" />
          ) : agent?.photo ? (
            <img src={agent.photo} alt="" className="h-20 w-20 rounded-full object-cover ring-4 ring-surface" />
          ) : (
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-ma-navy-700/10 text-[26px] font-bold text-ma-navy-700 dark:bg-white/[0.1] dark:text-ink">
              {(agent?.prenom?.[0] ?? '') + (agent?.nom?.[0] ?? '')}
            </span>
          )}
          <div className="min-w-0 flex-1">
            {profile.isLoading ? (
              <div className="space-y-2.5">
                <Skeleton className="mx-auto h-7 w-56 sm:mx-0" />
                <Skeleton className="mx-auto h-4 w-44 sm:mx-0" />
              </div>
            ) : (
              <>
                <h2 className="text-[24px] font-bold leading-tight tracking-[-0.03em] text-ink sm:text-[26px]">{fullName || '–'}</h2>
                <p className="mt-1 truncate text-[14px] text-ink-3">
                  {workspaceLabel(project)}
                  {agent?.departement ? ` · ${agent.departement}` : ''}
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
                  {roles.map((r, i) => (
                    <RoleScopeBadges key={`${r.role}-${r.projectCode}-${i}`} role={r.role} projectCode={r.projectCode} />
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </Card>

      <SectionCard
        title="Informations personnelles"
        subtitle="Valables dans tous les espaces : Mindset Alliance, Colis na Nga, call center…"
        icon={<UserRound />}
        tone="navy"
        action={
          !editing ? (
            <Button size="sm" variant="outline" onClick={() => { setMessage(null); setEditing(true) }} disabled={!agent}>
              <Pencil size={14} /> Modifier
            </Button>
          ) : undefined
        }
      >
        {!editing ? (
          <dl className="divide-y divide-hairline">
            <Row label="Prénom">{agent?.prenom || '—'}</Row>
            <Row label="Nom">{agent?.nom || '—'}</Row>
            <Row label="E-mail professionnel">
              <span className="inline-flex items-center gap-1.5">
                {agent?.email ?? '—'} <Lock className="h-3.5 w-3.5 text-ink-3" aria-label="Non modifiable" />
              </span>
            </Row>
            <Row label="Téléphone">{agent?.telephone || <span className="text-ink-3">Non renseigné</span>}</Row>
            <Row label={`Rôle · ${workspaceLabel(project)}`}>
              <div className="flex flex-wrap gap-1.5">
                {roles.length ? roles.map((r, i) => <RoleScopeBadges key={i} role={r.role} projectCode={r.projectCode} />) : <span className="text-ink-3">Aucun rôle dans cet espace</span>}
              </div>
            </Row>
            <Row label="Statut">
              <div className="flex flex-wrap gap-1.5">
                <Badge dot tone={agent?.statut === 'ACTIF' ? 'success' : 'danger'}>{agent?.statut === 'ACTIF' ? 'Actif' : 'Inactif'}</Badge>
                {agent?.twoFactorEnabled && (
                  <Badge tone="info">
                    <ShieldCheck className="h-3 w-3" aria-hidden /> Double authentification
                  </Badge>
                )}
              </div>
            </Row>
          </dl>
        ) : (
          <form
            autoComplete="off"
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              save.mutate()
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block min-w-0">
                <FieldLabel>Prénom</FieldLabel>
                <Input value={prenom} autoComplete="given-name" onChange={(e) => setPrenom(e.target.value)} required />
              </label>
              <label className="block min-w-0">
                <FieldLabel>Nom</FieldLabel>
                <Input value={nom} autoComplete="family-name" onChange={(e) => setNom(e.target.value)} required />
              </label>
            </div>
            <label className="block">
              <FieldLabel hint="non modifiable">E-mail professionnel</FieldLabel>
              <Input value={agent?.email ?? ''} readOnly disabled />
            </label>
            <label className="block">
              <FieldLabel>Téléphone</FieldLabel>
              <Input type="tel" name="ma-telephone" autoComplete="tel" inputMode="tel" placeholder="+243 81 234 5678" value={telephone} onChange={(e) => setTelephone(e.target.value)} />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => { reset(); setEditing(false) }}>
                Annuler
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? 'Enregistrement…' : 'Enregistrer'}
              </Button>
            </div>
          </form>
        )}
        {message && <div className="mt-3"><Feedback tone={message.tone}>{message.text}</Feedback></div>}
      </SectionCard>
    </div>
  )
}

/** Champ mot de passe : jamais prérempli par le navigateur, bouton pour voir ou cacher. */
function PasswordField({ label, value, onChange, invalid, name }: { label: string; value: string; onChange: (v: string) => void; invalid?: boolean; name: string }) {
  const [visible, setVisible] = useState(false)
  const [locked, setLocked] = useState(true)
  return (
    <label className="block min-w-0">
      <FieldLabel>{label}</FieldLabel>
      <div className="relative">
        <Input
          type={visible ? 'text' : 'password'}
          name={name}
          autoComplete="new-password"
          data-lpignore="true"
          data-1p-ignore="true"
          readOnly={locked}
          onFocus={() => setLocked(false)}
          aria-invalid={invalid}
          className="pr-11"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Cacher le mot de passe' : 'Afficher le mot de passe'}
          className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-3 hover:bg-ink/[0.06] hover:text-ink"
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    </label>
  )
}

function Rule({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className={cn('flex items-center gap-1.5 text-[12.5px]', ok ? 'text-status-success' : 'text-ink-3')}>
      {ok ? <Check className="h-3.5 w-3.5" strokeWidth={2.6} /> : <Circle className="h-3 w-3" strokeWidth={2} />}
      {children}
    </li>
  )
}

/** Changement du mot de passe : mot de passe actuel d'abord, puis le nouveau deux fois. */
export function PasswordCard() {
  const applyTokens = useAuthStore((s) => s.applyTokens)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  const valid = Boolean(current) && COMPLEXITY.test(next) && next === confirm && next !== current
  const save = useMutation({
    mutationFn: () => changePassword(current, next),
    onSuccess: (result) => {
      if (result.accessToken && result.refreshToken && result.expiresIn) applyTokens(result.accessToken, result.refreshToken, result.expiresIn)
      setCurrent('')
      setNext('')
      setConfirm('')
      setMessage({ tone: 'success', text: result.message || 'Mot de passe changé.' })
    },
    onError: (e) => setMessage({ tone: 'danger', text: e instanceof ApiError ? e.message : 'Changement impossible.' }),
  })
  return (
    <SectionCard title="Mot de passe" subtitle="Au moins 8 caractères, une lettre et un chiffre." icon={<KeyRound />} tone="gold">
      <form
        autoComplete="off"
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) save.mutate()
        }}
      >
        <PasswordField name="ma-pwd-actuel" label="Mot de passe actuel" value={current} onChange={setCurrent} />
        <div className="grid gap-3 sm:grid-cols-2">
          <PasswordField name="ma-pwd-nouveau" label="Nouveau mot de passe" value={next} onChange={setNext} />
          <PasswordField name="ma-pwd-confirmation" label="Confirmation" value={confirm} onChange={setConfirm} invalid={Boolean(confirm) && confirm !== next} />
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
          <Rule ok={next.length >= 8}>8 caractères minimum</Rule>
          <Rule ok={/[A-Za-z]/.test(next)}>Une lettre</Rule>
          <Rule ok={/\d/.test(next)}>Un chiffre</Rule>
          <Rule ok={Boolean(next) && confirm === next}>Confirmation identique</Rule>
          {Boolean(current) && next === current && <Rule ok={false}>Différent de l’actuel</Rule>}
        </ul>
        {message && <Feedback tone={message.tone}>{message.text}</Feedback>}
        <div className="flex justify-end">
          <Button type="submit" disabled={!valid || save.isPending}>
            {save.isPending ? 'Changement…' : 'Changer le mot de passe'}
          </Button>
        </div>
      </form>
    </SectionCard>
  )
}
