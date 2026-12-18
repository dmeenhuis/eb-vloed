import { useState } from 'react'
import { CalendarDays, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { formatDayMonthYear } from '../lib/date'
import { doseChangeRange, medDoseChanges, removeDoseChange, setDoseChange } from '../lib/meds'
import { useStore } from '../lib/store'
import type { MedSchedule } from '../lib/types'
import { DatePickerSheet } from './DatePickerSheet'
import { Button, Modal, useConfirm } from './ui'

/** Edit one dose change: from which day it applies, a note, or remove it. */
export function DoseChangeSheet({ medId, index, onClose }: { medId: string; index: number | undefined; onClose: () => void }) {
  const { t } = useTranslation()
  const { settings, updateSettings } = useStore()
  const confirm = useConfirm()
  const [picking, setPicking] = useState(false)
  const med = settings.meds.find((m) => m.id === medId)
  const change = med && index !== undefined ? medDoseChanges(med)[index] : undefined

  const update = (fn: (m: MedSchedule) => MedSchedule) => updateSettings((s) => ({ ...s, meds: s.meds.map((m) => (m.id === medId ? fn(m) : m)) }))

  async function remove() {
    if (!change) return
    const ok = await confirm({
      title: t('settings.meds.doseChange.removeTitle'),
      message: t('settings.meds.doseChange.removeMessage', { from: change.from || '–', to: change.to || '–' }),
      confirmLabel: t('settings.meds.remove'),
      danger: true,
    })
    if (!ok) return
    update((m) => removeDoseChange(m, change.index))
    onClose()
  }

  const range = med && change ? doseChangeRange(med, change.index) : undefined

  return (
    <>
      <Modal
        open={!!change}
        onClose={onClose}
        title={t('settings.meds.doseChange.title')}
        footer={
          <div className="grid grid-cols-2 gap-2">
            <Button variant="danger" onClick={() => void remove()}>
              <Trash2 size={16} /> {t('settings.meds.remove')}
            </Button>
            <Button variant="primary" onClick={onClose}>
              {t('common.done')}
            </Button>
          </div>
        }
      >
        {change && range && (
          <div className="space-y-4 pb-2">
            <p className="text-[15px]">
              <b>{change.name}</b>: {change.from || '–'} → {change.to || '–'}
            </p>
            <div>
              <span className="block text-sm font-semibold">{t('settings.meds.doseChange.from')}</span>
              <button
                type="button"
                onClick={() => setPicking(true)}
                aria-haspopup="dialog"
                className="mt-1.5 flex w-full items-center justify-between rounded-xl bg-sunken px-3 py-2.5 text-left text-base"
              >
                {formatDayMonthYear(change.date)}
                <CalendarDays size={18} className="text-muted" />
              </button>
              <span className="mt-1 block text-xs text-muted">{t('settings.meds.doseChange.fromHint')}</span>
            </div>
            <label className="block">
              <span className="block text-sm font-semibold">{t('settings.meds.doseChange.note')}</span>
              <textarea
                value={change.note ?? ''}
                onChange={(e) => update((m) => setDoseChange(m, change.index, { note: e.target.value }))}
                rows={2}
                placeholder={t('settings.meds.doseChange.notePlaceholder')}
                className="mt-1.5 w-full resize-none rounded-xl bg-sunken p-3 text-base outline-none placeholder:text-muted/70 focus:ring-2 focus:ring-rose-500/50 [field-sizing:content]"
              />
            </label>
          </div>
        )}
      </Modal>
      {change && range && (
        <DatePickerSheet
          open={picking}
          onClose={() => setPicking(false)}
          title={t('settings.meds.doseChange.from')}
          value={change.date}
          min={range.min}
          max={range.max}
          allowFuture
          onSelect={(date) => {
            update((m) => setDoseChange(m, change.index, { date }))
            setPicking(false)
          }}
        />
      )}
    </>
  )
}
