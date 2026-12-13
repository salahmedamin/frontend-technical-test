import { useState } from 'react'
import { LANGUAGES, useI18n, type Locale } from '../i18n'
import { readTheme, saveTheme, switchTheme, THEMES } from '../utils/theme'
import { AccountMenu } from './AccountMenu'
import { Highlight } from './Highlight'
import { Icon } from './Icon'
import { OptionDialog } from './OptionDialog'
import styles from './Preferences.module.css'

export function Preferences() {
  const { locale, t, setLocale } = useI18n()
  const [openDialog, setOpenDialog] = useState<'language' | 'theme'>()
  const close = () => setOpenDialog(undefined)

  return (
    <>
      <div className={styles.preferences}>
        <Highlight items="[data-highlight]" />
        {/* Looks like one button, but a button inside another isn't valid */}
        <div className={styles.theme} data-highlight>
          <button type="button" className={styles.trigger} onClick={switchTheme}>
            <span className={styles.light}>
              <Icon name="sun" size={20} />
              <span className="visually-hidden">{t.switchToDark}</span>
            </span>
            <span className={styles.dark}>
              <Icon name="moon" size={20} />
              <span className="visually-hidden">{t.switchToLight}</span>
            </span>
          </button>
          <button
            type="button"
            className={`${styles.trigger} ${styles.arrow}`}
            aria-haspopup="dialog"
            aria-label={t.chooseTheme}
            onClick={() => setOpenDialog('theme')}
          >
            <Icon name="chevronDown" size={14} />
          </button>
        </div>
        <button
          type="button"
          className={styles.trigger}
          data-highlight
          aria-haspopup="dialog"
          onClick={() => setOpenDialog('language')}
        >
          <Icon name="globe" size={20} />
          <span className="visually-hidden">{t.language} </span>
          {locale.toUpperCase()}
        </button>
        <AccountMenu />
      </div>

      {openDialog === 'language' && (
        <OptionDialog
          title={t.language}
          options={(Object.keys(LANGUAGES) as Locale[]).map(value => ({
            value,
            lang: value,
            ...LANGUAGES[value],
          }))}
          selected={locale}
          onSelect={setLocale}
          onClose={close}
        />
      )}
      {openDialog === 'theme' && (
        <OptionDialog
          title={t.theme}
          options={THEMES.map(value => ({ value, ...t.themes[value] }))}
          selected={readTheme(document.cookie)}
          onSelect={saveTheme}
          onClose={close}
        />
      )}
    </>
  )
}
