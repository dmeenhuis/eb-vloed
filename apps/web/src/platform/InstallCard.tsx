import { Share, Smartphone, SquarePlus } from 'lucide-react'
import { Button, Card, useTranslation } from '@eb-en-vloed/app'
import { isIOS, isStandalone } from './device'
import { useInstallPrompt } from './install'

/** Android/Chrome: install button via the browser prompt. */
export function InstallCard() {
  const install = useInstallPrompt()
  const { t } = useTranslation('web')
  if (isStandalone()) return null
  if (isIOS()) return <IOSInstallCard />
  if (!install) return null
  return (
    <Card>
      <div className="flex items-center gap-3">
        <Smartphone size={22} className="shrink-0 text-rose-500" />
        <p className="flex-1 text-sm">{t('install.prompt')}</p>
        <Button variant="primary" onClick={install}>
          {t('install.button')}
        </Button>
      </div>
    </Card>
  )
}

/** iOS has no install prompt: explain "Add to Home Screen". Only shown in the browser, never in the installed app. */
export function IOSInstallCard() {
  const { t } = useTranslation('web')
  if (!isIOS() || isStandalone()) return null
  return (
    <Card className="ring-2 ring-rose-500/30">
      <div className="flex items-start gap-3">
        <Smartphone size={22} className="mt-0.5 shrink-0 text-rose-500" />
        <div className="text-sm leading-relaxed">
          <p className="font-semibold">{t('install.iosTitle')}</p>
          <ol className="mt-1.5 space-y-1 text-muted">
            <li className="flex items-center gap-1.5">
              {t('install.tap')} <Share size={16} className="inline text-ink" aria-label={t('install.share')} /> <b className="text-ink">{t('install.share')}</b>
            </li>
            <li className="flex items-center gap-1.5">
              {t('install.choose')} <SquarePlus size={16} className="inline text-ink" aria-hidden /> <b className="text-ink">{t('install.addToHome')}</b>
            </li>
            <li>{t('install.open')}</li>
          </ol>
          <p className="mt-2 text-xs text-muted">{t('install.why')}</p>
        </div>
      </div>
    </Card>
  )
}
