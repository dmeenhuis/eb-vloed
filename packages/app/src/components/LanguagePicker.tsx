import { LANGUAGES, type Lang } from '../i18n'
import { useTranslation } from 'react-i18next'
import { cx } from './ui'

/** Automatic (device language) or a fixed language. */
export function LanguagePicker({ value, onChange }: { value: Lang | undefined; onChange: (lang: Lang | undefined) => void }) {
  const { t } = useTranslation()
  const options: { id: Lang | undefined; label: string }[] = [{ id: undefined, label: t('settings.languageAuto') }, ...LANGUAGES]
  return (
    <div className="grid grid-cols-3 gap-1 rounded-2xl bg-sunken p-1">
      {options.map((o) => (
        <button
          key={o.id ?? 'auto'}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cx('rounded-xl px-2 py-2 text-sm font-semibold transition', value === o.id ? 'bg-card text-ink shadow-sm' : 'text-muted')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
