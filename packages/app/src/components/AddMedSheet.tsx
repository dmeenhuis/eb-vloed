import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { availablePresets, medIdFor } from '../lib/meds'
import type { MedSchedule } from '../lib/types'
import { Button, Modal } from './ui'

/** Pick a common hormone or type a name. Calls `onAdd` with the id and name of the new medication. */
export function AddMedSheet({
  open,
  onClose,
  meds,
  onAdd,
}: {
  open: boolean
  onClose: () => void
  meds: MedSchedule[]
  onAdd: (id: string, name: string) => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const presets = availablePresets(meds)

  const add = (id: string, label: string) => {
    onAdd(id, label)
    setName('')
    onClose()
  }
  const addOwn = () => name.trim() && add(medIdFor(name.trim(), meds), name.trim())

  return (
    <Modal open={open} onClose={onClose} title={t('settings.meds.addTitle')}>
      {presets.length > 0 && (
        <section className="mb-5">
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">{t('settings.meds.common')}</h3>
          <div className="flex flex-wrap gap-2">
            {presets.map((p) => (
              <Button key={p.id} onClick={() => add(p.id, p.name)}>
                <Plus size={16} /> {p.name}
              </Button>
            ))}
          </div>
        </section>
      )}
      <section>
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">{t('settings.meds.own')}</h3>
        <div className="flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addOwn()}
            placeholder={t('settings.meds.ownPlaceholder')}
            enterKeyHint="done"
            className="min-w-0 flex-1 rounded-2xl bg-sunken px-3 text-base outline-none focus:ring-2 focus:ring-rose-500/50"
          />
          <Button variant="primary" onClick={addOwn} disabled={!name.trim()}>
            {t('settings.meds.addButton')}
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted">{t('settings.meds.brandHint')}</p>
      </section>
    </Modal>
  )
}
