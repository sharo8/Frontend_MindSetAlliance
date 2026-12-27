import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { axisTick, ChartFrame, ChartSummary, fmtNumber, GlassTooltip, useViz } from '../../components/charts/chart-kit'

/** Couleurs d'état, réservées aux états (jamais réutilisées pour une autre série). */
export const STATUS_COLORS: Record<string, string> = {
  COMPLETED: '#16a34a',
  MISSED: '#dc2626',
  ABANDONED: '#d97706',
  CLOSED: '#94a3b8',
}

type Series = { key: string; label: string; color: string }

/** Barres empilées par jour (une barre = un jour, un segment = un état). */
export function StackedDaysChart({
  data,
  series,
  title,
  subtitle,
  className,
}: {
  data: Record<string, string | number>[]
  series: Series[]
  title: string
  subtitle?: string
  className?: string
}) {
  const viz = useViz()
  const total = data.reduce((sum, row) => sum + series.reduce((s, x) => s + Number(row[x.key] ?? 0), 0), 0)
  return (
    <ChartFrame className={className} title={title} subtitle={subtitle} empty={total === 0} emptyMessage="Aucun appel sur cette période" summary={<ChartSummary label="Total" value={fmtNumber(total)} />}>
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 px-2">
        {series.map((x) => (
          <span key={x.key} className="inline-flex items-center gap-1.5 text-[12px] text-ink-2">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: x.color }} />
            {x.label}
          </span>
        ))}
      </div>
      <div className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={viz.grid} vertical={false} />
            <XAxis dataKey="label" tick={axisTick(viz.axis)} axisLine={false} tickLine={false} dy={8} interval="preserveStartEnd" minTickGap={12} />
            <YAxis allowDecimals={false} width={36} tick={axisTick(viz.axis)} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ fill: viz.dark ? 'rgba(255,255,255,0.035)' : 'rgba(17,27,63,0.035)' }}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload as Record<string, string | number> | undefined
                return (
                  <GlassTooltip
                    active={active}
                    title={String(row?.full ?? row?.label ?? '')}
                    rows={series.map((x) => ({ color: x.color, label: x.label, value: fmtNumber(Number(row?.[x.key] ?? 0)) }))}
                  />
                )
              }}
            />
            {series.map((x, i) => (
              <Bar
                key={x.key}
                dataKey={x.key}
                stackId="s"
                fill={x.color}
                stroke={viz.surface}
                strokeWidth={1}
                maxBarSize={38}
                radius={i === series.length - 1 ? [5, 5, 0, 0] : [0, 0, 0, 0]}
                animationDuration={800}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartFrame>
  )
}

/** Barres horizontales (motifs, agents) : libellé à gauche, valeur au bout de la barre. */
export function HorizontalBars({
  rows,
  title,
  subtitle,
  className,
  color = 1,
  format = fmtNumber,
  emptyMessage = 'Aucune donnée sur cette période',
}: {
  rows: { label: string; value: number; hint?: string }[]
  title: string
  subtitle?: string
  className?: string
  color?: 1 | 2 | 3 | 4 | 5 | 6
  format?: (n: number) => string
  emptyMessage?: string
}) {
  const viz = useViz()
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...rows.map((r) => r.value))
  const base = viz.series[color - 1]
  return (
    <ChartFrame className={className} title={title} subtitle={subtitle} empty={rows.length === 0 || rows.every((r) => r.value === 0)} emptyMessage={emptyMessage}>
      <ul className="space-y-2.5 px-2 py-1">
        {rows.map((r, i) => (
          <li key={r.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} title={r.hint}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
              <span className="min-w-0 truncate text-ink-2">{r.label}</span>
              <span className="shrink-0 font-semibold tabular-nums text-ink">{format(r.value)}</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-ink/[0.05] dark:bg-white/[0.06]">
              <div
                className="h-full rounded-full transition-[width,opacity] duration-700"
                style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, background: base, opacity: hover === null || hover === i ? 1 : 0.4 }}
              />
            </div>
            {r.hint && <p className="mt-0.5 text-[11.5px] text-ink-3">{r.hint}</p>}
          </li>
        ))}
      </ul>
    </ChartFrame>
  )
}

/** Appels par heure de la journée (0 h à 23 h), heures d'ouverture mises en avant. */
export function HoursChart({ byHour, title, subtitle, className }: { byHour: number[]; title: string; subtitle?: string; className?: string }) {
  const viz = useViz()
  const data = byHour.map((v, h) => ({ h: `${h} h`, v }))
  const peak = byHour.indexOf(Math.max(...byHour))
  const total = byHour.reduce((a, b) => a + b, 0)
  return (
    <ChartFrame
      className={className}
      title={title}
      subtitle={subtitle}
      empty={total === 0}
      emptyMessage="Aucun appel sur cette période"
      summary={total > 0 ? <ChartSummary label="Heure de pointe" value={`${peak} h – ${peak + 1} h`} /> : undefined}
    >
      <div className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={viz.grid} vertical={false} />
            <XAxis dataKey="h" tick={axisTick(viz.axis)} axisLine={false} tickLine={false} dy={8} interval={2} />
            <YAxis allowDecimals={false} width={32} tick={axisTick(viz.axis)} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ fill: viz.dark ? 'rgba(255,255,255,0.035)' : 'rgba(17,27,63,0.035)' }}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload as { h: string; v: number } | undefined
                return <GlassTooltip active={active} title={row?.h} rows={[{ color: viz.series[0], label: 'Appels reçus', value: fmtNumber(row?.v ?? 0) }]} />
              }}
            />
            <Bar dataKey="v" radius={[4, 4, 0, 0]} maxBarSize={22} animationDuration={800}>
              {data.map((_, i) => (
                <Cell key={i} fill={i === peak ? viz.series[1] : viz.series[0]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartFrame>
  )
}
