'use client'

import React from 'react'
import { Globe } from 'lucide-react'
import { useLanguage } from './LanguageContext'

export const LanguageToggle: React.FC = () => {
  const { language, setLanguage, t } = useLanguage()

  return (
    <div className="flex items-center gap-2">
      <Globe className="h-4 w-4 text-slate-400" />
      <select
        value={language}
        onChange={(e) => setLanguage(e.target.value as 'ko' | 'en')}
        className="rounded-sm border border-slate-700 bg-slate-900 px-2 py-1 text-sm text-slate-100 transition-colors duration-150 focus:border-osu-pink focus:outline-none focus:ring-1 focus:ring-osu-pink"
        title={t.language}
      >
        <option value="ko">{t.korean}</option>
        <option value="en">{t.english}</option>
      </select>
    </div>
  )
}
