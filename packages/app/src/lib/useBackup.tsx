import { useCallback, useRef } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { useConfirm, useToast } from '../components/ui'
import { usePlatform } from '../platform'
import { createBackup, parseBackup } from './backup'
import { formatDayMonthYear, today } from './date'
import { useStore } from './store'

export const BACKUP_REMINDER_DAYS = 14

export function useBackup() {
  const { entries, settings, updateSettings } = useStore()
  const { saveFile } = usePlatform()

  const makeBackup = useCallback(async () => {
    const saved = await saveFile(createBackup(entries, settings), `eb-en-vloed-backup-${today()}.json`)
    if (saved) updateSettings((s) => ({ ...s, lastBackupAt: Date.now() }))
  }, [entries, settings, updateSettings, saveFile])

  const daysSinceBackup = settings.lastBackupAt ? Math.floor((Date.now() - settings.lastBackupAt) / 86_400_000) : undefined
  const backupDue = entries.size >= 7 && (daysSinceBackup === undefined || daysSinceBackup >= BACKUP_REMINDER_DAYS)

  return { makeBackup, daysSinceBackup, backupDue }
}

/** Choosing a backup file and restoring it after confirmation. Render `input` once; call `choose` from a tap handler. */
export function useRestoreBackup() {
  const { t } = useTranslation()
  const { replaceAll } = useStore()
  const confirm = useConfirm()
  const toast = useToast()
  const ref = useRef<HTMLInputElement>(null)

  async function restore(file: File) {
    try {
      const backup = parseBackup(await file.text())
      const ok = await confirm({
        title: t('settings.data.restoreTitle'),
        message: (
          <Trans
            i18nKey="settings.data.restoreMessage"
            values={{ date: formatDayMonthYear(backup.exportedAt.slice(0, 10)), days: t('common.days', { count: backup.entries.length }) }}
            components={{ b: <b /> }}
          />
        ),
        confirmLabel: t('settings.data.restoreConfirm'),
        danger: true,
      })
      if (!ok) return
      await replaceAll(backup.entries, backup.settings)
      toast(t('settings.data.restored'))
    } catch (e) {
      toast((e as Error).message)
    }
  }

  const input = (
    <input
      ref={ref}
      type="file"
      accept="application/json,.json"
      hidden
      onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) void restore(f)
      }}
    />
  )

  return { choose: () => ref.current?.click(), input }
}
