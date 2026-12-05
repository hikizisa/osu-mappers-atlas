import React from 'react'
import { User, ChevronDown, ChevronUp, SortAsc } from 'lucide-react'
import { Mapper, MapperSortOption, SortOption, SortDirection } from './types'
import { BeatmapsetCard } from './BeatmapsetCard'
import { formatDate, formatNumber } from './utils'
import { calculateFirstRankedDateFiltered, calculateMostRecentRankedDateFiltered, hasRecentRankedMap, sortMapperBeatmapsetsV2 } from './sorting'
import { useLanguage } from './LanguageContext'

interface MapperCardProps {
  mapper: Mapper
  selectedModes: Set<string>
  selectedStatuses?: Set<string>
  displayStyle?: 'card' | 'thumbnail' | 'minimal'
  isExpanded: boolean
  onToggle: (mapperId: string) => void
  beatmapSortBy: SortOption
  beatmapSortDirection: SortDirection
  mapperSortBy: MapperSortOption
  sortMetricMapper?: Mapper
}

export const MapperCard: React.FC<MapperCardProps> = ({
  mapper,
  selectedModes,
  selectedStatuses = new Set(['1', '4']),
  displayStyle = 'card',
  isExpanded,
  onToggle,
  beatmapSortBy,
  beatmapSortDirection,
  mapperSortBy,
  sortMetricMapper
}) => {
  const { t } = useLanguage()
  // No longer need local state - using global sorting from main page
  const isNewMapper = hasRecentRankedMap(mapper, selectedModes, selectedStatuses)
  // Filter beatmapsets based on selected modes and statuses
  const filteredBeatmapsets = (mapper.beatmapsets || []).filter(set => {
    // Check if beatmapset status is selected
    const hasMatchingStatus = selectedStatuses.has(set.approved || '1')
    
    // Check if beatmapset has difficulties that match selected modes
    // We need to check the difficulties array, not just the modes array
    const hasMatchingMode = set.difficulties && set.difficulties.some(diff => 
      selectedModes.has(diff.mode)
    )
    
    // Fallback: if no difficulties array, check modes array
    const hasModeInArray = !hasMatchingMode && set.modes && set.modes.some(mode => 
      selectedModes.has(mode)
    )
    
    return hasMatchingStatus && (hasMatchingMode || hasModeInArray)
  })

  // Filter beatmaps based on selected modes
  const filteredBeatmaps = (mapper.beatmaps || []).filter(beatmap => 
    selectedModes.has(beatmap.mode || '0')
  )

  // Sort beatmaps based on selected criteria
  const sortedBeatmaps = [...filteredBeatmaps].sort((a, b) => {
    const multiplier = beatmapSortDirection === 'desc' ? -1 : 1
    let result = 0
    
    switch (beatmapSortBy) {
      case 'date':
        result = new Date(a.approved_date).getTime() - new Date(b.approved_date).getTime()
        break
      case 'artist':
        result = a.artist.localeCompare(b.artist)
        // For text sorting, reverse the multiplier logic (asc by default makes more sense)
        return result * (beatmapSortDirection === 'asc' ? 1 : -1)
      case 'title':
        result = a.title.localeCompare(b.title)
        // For text sorting, reverse the multiplier logic (asc by default makes more sense)
        return result * (beatmapSortDirection === 'asc' ? 1 : -1)
      default:
        result = new Date(a.approved_date).getTime() - new Date(b.approved_date).getTime()
        break
    }
    return result * multiplier
  })

  // Handle different sorting approaches
  let finalBeatmapsets: typeof filteredBeatmapsets
  let sortingLabel: string

  if (beatmapSortBy === 'artist' || beatmapSortBy === 'title') {
    // For artist/title sorting, reconstruct beatmapsets from sorted individual beatmaps
    const beatmapsetMap = new Map<string, typeof filteredBeatmapsets[0]>()
    
    // Create a map of beatmapset_id to beatmapset for quick lookup
    filteredBeatmapsets.forEach(set => {
      beatmapsetMap.set(set.beatmapset_id, set)
    })
    
    // Reconstruct beatmapsets in the order of sorted beatmaps
    const seenBeatmapsets = new Set<string>()
    finalBeatmapsets = []
    
    sortedBeatmaps.forEach(beatmap => {
      if (!seenBeatmapsets.has(beatmap.beatmapset_id)) {
        const beatmapset = beatmapsetMap.get(beatmap.beatmapset_id)
        if (beatmapset) {
          finalBeatmapsets.push(beatmapset)
          seenBeatmapsets.add(beatmap.beatmapset_id)
        }
      }
    })
    
    sortingLabel = beatmapSortBy === 'artist' ? t.sortByArtist : t.sortByTitle
  } else {
    // For other sorting criteria, use beatmapset-level sorting
    const effectiveSortBy = beatmapSortBy as 'date' | 'favorite' | 'playcount'
    finalBeatmapsets = sortMapperBeatmapsetsV2(filteredBeatmapsets, effectiveSortBy, beatmapSortDirection)
    sortingLabel = effectiveSortBy === 'date' ? t.sortByDate : effectiveSortBy === 'favorite' ? t.sortByFavorites : t.sortByPlaycount
  }

  const displayName = mapper.username
  const aliases = mapper.aliases && mapper.aliases.length > 0 ? mapper.aliases : []
  const metricSource = sortMetricMapper || mapper
  const dateMetric = (() => {
    if (mapperSortBy === 'recent') {
      const date = calculateMostRecentRankedDateFiltered(metricSource, selectedModes, selectedStatuses)
      return date === '1970-01-01' ? t.unknown : formatDate(date, t.unknown)
    }
    if (mapperSortBy === 'first') {
      const date = calculateFirstRankedDateFiltered(metricSource, selectedModes, selectedStatuses)
      return date === '9999-12-31' ? t.unknown : formatDate(date, t.unknown)
    }
    return null
  })()
  const primaryMetric = (() => {
    if (mapperSortBy === 'beatmaps') {
      return { value: formatNumber(filteredBeatmaps.length), label: t.beatmaps }
    }
    if (mapperSortBy === 'recent') {
      return { value: dateMetric || t.unknown, label: t.sortByRecent }
    }
    if (mapperSortBy === 'first') {
      return { value: dateMetric || t.unknown, label: t.sortByFirst }
    }
    return { value: formatNumber(filteredBeatmapsets.length), label: t.beatmapsets }
  })()
  const secondaryMetric = mapperSortBy === 'beatmaps'
    ? { value: formatNumber(filteredBeatmapsets.length), label: t.beatmapsets }
    : { value: formatNumber(filteredBeatmaps.length), label: t.beatmaps }

  return (
    <article className="atlas-mapper-entry">
      <button
        type="button"
        className="atlas-mapper-row"
        onClick={() => onToggle(mapper.user_id)}
        aria-expanded={isExpanded}
        aria-controls={`mapper-${mapper.user_id}-details`}
      >
        <img
          src={`https://a.ppy.sh/${mapper.user_id}`}
          alt={`${mapper.username} avatar`}
          className="atlas-mapper-avatar"
          onError={(event) => {
            const target = event.target as HTMLImageElement;
            target.style.display = 'none';
            target.nextElementSibling?.classList.remove('hidden');
          }}
        />
        <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-slate-800 text-slate-400">
          <User className="h-5 w-5" />
        </span>
        <span className="atlas-mapper-identity">
          <span role="heading" aria-level={3} className="atlas-mapper-name">
            {displayName}
          </span>
          {isNewMapper && (
            <span className="atlas-new-label" title={t.recentlyRankedMap}>
              New
            </span>
          )}
        </span>
        <span className="atlas-mapper-metrics">
          <span className="atlas-mapper-metric">
            <span className="atlas-mapper-metric-value">{primaryMetric.value}</span>
            <span className="atlas-mapper-metric-label">{primaryMetric.label}</span>
          </span>
          <span className="atlas-mapper-metric">
            <span className="atlas-mapper-metric-value atlas-mapper-metric-value--secondary">{secondaryMetric.value}</span>
            <span className="atlas-mapper-metric-label">{secondaryMetric.label}</span>
          </span>
          {isExpanded ? (
            <ChevronUp className="h-5 w-5 shrink-0 text-slate-500" />
          ) : (
            <ChevronDown className="h-5 w-5 shrink-0 text-slate-500" />
          )}
        </span>
      </button>

      <div
        id={`mapper-${mapper.user_id}-details`}
        className="atlas-mapper-details"
        hidden={!isExpanded}
      >
        {isExpanded && (
          <>
          {aliases.length > 0 && (
            <p className="mb-4 text-sm text-slate-400">
              {t.alsoKnownAs}: {aliases.join(', ')}
            </p>
          )}
          {/* Beatmapset sorting info */}
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.beatmapsets} ({finalBeatmapsets.length})
            </h4>
            <div className="flex items-center gap-2 font-mono text-xs text-slate-500 dark:text-slate-400">
              <SortAsc className="h-4 w-4" />
              <span>{t.sortedBy}: {sortingLabel}</span>
            </div>
          </div>
          
          <div className={displayStyle === 'minimal' ? 'space-y-3' : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'}>
            {finalBeatmapsets.map((beatmapset, index) => (
              <div
                key={beatmapset.beatmapset_id}
                className="animate-fade-in"
                style={{
                  animationDelay: `${index * 25}ms`,
                  animationFillMode: 'both'
                }}
              >
                <BeatmapsetCard
                  beatmapset={beatmapset}
                  selectedModes={selectedModes}
                  displayStyle={displayStyle}
                  showMapperName={false}
                  className={displayStyle === 'minimal' ? '' : 'h-full'}
                />
              </div>
            ))}
          </div>
          </>
        )}
      </div>
    </article>
  )
}
