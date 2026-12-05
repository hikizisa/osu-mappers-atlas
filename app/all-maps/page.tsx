'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { Search, Calendar, Trophy, ArrowLeft, ChevronUp, ChevronDown, Compass } from 'lucide-react'
import { Mapper, BeatmapsetGroup, SortOption, SortDirection } from '../components/types'
import { BeatmapsetCard } from '../components/BeatmapsetCard'
import { formatNumber, formatDate } from '../components/utils'
import { sortBeatmapsets } from '../components/sorting'
import { fetchData } from '../components/api-utils'
import { ALL_YEARS, getAllBeatmapsetsFromMappers, filterBeatmapsets, getAvailableYearsFromMappers } from '../components/page-utils'
import { useLanguage } from '../components/LanguageContext'
import { LanguageToggle } from '../components/LanguageToggle'
import { FloatingDisplayToggle } from '../components/FloatingDisplayToggle'
import { formatTemplate, getModeName } from '../components/i18n'
import { AnimatedList } from '../components/AnimatedList'
import { useCountry } from '../components/CountryContext'
import { CountrySelector } from '../components/CountrySelector'
import { ModeIcon } from '../components/ModeIcon'
import Link from 'next/link'

export default function AllMapsPage() {
  const { language, t } = useLanguage()
  const { selectedCountry, selectedCountryCode } = useCountry()
  const [mappers, setMappers] = useState<Mapper[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedModes, setSelectedModes] = useState<Set<string>>(new Set(['0', '1', '2', '3']))
  const [selectedStatuses, setSelectedStatuses] = useState<Set<string>>(new Set(['1', '4'])) // ranked and loved
  const [selectedYear, setSelectedYear] = useState(ALL_YEARS)
  const [displayStyle, setDisplayStyle] = useState<'card' | 'thumbnail' | 'minimal'>('card')
  const [sortBy, setSortBy] = useState<SortOption>('date')
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  // Virtual scrolling state
  const [allFilteredBeatmapsets, setAllFilteredBeatmapsets] = useState<BeatmapsetGroup[]>([])
  const [displayedBeatmapsets, setDisplayedBeatmapsets] = useState<BeatmapsetGroup[]>([])
  const [currentPage, setCurrentPage] = useState(0)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  
  const ITEMS_PER_PAGE = 50 // Load 50 items at a time

  useEffect(() => {
    let isCurrent = true

    const fetchMappers = async () => {
      try {
        setLoading(true)
        setError(null)
        const response = await fetchData(`data/mappers-${selectedCountryCode.toLowerCase()}.json`)
        if (!response.ok) {
          throw new Error(t.noMapperDataGenerated)
        }
        const data = await response.json()
        if (!isCurrent) return
        setMappers(data.mappers || data)
      } catch (err) {
        if (!isCurrent) return
        setMappers([])
        setError(err instanceof Error ? err.message : t.noMapperDataGenerated)
      } finally {
        if (isCurrent) setLoading(false)
      }
    }

    fetchMappers()
    setSelectedYear(ALL_YEARS)

    return () => {
      isCurrent = false
    }
  }, [selectedCountryCode, selectedCountry.name, t.noMapperDataGenerated])

  const availableYears = useMemo(() => getAvailableYearsFromMappers(mappers), [mappers])

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  }

  const toggleMode = (mode: string) => {
    const newSelectedModes = new Set(selectedModes)
    if (newSelectedModes.has(mode)) {
      newSelectedModes.delete(mode)
    } else {
      newSelectedModes.add(mode)
    }
    setSelectedModes(newSelectedModes)
  }

  // Process and filter all beatmapsets (but don't render all at once)
  const processAllBeatmapsets = React.useCallback(() => {
    if (mappers.length === 0) return []
    
    let beatmapsets = getAllBeatmapsetsFromMappers(mappers)
    
    // Filter beatmapsets using shared utility
    beatmapsets = filterBeatmapsets(beatmapsets, searchTerm, selectedModes, selectedStatuses, selectedYear)
    
    // Sort beatmapsets using shared sorting utility
    beatmapsets = sortBeatmapsets(beatmapsets, sortBy, sortDirection)
    
    return beatmapsets
  }, [mappers, searchTerm, selectedModes, selectedStatuses, selectedYear, sortBy, sortDirection])

  // Update filtered beatmapsets when filters change
  useEffect(() => {
    const filtered = processAllBeatmapsets()
    setAllFilteredBeatmapsets(filtered)
    setCurrentPage(0)
    setDisplayedBeatmapsets(filtered.slice(0, ITEMS_PER_PAGE))
    setHasMore(filtered.length > ITEMS_PER_PAGE)
  }, [processAllBeatmapsets])

  // Load more items
  const loadMore = React.useCallback(() => {
    if (isLoadingMore || !hasMore) return
    
    setIsLoadingMore(true)
    
    // Simulate async loading for smooth UX
    setTimeout(() => {
      const nextPage = currentPage + 1
      const startIndex = nextPage * ITEMS_PER_PAGE
      const endIndex = startIndex + ITEMS_PER_PAGE
      const newItems = allFilteredBeatmapsets.slice(startIndex, endIndex)
      
      setDisplayedBeatmapsets(prev => [...prev, ...newItems])
      setCurrentPage(nextPage)
      setHasMore(endIndex < allFilteredBeatmapsets.length)
      setIsLoadingMore(false)
    }, 100)
  }, [currentPage, allFilteredBeatmapsets, isLoadingMore, hasMore])

  // Infinite scroll detection
  useEffect(() => {
    const handleScroll = () => {
      if (window.innerHeight + document.documentElement.scrollTop >= document.documentElement.offsetHeight - 1000) {
        loadMore()
      }
    }

    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [loadMore])

  if (loading) {
    return (
      <div className="atlas-shell flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-osu-pink mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-400">
            {t.loadingBeatmapData}
          </p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="atlas-shell flex min-h-screen items-center justify-center">
        <div className="mx-auto w-full max-w-3xl px-4 text-center">
          <p className="text-red-600 dark:text-red-400 mb-4">Error: {error}</p>
          <p className="mb-4 text-sm text-gray-600 dark:text-gray-300">
            {t.generateCountryHint}
          </p>
          <div className="mb-4 flex justify-center">
            <CountrySelector />
          </div>
          <button
            onClick={() => window.location.reload()}
            className="atlas-primary-action"
          >
            {t.retry}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="atlas-shell">
      <header className="atlas-header">
        <div className="container relative mx-auto px-4 py-8">
          <div className="flex justify-end mb-4">
            <LanguageToggle />
          </div>
          <div className="flex items-center justify-between mb-6">
            <Link
              href="/"
              className="flex items-center gap-2 font-semibold text-osu-pink hover:text-osu-pink/80 transition-colors duration-150"
            >
              <ArrowLeft className="h-5 w-5" />
              <span className="font-medium">{t.backToHome}</span>
            </Link>
            <div className="flex items-center gap-3">
              <Compass className="h-7 w-7 text-osu-pink" />
              <h1 className="atlas-title text-3xl md:text-4xl">
                {t.allBeatmaps}
              </h1>
            </div>
          </div>
          <div className="flex flex-col gap-4">
            <p className="atlas-subtitle mx-0 text-base">
              {t.allMapsSubtitle}
            </p>
            <CountrySelector />
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-8">
        {/* Controls - Sticky (strip covers seam above the floating filter panel) */}
        <div className="atlas-sticky-controls animate-slide-in">
          <div className="atlas-panel p-6">
          <div className="space-y-4">
            {/* First Row: Search & Sort */}
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <input
                  type="text"
                  placeholder={t.searchPlaceholder}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="atlas-search-input"
                />
              </div>
              
              {/* Sort */}
              <div className="flex items-center gap-2 min-w-fit">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">{t.sortBy}:</label>
                <div className="flex items-center">
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as 'date' | 'artist' | 'title' | 'favorite' | 'playcount')}
                    className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-l-md text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:border-osu-pink focus:ring-1 focus:ring-osu-pink outline-none transition-colors duration-150"
                  >
                    <option value="date">{t.sortByDate}</option>
                    <option value="artist">{t.sortByArtist}</option>
                    <option value="title">{t.sortByTitle}</option>
                    <option value="favorite">{t.sortByFavorites}</option>
                    <option value="playcount">{t.sortByPlaycount}</option>
                  </select>
                  <button
                    onClick={() => setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')}
                    className="p-2 border border-l-0 border-slate-300 dark:border-slate-700 rounded-r-md text-sm bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 focus:border-osu-pink focus:ring-1 focus:ring-osu-pink outline-none transition-colors duration-150"
                    title={sortDirection === 'asc' ? t.ascending : t.descending}
                  >
                    {sortDirection === 'asc' ? (
                      <ChevronUp className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Second Row: Mode Filter, Status Filter, and Year Filter */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              {/* Mode Filter */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">{t.filterByMode}:</label>
                <div className="flex gap-1.5 flex-wrap">
                  {[
                    { mode: '0' },
                    { mode: '1' },
                    { mode: '2' },
                    { mode: '3' }
                  ].map(({ mode }) => (
                    <button
                      key={mode}
                      onClick={() => {
                        const newModes = new Set(selectedModes)
                        if (newModes.has(mode)) {
                          newModes.delete(mode)
                        } else {
                          newModes.add(mode)
                        }
                        setSelectedModes(newModes)
                      }}
                      className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors duration-150 ${
                        selectedModes.has(mode)
                          ? 'bg-osu-pink text-slate-950'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                      title={getModeName(mode, language)}
                    >
                      <ModeIcon mode={mode} className="h-4 w-4" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Status Filter */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">{t.filterByStatus}:</label>
                <div className="flex gap-3 flex-wrap">
                  <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={selectedStatuses.has('1')}
                      onChange={(e) => {
                        const newStatuses = new Set(selectedStatuses)
                        if (e.target.checked) {
                          newStatuses.add('1')
                        } else {
                          newStatuses.delete('1')
                        }
                        setSelectedStatuses(newStatuses)
                      }}
                      className="rounded border-slate-300 dark:border-slate-700 text-osu-pink focus:ring-osu-pink"
                    />
                    <span className="whitespace-nowrap font-medium">R {t.ranked}</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={selectedStatuses.has('4')}
                      onChange={(e) => {
                        const newStatuses = new Set(selectedStatuses)
                        if (e.target.checked) {
                          newStatuses.add('4')
                        } else {
                          newStatuses.delete('4')
                        }
                        setSelectedStatuses(newStatuses)
                      }}
                      className="rounded border-slate-300 dark:border-slate-700 text-osu-pink focus:ring-osu-pink"
                    />
                    <span className="whitespace-nowrap font-medium">L {t.loved}</span>
                  </label>
                </div>
              </div>

              {/* Year Filter */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">{t.filterByYear}:</label>
                <select
                  value={selectedYear}
                  onChange={(event) => setSelectedYear(event.target.value)}
                  className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-md text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:border-osu-pink focus:ring-1 focus:ring-osu-pink outline-none transition-colors duration-150"
                >
                  <option value={ALL_YEARS}>{t.allYears}</option>
                  {availableYears.map(year => (
                    <option key={year} value={year}>{year}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="mt-4 font-mono text-xs text-slate-500 dark:text-slate-400">
            {formatTemplate(t.showingBeatmapsets, {
              shown: displayedBeatmapsets.length,
              total: allFilteredBeatmapsets.length
            })}
          </div>
          </div>
        </div>

        {/* Beatmapsets Grid/List */}
        <AnimatedList
          items={displayedBeatmapsets}
          getKey={(beatmapset) => beatmapset.beatmapset_id}
          className={displayStyle === 'minimal' ? 'space-y-3' : 'grid grid-cols-1 md:grid-cols-2 gap-6'}
          renderItem={(beatmapset, index) => (
            <BeatmapsetCard
              beatmapset={beatmapset}
              selectedModes={selectedModes}
              displayStyle={displayStyle}
              showMapperName={true}
            />
          )}
        />

        {/* Loading more indicator */}
        {isLoadingMore && (
          <div className="text-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-2 border-osu-pink border-t-transparent mx-auto mb-2"></div>
            <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
              {t.loadingMoreBeatmapsets}
            </p>
          </div>
        )}

        {/* Load more button */}
        {!isLoadingMore && hasMore && displayedBeatmapsets.length > 0 && (
          <div className="text-center py-8">
            <button
              onClick={loadMore}
              className="rounded-sm bg-osu-pink px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors duration-150 hover:bg-pink-400 focus:outline-none focus:ring-2 focus:ring-osu-pink focus:ring-offset-2 focus:ring-offset-slate-950"
            >
              {t.loadMore}
            </button>
          </div>
        )}

        {/* No results message */}
        {allFilteredBeatmapsets.length === 0 && !loading && (
          <div className="text-center py-12">
            <p className="text-slate-600 dark:text-slate-400 text-base">
              {t.noBeatmapsetsFound}
            </p>
          </div>
        )}

        {/* End of results message */}
        {!hasMore && displayedBeatmapsets.length > 0 && (
          <div className="text-center py-8">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.endOfResults}
            </p>
          </div>
        )}
      </div>

      {/* Floating Display Toggle */}
      <FloatingDisplayToggle
        displayStyle={displayStyle}
        onDisplayStyleChange={setDisplayStyle}
      />
    </div>
  )
}
