import { useState } from 'react'
import { Download, RefreshCw, Share, Smartphone, Wifi, WifiOff, X, CheckCircle2 } from 'lucide-react'
import { usePwa } from '../context/PwaContext'
import { usePreferences } from '../context/PreferencesContext'

export function PwaHeaderControls({ dark = true }: { dark?: boolean }) {
  const { isOnline, isInstalled, canInstall, isIosInstallable, promptInstall } = usePwa()
  const { t } = usePreferences()
  const [iosModalOpen, setIosModalOpen] = useState(false)

  const handleInstallClick = async () => {
    const res = await promptInstall()
    if (res === 'ios') {
      setIosModalOpen(true)
    }
  }

  return (
    <>
      <div className="flex items-center gap-1.5">
        <span
          title={
            isOnline
              ? 'Connected — Live Supabase & Gemini AI available'
              : 'Offline — Local cache & offline heuristic fallback active'
          }
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-[3px] text-[11px] font-bold border ${
            isOnline
              ? dark
                ? 'bg-[#064e3b]/60 text-[#6ee7b7] border-[#059669]/50'
                : 'bg-[#dcfce7] text-[#15803d] border-[#bbf7d0]'
              : dark
                ? 'bg-[#78350f]/80 text-[#fde68a] border-[#d97706]'
                : 'bg-[#fef3c7] text-[#b45309] border-[#fde68a]'
          }`}
        >
          {isOnline ? <Wifi size={12} /> : <WifiOff size={12} />}
          <span className="hidden xl:inline">
            {isOnline ? t('Online', 'ऑनलाइन') : t('Offline Mode', 'ऑफ़लाइन मोड')}
          </span>
        </span>

        {isInstalled ? (
          <span
            className={`hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-[3px] text-[11px] font-bold border ${
              dark
                ? 'bg-white/10 text-[#ffd580] border-white/20'
                : 'bg-[#eff6ff] text-[#003366] border-[#bfdbfe]'
            }`}
            title="Running as installed Progressive Web App"
          >
            <CheckCircle2 size={12} />
            <span className="hidden md:inline">PWA</span>
          </span>
        ) : canInstall || isIosInstallable ? (
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[3px] text-[11px] font-bold bg-[#138808] hover:bg-[#0f6b06] text-white border border-[#22c55e]/50 transition cursor-pointer shadow-xs"
            title="Install AICTE CaseSync as an app on your device"
          >
            <Download size={12} />
            <span className="hidden sm:inline">{t('Install App', 'ऐप इंस्टॉल करें')}</span>
          </button>
        ) : null}
      </div>

      {iosModalOpen ? (
        <IosInstallModal onClose={() => setIosModalOpen(false)} />
      ) : null}
    </>
  )
}

export function PwaInstallBanner() {
  const { isInstalled, canInstall, isIosInstallable, bannerDismissed, promptInstall, dismissBanner } = usePwa()
  const { t } = usePreferences()
  const [iosModalOpen, setIosModalOpen] = useState(false)

  if (isInstalled || bannerDismissed || (!canInstall && !isIosInstallable)) {
    return iosModalOpen ? <IosInstallModal onClose={() => setIosModalOpen(false)} /> : null
  }

  const handleInstall = async () => {
    const res = await promptInstall()
    if (res === 'ios') setIosModalOpen(true)
  }

  return (
    <>
      <div className="bg-gradient-to-r from-[#002244] via-[#003366] to-[#002244] text-white border-b border-[#ff9933]/60 px-4 py-2 text-[12px]">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="p-1.5 rounded bg-[#ff9933] text-[#002244] shrink-0">
              <Smartphone size={14} />
            </span>
            <div>
              <strong className="text-[#ffd580]">
                {t('Install AICTE CaseSync App (PWA)', 'AICTE CaseSync ऐप (PWA) इंस्टॉल करें')}
              </strong>
              <span className="text-white/80 ml-2 hidden sm:inline">
                {t(
                  'Get instant offline access, saved grievance drafts & home-screen shortcuts.',
                  'ऑफ़लाइन एक्सेस, सुरक्षित ड्राफ्ट और होम-स्क्रीन शॉर्टकट के लिए इंस्टॉल करें।',
                )}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => void handleInstall()}
              className="bg-[#ff9933] hover:bg-[#e68a00] text-[#002244] font-bold px-3 py-1 rounded-[3px] text-[11px] uppercase tracking-wide flex items-center gap-1 cursor-pointer"
            >
              <Download size={12} />
              <span>{t('Install Now', 'अभी इंस्टॉल करें')}</span>
            </button>
            <button
              type="button"
              onClick={dismissBanner}
              aria-label="Dismiss install banner"
              className="p-1 text-white/70 hover:text-white cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      </div>

      {iosModalOpen ? <IosInstallModal onClose={() => setIosModalOpen(false)} /> : null}
    </>
  )
}

export function PwaUpdateToast() {
  const { updateReady, applyUpdate, isOnline } = usePwa()
  const { t } = usePreferences()

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
      {!isOnline ? (
        <div className="rounded-[3px] border border-[#f59e0b] bg-[#fffbeb] px-3.5 py-2.5 text-[12px] text-[#92400e] shadow-lg flex items-center gap-2">
          <WifiOff size={15} className="text-[#d97706] shrink-0" />
          <span>
            <strong>{t('Offline Mode Active:', 'ऑफ़लाइन मोड सक्रिय:')}</strong>{' '}
            {t('Cached data & local drafts remain available.', 'कैश्ड डेटा और स्थानीय ड्राफ्ट उपलब्ध हैं।')}
          </span>
        </div>
      ) : null}

      {updateReady ? (
        <div className="rounded-[3px] border-2 border-[#ff9933] bg-[#003366] px-4 py-3 text-white shadow-2xl flex items-center justify-between gap-3">
          <div className="text-[12px]">
            <p className="font-bold text-[#ffd580]">
              {t('App Update Ready', 'नया अपडेट उपलब्ध है')}
            </p>
            <p className="text-white/80 text-[11px]">
              {t('Reload to activate the latest version of AICTE CaseSync.', 'नवीनतम संस्करण के लिए रीलोड करें।')}
            </p>
          </div>
          <button
            type="button"
            onClick={applyUpdate}
            className="bg-[#ff9933] hover:bg-[#e68a00] text-[#002244] font-bold px-3 py-1.5 rounded-[3px] text-[11px] flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <RefreshCw size={12} />
            <span>{t('Update', 'अपडेट करें')}</span>
          </button>
        </div>
      ) : null}
    </div>
  )
}

function IosInstallModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-[4px] border border-[#cbd5e1] bg-white shadow-2xl overflow-hidden">
        <div className="bg-[#003366] text-white px-4 py-3 border-b-2 border-[#ff9933] flex items-center justify-between">
          <h3 className="font-bold text-[14px] text-[#ffd580]">Install on iPhone / iPad</h3>
          <button type="button" onClick={onClose} className="text-white/80 hover:text-white cursor-pointer">
            <X size={18} />
          </button>
        </div>
        <div className="p-5 space-y-3 text-[13px] text-[#334155]">
          <p>To install <strong>AICTE CaseSync</strong> as a home screen Progressive Web App in Safari:</p>
          <ol className="list-decimal pl-5 space-y-2">
            <li className="flex items-center gap-1.5">
              <span>Tap the <strong>Share</strong> icon</span>
              <Share size={15} className="text-[#0b5cab] inline" />
              <span>in Safari&apos;s toolbar.</span>
            </li>
            <li>Scroll down and tap <strong>&quot;Add to Home Screen&quot;</strong>.</li>
            <li>Tap <strong>Add</strong> in the top-right corner to launch it offline anytime.</li>
          </ol>
          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="bg-[#003366] text-white font-bold px-4 py-1.5 rounded-[3px] text-[12px] cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
