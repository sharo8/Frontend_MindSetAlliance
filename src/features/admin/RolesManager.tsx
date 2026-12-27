import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2, UsersRound } from 'lucide-react'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Feedback } from '../../components/ui/feedback'
import { FieldLabel, Input, Select, Textarea } from '../../components/ui/input'
import { Modal } from '../../components/ui/modal'
import { SectionCard } from '../../components/ui/toolbar'
import { fetchProjects } from '../../lib/api/domain'
import { ApiError } from '../../lib/api/client'
import { createRole, deleteRole, updateRole, type RoleRow } from '../../lib/api/iam-admin'

/** Branches de MA Workspace où un rôle peut être rattaché. */
export const BRANCH_ALL = 'ALL'
export const BRANCH_COMPANY = 'ENTREPRISE'

export function branchLabel(code: string | null | undefined, projects?: { code: string; nom: string }[]) {
  if (!code) return 'Mindset Alliance'
  return projects?.find((p) => p.code === code)?.nom ?? (code === 'CNN' ? 'Colis na Nga' : code === 'CCA' ? 'Call center agence' : code)
}

type Draft = { id?: number; libelle: string; description: string; branche: string; systeme?: boolean; agentsCount?: number }

/**
 * Rôles de MA Workspace : l'administration crée un rôle dans une branche (Mindset Alliance,
 * Colis na Nga, Call center agence…), coche ses tâches dans la matrice ci-dessous, puis
 * l'attribue aux agents dans « Gestion des accès ».
 */
export function RolesManager({ roles, branch }: { roles: RoleRow[]; branch: string }) {
  const queryClient = useQueryClient()
  const projects = useQuery({ queryKey: ['projects'], queryFn: fetchProjects })
  const branches = (projects.data ?? []).filter((p) => !['SSS'].includes(p.code) && !['INACTIF', 'DESACTIVE'].includes((p.statut ?? '').toUpperCase()))
  const [draft, setDraft] = useState<Draft | null>(null)
  const [toDelete, setToDelete] = useState<RoleRow | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['rbac-roles'] })
  const save = useMutation({
    mutationFn: (d: Draft) => {
      const body = { libelle: d.libelle.trim(), description: d.description.trim() || null, branche: d.branche === BRANCH_COMPANY ? null : d.branche }
      return d.id ? updateRole(d.id, body) : createRole(body)
    },
    onSuccess: (row) => {
      setDraft(null)
      setNotice(`${row.message ?? 'Rôle enregistré.'} Cochez maintenant ses tâches dans la matrice, puis attribuez-le aux agents dans « Gestion des accès ».`)
      void refresh()
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : 'Enregistrement impossible.'),
  })
  const remove = useMutation({
    mutationFn: (id: number) => deleteRole(id),
    onSuccess: () => {
      setToDelete(null)
      setNotice('Rôle supprimé.')
      void refresh()
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : 'Suppression impossible.'),
  })

  const shown = roles.filter((r) => branch === BRANCH_ALL || (branch === BRANCH_COMPANY ? !r.branche : r.branche === branch))
  const groups = new Map<string, RoleRow[]>()
  for (const r of shown) {
    const key = r.branche ?? BRANCH_COMPANY
    groups.set(key, [...(groups.get(key) ?? []), r])
  }

  return (
    <SectionCard
      title="Rôles par branche"
      subtitle="Créez un rôle dans la branche concernée, cochez ses tâches, puis attribuez-le aux agents."
      action={
        <Button
          size="sm"
          onClick={() => {
            setError(null)
            setDraft({ libelle: '', description: '', branche: branch === BRANCH_ALL ? BRANCH_COMPANY : branch })
          }}
        >
          <Plus size={15} /> Nouveau rôle
        </Button>
      }
    >
      {notice && <Feedback tone="success">{notice}</Feedback>}
      <div className="mt-3 space-y-4">
        {[...groups.entries()].map(([key, list]) => (
          <div key={key}>
            <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-ink-3">{branchLabel(key === BRANCH_COMPANY ? null : key, branches)}</p>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((r) => (
                <div key={r.id} className="flex items-start gap-3 rounded-[14px] bg-ink/[0.035] p-3 dark:bg-white/[0.04]">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-[14px] font-semibold text-ink">{r.libelle}</p>
                      {r.systeme ? <Badge tone="muted">Fourni</Badge> : <Badge tone="gold">Créé</Badge>}
                    </div>
                    {r.description && <p className="mt-0.5 line-clamp-2 text-[12.5px] text-ink-3">{r.description}</p>}
                    <p className="mt-1 inline-flex items-center gap-1 text-[12px] text-ink-3">
                      <UsersRound size={12} /> {r.agentsCount ?? 0} agent(s)
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Modifier"
                      onClick={() => {
                        setError(null)
                        setDraft({ id: r.id, libelle: r.libelle, description: r.description ?? '', branche: r.branche ?? BRANCH_COMPANY, systeme: r.systeme, agentsCount: r.agentsCount })
                      }}
                    >
                      <Pencil size={15} />
                    </Button>
                    {!r.systeme && (
                      <Button size="icon" variant="ghost" aria-label="Supprimer" onClick={() => { setError(null); setToDelete(r) }}>
                        <Trash2 size={15} />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={Boolean(draft)}
        onClose={() => setDraft(null)}
        title={draft?.id ? 'Modifier le rôle' : 'Nouveau rôle'}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDraft(null)}>
              Annuler
            </Button>
            <Button disabled={!draft?.libelle.trim() || save.isPending} onClick={() => draft && save.mutate(draft)}>
              {save.isPending ? 'Enregistrement…' : 'Enregistrer'}
            </Button>
          </div>
        }
      >
        {draft && (
          <div className="space-y-3">
            {error && <Feedback tone="danger">{error}</Feedback>}
            <div>
              <FieldLabel>Nom du rôle *</FieldLabel>
              <Input value={draft.libelle} onChange={(e) => setDraft({ ...draft, libelle: e.target.value })} placeholder="Ex. Agent du call center" />
            </div>
            <div>
              <FieldLabel>Branche</FieldLabel>
              <Select
                value={draft.branche}
                disabled={draft.systeme || (Boolean(draft.id) && (draft.agentsCount ?? 0) > 0)}
                onChange={(e) => setDraft({ ...draft, branche: e.target.value })}
              >
                <option value={BRANCH_COMPANY}>Mindset Alliance (toute l’entreprise)</option>
                {branches.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.nom}
                  </option>
                ))}
              </Select>
              {draft.id && (draft.agentsCount ?? 0) > 0 && !draft.systeme && (
                <p className="mt-1 text-[12px] text-ink-3">Rôle attribué à des agents : sa branche ne peut plus changer.</p>
              )}
            </div>
            <div>
              <FieldLabel hint="facultatif">Ce que fait ce rôle</FieldLabel>
              <Textarea rows={3} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        title="Supprimer ce rôle ?"
        subtitle={toDelete?.libelle}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setToDelete(null)}>
              Annuler
            </Button>
            <Button variant="danger" disabled={remove.isPending} onClick={() => toDelete && remove.mutate(toDelete.id)}>
              Supprimer
            </Button>
          </div>
        }
      >
        {error ? <Feedback tone="danger">{error}</Feedback> : <p className="text-[14px] text-ink-2">Le rôle et ses tâches seront supprimés. Il ne doit plus être attribué à aucun agent.</p>}
      </Modal>
    </SectionCard>
  )
}
