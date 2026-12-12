import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Minus, Plus, Scale } from 'lucide-react'
import { formatDayMonth } from '../lib/date'
import { useStore } from '../lib/store'
import type { ISODate } from '../lib/types'
import { formatWeight, formatWeightDelta, parseWeight, previousWeight, stepWeight } from '../lib/weight'
import { Card, cx } from './ui'

/** Weight in kg. Optional on any day; −/+ start from the previous weighing, so a small change takes two taps. */
export function WeightCard({ date }: { date: ISODate }) {
  const { t } = useTranslation()
  const { entries, updateEntry } = useStore()
  const saved = entries.get(date)?.weight
  const previous = previousWeight(entries, date)
  const [text, setText] = useState(saved !== undefined ? formatWeight(saved) : '')
  const pending = useRef<string | null>(null)

  const save = useCallback((weight: number | undefined) => updateEntry(date, (e) => ({ ...e, weight })), [date, updateEntry])

  const flush = useCallback(() => {
    if (pending.current === null) return
    const value = pending.current
    pending.current = null
    const weight = parseWeight(value)
    if (value.trim() === '') save(undefined)
    else if (weight !== undefined) save(weight)
  }, [save])

  useEffect(() => {
    const t = window.setTimeout(flush, 800)
    return () => window.clearTimeout(t)
  }, [text, flush])
  useEffect(() => flush, [flush])

  const current = parseWeight(text)
  const invalid = text.trim() !== '' && current === undefined
  const base = current ?? previous?.weight

  const step = (direction: 1 | -1) => {
    if (base === undefined) return
    // Starting from an empty field, the first tap fills in the previous weight.
    const next = current === undefined ? base : stepWeight(base, direction)
    pending.current = null
    setText(formatWeight(next))
    save(next)
  }

  const btn = 'grid size-12 shrink-0 place-items-center rounded-2xl bg-sunken text-ink transition active:scale-95 disabled:opacity-30'

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          {t('weight')}
          {saved !== undefined && (
            <span className="animate-pop grid size-5 place-items-center rounded-full bg-emerald-500 text-white">
              <Check size={13} strokeWidth={3} />
            </span>
          )}
        </span>
      }
      action={<Scale size={18} className="text-muted" />}
    >
      <div className="flex items-center gap-2">
        <button type="button" className={btn} onClick={() => step(-1)} disabled={base === undefined} aria-label={t('weightCard.less', { step: formatWeight(0.1) })}>
          <Minus size={20} />
        </button>
        <label
          className={cx(
            'flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-sunken px-3 focus-within:ring-2',
            invalid ? 'ring-2 ring-red-500/60' : 'focus-within:ring-rose-500/50',
          )}
        >
          <input
            value={text}
            onChange={(e) => {
              pending.current = e.target.value
              setText(e.target.value)
            }}
            onBlur={() => {
              flush()
              // Show the value as it was understood, e.g. "68, 4" → "68,4".
              const weight = parseWeight(text)
              if (weight !== undefined) setText(formatWeight(weight))
            }}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            placeholder={formatWeight(previous?.weight ?? 0)}
            aria-label={t('weightCard.inputLabel')}
            aria-invalid={invalid}
            className="w-24 min-w-0 bg-transparent text-right text-2xl font-semibold tabular-nums outline-none placeholder:text-muted/50"
          />
          <span className="text-base font-medium text-muted">kg</span>
        </label>
        <button type="button" className={btn} onClick={() => step(1)} disabled={base === undefined} aria-label={t('weightCard.more', { step: formatWeight(0.1) })}>
          <Plus size={20} />
        </button>
      </div>
      <p className={cx('mt-2 text-center text-xs', invalid ? 'text-red-600 dark:text-red-400' : 'text-muted')}>
        {invalid
          ? t('weightCard.invalid', { example: formatWeight(68.4) })
          : previous
            ? t('weightCard.previous', { weight: formatWeight(previous.weight), date: formatDayMonth(previous.date) }) +
              (current !== undefined ? ` · ${formatWeightDelta(current - previous.weight)} kg` : '')
            : t('weightCard.optional')}
      </p>
    </Card>
  )
}
