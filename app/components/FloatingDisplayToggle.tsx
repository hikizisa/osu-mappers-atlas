'use client'

import React from 'react'
import { Grid, List, Image } from 'lucide-react'
import { useLanguage } from './LanguageContext'

interface FloatingDisplayToggleProps {
  displayStyle: 'card' | 'thumbnail' | 'minimal'
  onDisplayStyleChange: (style: 'card' | 'thumbnail' | 'minimal') => void
  className?: string
}

export const FloatingDisplayToggle: React.FC<FloatingDisplayToggleProps> = ({
  displayStyle,
  onDisplayStyleChange,
  className = ''
}) => {
  const { t } = useLanguage()

  const displayOptions = [
    {
      value: 'card' as const,
      icon: Grid,
      label: t.cardView,
      tooltip: 'Card View'
    },
    {
      value: 'thumbnail' as const,
      icon: Image,
      label: t.thumbnailView,
      tooltip: 'Thumbnail View'
    },
    {
      value: 'minimal' as const,
      icon: List,
      label: t.minimalView,
      tooltip: 'List View'
    }
  ]

  return (
    <div className={`fixed bottom-20 right-[4.5rem] z-50 ${className}`}>
      <div className="flex gap-0 border border-slate-700 bg-slate-950 p-1">
        {displayOptions.map(({ value, icon: Icon, tooltip }) => (
          <button
            key={value}
            onClick={() => onDisplayStyleChange(value)}
            aria-pressed={displayStyle === value}
            className={`p-2.5 transition-colors duration-150 ${
              displayStyle === value
                ? 'bg-osu-pink text-slate-950'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
            title={tooltip}
            aria-label={tooltip}
          >
            <Icon className="h-4 w-4" />
          </button>
        ))}
      </div>
    </div>
  )
}
