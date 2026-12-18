import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { addDays, formatMonthYear } from '../lib/date'
import { useStore } from '../lib/store'
import type { ISODate } from '../lib/types'
import { MonthGrid, monthPrefix, useMonth } from './MonthCalendar'
import { Button, Modal } from './ui'

interface PickerProps {
  value: ISODate
  onSelect: (d: ISODate) => void
  /** Selectable range; by default any day up to today. */
  min?: ISODate
  max?: ISODate
  /** Also days after today (up to max, if given). */
  allowFuture?: boolean
}

export function DatePickerSheet({ open, onClose, title, ...picker }: PickerProps & { open: boolean; onClose: () => void; title?: string }) {
  const { t } = useTranslation()
  return (
    <Modal open={open} onClose={onClose} title={title ?? t('datePicker.title')}>
      <PickerContent {...picker} />
    </Modal>
  )
}

function PickerContent({ value, onSelect, min, max: maxProp, allowFuture = false }: PickerProps) {
  const { t } = useTranslation()
  const { today } = useStore()
  const max = allowFuture ? maxProp : maxProp && maxProp < today ? maxProp : today
  const { month, shift } = useMonth(value)
  const atLastMonth = !!max && monthPrefix(month) >= max.slice(0, 7)
  const atFirstMonth = !!min && monthPrefix(month) <= min.slice(0, 7)
  const inRange = (d: ISODate) => (!min || d >= min) && (!max || d <= max)
  const yesterday = addDays(today, -1)
  const navBtn = 'grid size-10 place-items-center rounded-full bg-sunken disabled:opacity-30'

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-base font-semibold">{formatMonthYear(new Date(month.y, month.m, 1))}</span>
        <div className="flex gap-1.5">
          <button type="button" className={navBtn} onClick={() => shift(-1)} disabled={atFirstMonth} aria-label={t('common.prevMonth')}>
            <ChevronLeft size={20} />
          </button>
          <button type="button" className={navBtn} onClick={() => shift(1)} disabled={atLastMonth} aria-label={t('common.nextMonth')}>
            <ChevronRight size={20} />
          </button>
        </div>
      </div>
      <MonthGrid month={month} onShift={shift} hasNext={!atLastMonth} hasPrev={!atFirstMonth} onSelect={onSelect} selected={value} min={min} max={max} allowFuture={allowFuture} />
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button onClick={() => onSelect(yesterday)} disabled={!inRange(yesterday)}>
          {t('common.yesterday')}
        </Button>
        <Button variant="primary" onClick={() => onSelect(today)} disabled={!inRange(today)}>
          {t('common.today')}
        </Button>
      </div>
    </div>
  )
}
