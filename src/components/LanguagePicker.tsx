import { ChevronDown, Languages } from 'lucide-react'
import { isLanguage, languageCodes, languages, t } from '../i18n'
import { chooseLanguage, useLanguage } from '../i18n/browser'

export function LanguagePicker({ disabled }: { disabled: boolean }) {
  const { preference, saved } = useLanguage()
  return (
    <div className="language-setting">
      <label>
        <Languages size={19} aria-hidden="true" />
        <span>{t('language.label')}</span>
        <span className="select-wrap">
          <select
            aria-label={t('language.label')}
            value={preference}
            disabled={disabled}
            onChange={({ currentTarget: { value } }) => {
              if (value === 'system' || isLanguage(value)) chooseLanguage(value)
            }}
          >
            <option value="system">{t('language.system')}</option>
            {languageCodes.map((code) => (
              <option key={code} value={code} lang={code}>
                {languages[code].name}
              </option>
            ))}
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </span>
      </label>
      {!saved && (
        <p className="hint" role="status">
          {t('language.temporary')}
        </p>
      )}
    </div>
  )
}
