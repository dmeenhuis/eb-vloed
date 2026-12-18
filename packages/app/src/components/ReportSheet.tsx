import { useState } from 'react'
import { Check, FileText } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { createReport, REPORT_PERIODS } from '../lib/report'
import { useStore } from '../lib/store'
import { usePlatform } from '../platform'
import { Button, cx, Modal, useToast } from './ui'

const PERIOD_KEYS = { 30: 'd30', 90: 'd90', 180: 'd180', 365: 'd365', 0: 'all' } as const

/** Choose a period and share the report for the doctor (an HTML page, see lib/report.ts). */
export function ReportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const { entries, settings, cycle, today } = useStore()
  const { saveFile } = usePlatform()
  const toast = useToast()
  const [days, setDays] = useState<number>(90)
  const [busy, setBusy] = useState(false)

  async function make() {
    setBusy(true)
    try {
      const blob = await createReport({ entries, settings, cycle, today, days })
      if (await saveFile(blob, `eb-en-vloed-rapport-${today}.html`)) onClose()
    } catch (e) {
      toast(t('settings.report.failed', { message: (e as Error).message }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('settings.report.title')}
      footer={
        <Button variant="primary" className="w-full" onClick={() => void make()} disabled={busy}>
          <FileText size={18} /> {busy ? t('settings.report.busy') : t('settings.report.make')}
        </Button>
      }
    >
      <p className="mb-2 text-sm font-semibold">{t('settings.report.period')}</p>
      <div role="radiogroup" className="space-y-1.5">
        {REPORT_PERIODS.map((d) => (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={days === d}
            onClick={() => setDays(d)}
            className={cx('flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[15px]', days === d ? 'bg-rose-500/10 ring-2 ring-rose-500' : 'bg-sunken')}
          >
            <span className={cx('grid size-5 shrink-0 place-items-center rounded-full', days === d ? 'bg-rose-500 text-white' : 'border-2 border-line')}>
              {days === d && <Check size={12} strokeWidth={3} />}
            </span>
            {t(`settings.report.periods.${PERIOD_KEYS[d]}`)}
          </button>
        ))}
      </div>
      <p className="mt-4 mb-2 text-xs leading-relaxed text-muted">{t('settings.report.hint')}</p>
    </Modal>
  )
}
