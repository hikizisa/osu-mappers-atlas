import React, { useState } from 'react'
import { Calendar, ExternalLink, ChevronDown, ChevronUp } from 'lucide-react'
import { Beatmapset, Difficulty } from './types'
import { getModeName, getApprovedStatus, formatDate, formatNumber } from './utils'
import { getDifficultyStyle, formatStarRating } from './difficulty-colors'
import { useLanguage } from './LanguageContext'
import { ModeIcon } from './ModeIcon'

interface BeatmapsetCardProps {
  beatmapset: Beatmapset
  selectedModes: Set<string>
  displayStyle?: 'card' | 'thumbnail' | 'minimal'
  showMapperName?: boolean
  className?: string
}

export const BeatmapsetCard: React.FC<BeatmapsetCardProps> = ({
  beatmapset,
  selectedModes,
  displayStyle = 'card',
  showMapperName = true,
  className = ''
}) => {
  const { t } = useLanguage()
  const [showAllDifficulties, setShowAllDifficulties] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)
  // Filter and sort difficulties based on selected modes and star rating (descending)
  const filteredDifficulties = beatmapset.difficulties
    .filter(diff => selectedModes.has(diff.mode))
    .sort((a, b) => parseFloat(b.difficultyrating) - parseFloat(a.difficultyrating))

  if (filteredDifficulties.length === 0) return null


  const status = getApprovedStatus(beatmapset.approved)
  const statusLabel =
    status.text === 'Approved' ? t.approved :
    status.text === 'Qualified' ? t.qualified :
    status.text === 'Loved' ? t.loved :
    t.ranked
  
  // Always aggregate stats from difficulties to ensure accuracy
  // Favorite count: use beatmapset-level if available, otherwise use first difficulty's value (shared across set)
  const favoriteCount = beatmapset.favourite_count ? 
    parseInt(beatmapset.favourite_count) : 
    (filteredDifficulties.length > 0 ? parseInt(filteredDifficulties[0].favourite_count || '0') : 0)
  
  // Playcount: use beatmapset-level if available (already aggregated), otherwise sum from difficulties
  const totalPlaycount = beatmapset.playcount ? 
    parseInt(beatmapset.playcount) : 
    filteredDifficulties.reduce((sum, diff) => sum + parseInt(diff.playcount || '0'), 0)

  // Minimal display style - simplified one-line listing
  if (displayStyle === 'minimal') {
    const uniqueModes = Array.from(new Set(filteredDifficulties.map(d => d.mode)))
    
    const handleCardClick = (e: React.MouseEvent) => {
      // Only prevent default if clicking on the card itself, not the external link
      if ((e.target as HTMLElement).closest('.external-link')) return
      e.preventDefault()
      setIsExpanded(!isExpanded)
    }
    
    return (
      <div className={`bg-slate-900 rounded-sm border border-slate-800 hover:border-slate-700 transition-colors duration-150 ${className}`}>
        <div 
          className="p-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors duration-150"
          onClick={handleCardClick}
        >
          <div className="flex items-center justify-between gap-4">
            {/* Left section: Main info in one line */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-xs px-2 py-0.5 rounded font-medium ${status.color} flex-shrink-0`}>
                  {status.code} {statusLabel}
                </span>
                <h4 className="font-medium text-slate-900 dark:text-white truncate">
                  {beatmapset.title}
                </h4>
                <span className="text-sm text-slate-500 dark:text-slate-400 flex-shrink-0">{t.byArtist} {beatmapset.artist}</span>
                {showMapperName && (
                  <span className="text-xs text-slate-500 dark:text-slate-400 flex-shrink-0">• {beatmapset.creator}</span>
                )}
              </div>
            </div>
            
            {/* Right section: Stats and modes */}
            <div className="flex items-center gap-4 flex-shrink-0">
              <div className="flex items-center gap-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                <span className="text-rose-500 font-medium">❤️ {formatNumber(favoriteCount)}</span>
                <span className="text-sky-600 dark:text-sky-400 font-medium">▶️ {formatNumber(totalPlaycount)}</span>
              </div>
              
              <div className="flex items-center gap-1">
                {uniqueModes.map(mode => (
                  <span key={mode} className="inline-flex h-7 w-7 items-center justify-center rounded bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200" title={getModeName(mode)}>
                    <ModeIcon mode={mode} className="h-4 w-4" />
                  </span>
                ))}
              </div>
              
              <a
                href={`https://osu.ppy.sh/beatmapsets/${beatmapset.beatmapset_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="external-link text-slate-400 hover:text-osu-pink transition-colors duration-150"
                title={t.openOnOsu}
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          </div>
          
          {/* Expanded beatmaps section */}
          {isExpanded && (
            <div className="mt-3 border-t border-slate-700 pt-3">
              <div className="space-y-2">
                {filteredDifficulties.map((difficulty) => (
                  <div 
                    key={difficulty.beatmap_id} 
                    className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400"
                  >
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <ModeIcon mode={difficulty.mode} className="h-3.5 w-3.5" />
                    </span>
                    <span className="flex-1 truncate">{difficulty.version}</span>
                    <span className="flex items-center gap-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                      <span>▶️</span>
                      <span>{formatNumber(parseInt(difficulty.playcount || '0'))}</span>
                    </span>
                    <span 
                      className="px-2 py-0.5 rounded font-mono text-xs font-bold"
                      style={getDifficultyStyle(parseFloat(difficulty.difficultyrating))}
                    >
                      ★{formatStarRating(difficulty.difficultyrating)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  // Thumbnail display style
  if (displayStyle === 'thumbnail') {
    const uniqueModes = Array.from(new Set(filteredDifficulties.map(d => d.mode)))
    
    const handleCardClick = (e: React.MouseEvent) => {
      // Only prevent default if clicking on the card itself, not the external link or image
      if ((e.target as HTMLElement).closest('.external-link') || (e.target as HTMLElement).closest('.thumbnail-image')) return
      e.preventDefault()
      setIsExpanded(!isExpanded)
    }
    
    return (
      <div className={`bg-slate-900 rounded-sm border border-slate-800 hover:border-slate-700 transition-colors duration-150 ${isExpanded ? 'col-span-full' : ''} ${className}`}>
        <div className="p-3">
          <div 
            className="flex gap-3 cursor-pointer hover:bg-slate-800/50 transition-colors duration-150 p-2 -m-2"
            onClick={handleCardClick}
          >
            <div className="relative flex-shrink-0">
              <a
                href={`https://osu.ppy.sh/beatmapsets/${beatmapset.beatmapset_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="thumbnail-image block"
              >
                <img
                  src={`https://assets.ppy.sh/beatmaps/${beatmapset.beatmapset_id}/covers/list.jpg`}
                  alt={`${beatmapset.title} cover`}
                  className="w-16 h-16 object-cover rounded border border-slate-200 dark:border-slate-800 bg-slate-800"
                  loading="lazy"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none'
                  }}
                />
              </a>
              <div className="absolute -top-1 -left-1">
                <span className={`text-xs px-1 py-0.5 rounded font-medium ${status.color}`}>
                  {status.code}
                </span>
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="font-medium text-slate-900 dark:text-white truncate mb-1">
                {beatmapset.title}
              </h4>
              <p className="text-sm text-slate-600 dark:text-slate-400 truncate mb-2">
                {t.byArtist} {beatmapset.artist}
              </p>
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-center gap-3">
                  {showMapperName && <span>{beatmapset.creator}</span>}
                </div>
                <div className="flex items-center gap-3 font-mono">
                  <span className="text-rose-500">❤️ {formatNumber(favoriteCount)}</span>
                  <span className="text-sky-600 dark:text-sky-400">▶️ {formatNumber(totalPlaycount)}</span>
                  <div className="flex items-center gap-1">
                    {uniqueModes.map(mode => (
                      <span key={mode} className="inline-flex h-6 w-6 items-center justify-center rounded bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200" title={getModeName(mode)}>
                        <ModeIcon mode={mode} className="h-3.5 w-3.5" />
                      </span>
                    ))}
                  </div>
                  <a
                    href={`https://osu.ppy.sh/beatmapsets/${beatmapset.beatmapset_id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="external-link text-slate-400 hover:text-osu-pink transition-colors duration-150"
                    title={t.openOnOsu}
                  >
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            </div>
          </div>
          
          {/* Expanded beatmaps section */}
          {isExpanded && (
            <div className="mt-3 border-t border-slate-700 pt-3">
              <div className="space-y-2">
                {filteredDifficulties.map((difficulty) => (
                  <div 
                    key={difficulty.beatmap_id} 
                    className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400"
                  >
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <ModeIcon mode={difficulty.mode} className="h-3.5 w-3.5" />
                    </span>
                    <span className="flex-1 truncate">{difficulty.version}</span>
                    <span className="flex items-center gap-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                      <span>▶️</span>
                      <span>{formatNumber(parseInt(difficulty.playcount || '0'))}</span>
                    </span>
                    <span 
                      className="px-2 py-0.5 rounded font-mono text-xs font-bold"
                      style={getDifficultyStyle(parseFloat(difficulty.difficultyrating))}
                    >
                      ★{formatStarRating(difficulty.difficultyrating)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  // Card display style (default)
  return (
      <div className={`bg-slate-900 rounded-sm border border-slate-800 hover:border-slate-700 transition-colors duration-150 overflow-hidden ${className}`}>
      {/* Cover Image */}
      <div className="relative h-32 bg-slate-800">
        <a
          href={`https://osu.ppy.sh/beatmapsets/${beatmapset.beatmapset_id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="block w-full h-full"
        >
          <img
            src={`https://assets.ppy.sh/beatmaps/${beatmapset.beatmapset_id}/covers/cover.jpg`}
            alt={`${beatmapset.title} cover`}
            className="w-full h-full object-cover hover:opacity-90 transition-opacity duration-150"
            onError={(e) => {
              e.currentTarget.style.display = 'none'
            }}
          />
        </a>
        
        {/* Status and Mode indicators */}
        <div className="absolute top-2 left-2 flex gap-1">
          <span className={`bg-slate-950/80 backdrop-blur-sm text-white px-2 py-1 rounded text-xs flex items-center gap-1 font-medium ${status.color}`}>
            {status.code} {statusLabel}
          </span>
        </div>
        
        <div className="absolute top-2 right-2 flex gap-1">
          {Array.from(new Set(filteredDifficulties.map(d => d.mode))).map(mode => (
            <span
              key={mode}
              className="bg-slate-950/80 backdrop-blur-sm text-white px-2 py-1 rounded text-xs flex items-center gap-1"
              title={getModeName(mode)}
            >
              <ModeIcon mode={mode} className="h-3.5 w-3.5" />
            </span>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        <div className="mb-2">
          <h3 className="font-bold text-lg text-slate-900 dark:text-white truncate">
            {beatmapset.title}
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 truncate">
            {t.byArtist} {beatmapset.artist}
          </p>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 mb-3">
          <span className="flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            {formatDate(beatmapset.approved_date)}
          </span>
          {showMapperName && (
            <span className="truncate">{t.mappedBy} <strong className="text-slate-800 dark:text-slate-200 font-semibold">{beatmapset.creator}</strong></span>
          )}
        </div>

        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 mb-2 border-t border-slate-100 dark:border-slate-800/80 pt-2.5">
          <span>
            {filteredDifficulties.length} {filteredDifficulties.length === 1 ? t.difficulty : t.difficulties}
          </span>
          <div className="flex items-center gap-3 font-mono">
            <span className="flex items-center gap-1 text-rose-500 font-medium">
              <span>❤️</span>
              <span>{formatNumber(favoriteCount)}</span>
            </span>
            <span className="flex items-center gap-1 text-sky-600 dark:text-sky-400 font-medium">
              <span>▶️</span>
              <span>{formatNumber(totalPlaycount)}</span>
            </span>
          </div>
        </div>

        {/* Difficulties list */}
        <div className="mt-3 space-y-1">
          {(showAllDifficulties ? filteredDifficulties : filteredDifficulties.slice(0, 3)).map((difficulty) => (
            <div key={difficulty.beatmap_id} className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <ModeIcon mode={difficulty.mode} className="h-3 w-3" />
              </span>
              <span className="truncate flex-1 text-slate-700 dark:text-slate-300">{difficulty.version}</span>
              <span className="flex items-center gap-1 font-mono text-slate-400">
                <span>▶️</span>
                <span>{formatNumber(parseInt(difficulty.playcount || '0'))}</span>
              </span>
              <span 
                className="px-1.5 py-0.5 rounded font-mono text-xs font-semibold"
                style={getDifficultyStyle(parseFloat(difficulty.difficultyrating))}
              >
                ★{formatStarRating(difficulty.difficultyrating)}
              </span>
            </div>
          ))}
          {filteredDifficulties.length > 3 && (
            <button
              onClick={() => setShowAllDifficulties(!showAllDifficulties)}
              className="flex items-center gap-1 text-xs font-semibold text-osu-pink hover:text-osu-pink/80 transition-colors cursor-pointer pt-1"
            >
              {showAllDifficulties ? (
                <>
                  <ChevronUp className="h-3 w-3" />
                  {t.showLess}
                </>
              ) : (
                <>
                  <ChevronDown className="h-3 w-3" />
                  +{filteredDifficulties.length - 3} {t.more}...
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
