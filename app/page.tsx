'use client'

import React, { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { Search, Calendar, ChevronDown, ChevronUp, Compass } from 'lucide-react'
import { Mapper, MapperSortOption, SortOption } from './components/types'
import { MapperCard } from './components/MapperCard'
import { processMapperData } from './components/beatmapset-utils'
import { formatNumber, formatDate } from './components/utils'
import { sortMappers } from './components/sorting'
import { fetchData } from './components/api-utils'
import { ALL_YEARS, filterMappers, calculateFilteredStats, getAvailableYearsFromMappers } from './components/page-utils'
import { useLanguage } from './components/LanguageContext'
import { LanguageToggle } from './components/LanguageToggle'
import { AnimatedList } from './components/AnimatedList'
import { countryMapperSubtitle, countryMappersLabel, getModeName } from './components/i18n'
import { useCountry } from './components/CountryContext'
import { WorldMapLanding } from './components/WorldMapLanding'
import { ModeIcon } from './components/ModeIcon'

// Interfaces moved to shared components/types.ts

export default function Home() {
  const { language, t } = useLanguage()
  const { countries, selectedCountry, selectedCountryCode } = useCountry()
  const [mappers, setMappers] = useState<Mapper[]>([])
  const [filteredMappers, setFilteredMappers] = useState<Mapper[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [loading, setLoading] = useState(true)
  const [dataError, setDataError] = useState<string | null>(null)
  const [lastUpdated, setLastUpdated] = useState<string>('')
  const [totalStats, setTotalStats] = useState<any>({})
  const [selectedModes, setSelectedModes] = useState<Set<string>>(new Set(['0', '1', '2', '3']))
  const [selectedStatuses, setSelectedStatuses] = useState<Set<string>>(new Set(['1', '4'])) // ranked and loved
  const [selectedYear, setSelectedYear] = useState(ALL_YEARS)
  const displayStyle: 'card' | 'thumbnail' | 'minimal' = 'card'

  const [beatmapSortBy, setBeatmapSortBy] = useState<SortOption>('date')
  const [beatmapSortDirection, setBeatmapSortDirection] = useState<'asc' | 'desc'>('desc')

  const [mapperSortBy, setMapperSortBy] = useState<MapperSortOption>('name')
  const [mapperSortDirection, setMapperSortDirection] = useState<'asc' | 'desc'>('asc')
  const [expandedMappers, setExpandedMappers] = useState<Set<string>>(new Set())

  useEffect(() => {
    let isCurrent = true

    setLoading(true)
    setDataError(null)
    setMappers([])
    setFilteredMappers([])
    setSelectedYear(ALL_YEARS)

    fetchData(`data/mappers-${selectedCountryCode.toLowerCase()}.json`)
      .then(res => {
        if (!res.ok) {
          throw new Error(t.noMapperDataGenerated)
        }
        return res.json()
      })
      .then(data => {
        if (!isCurrent) return
        // Process mappers using shared utility function
        const processedMappers = (data.mappers || []).map(processMapperData)
        
        setMappers(processedMappers)
        setFilteredMappers(processedMappers)
        setLastUpdated(data.lastUpdated || '')
        setTotalStats({
          totalMappers: data.totalMappers || 0,
          totalBeatmaps: data.totalBeatmaps || 0,
          totalBeatmapsets: data.totalBeatmapsets || 0,
          totalOwnBeatmapsets: data.totalOwnBeatmapsets || 0,
          totalGuestBeatmapsets: data.totalGuestBeatmapsets || 0,
          totalGuestDiffs: data.totalGuestDiffs || 0,
          totalOwnDifficulties: data.totalOwnDifficulties || 0
        })
        setLoading(false)
      })
      .catch(err => {
        if (!isCurrent) return
        console.error('Error loading mapper data:', err)
        setDataError(t.noMapperDataGenerated)
        setLastUpdated('')
        setTotalStats({})
        setLoading(false)
      })

    return () => {
      isCurrent = false
    }
  }, [selectedCountryCode, selectedCountry.name, t.noMapperDataGenerated])

  const availableYears = useMemo(() => getAvailableYearsFromMappers(mappers), [mappers])

  useEffect(() => {
    // Filter mappers using shared utility
    let filtered = filterMappers(mappers, searchTerm, selectedModes, selectedStatuses, selectedYear)
    const fullYearSortSources = filterMappers(mappers, searchTerm, selectedModes, selectedStatuses, ALL_YEARS)
    const sortSourceById = new Map(fullYearSortSources.map(mapper => [mapper.user_id, mapper]))
    
    // Sort mappers using shared sorting utility (considering current filters)
    filtered = sortMappers(filtered, mapperSortBy, mapperSortDirection, selectedModes, selectedStatuses, sortSourceById)
    
    setFilteredMappers(filtered)
  }, [searchTerm, mappers, mapperSortBy, mapperSortDirection, selectedModes, selectedStatuses, selectedYear])

  const mapperSortSourceById = useMemo(() => {
    const fullYearSortSources = filterMappers(mappers, searchTerm, selectedModes, selectedStatuses, ALL_YEARS)
    return new Map(fullYearSortSources.map(mapper => [mapper.user_id, mapper]))
  }, [mappers, searchTerm, selectedModes, selectedStatuses])

  const toggleMapper = (mapperId: string) => {
    const newExpanded = new Set(expandedMappers)
    if (newExpanded.has(mapperId)) {
      newExpanded.delete(mapperId)
    } else {
      newExpanded.add(mapperId)
    }
    setExpandedMappers(newExpanded)
  }

  const toggleMode = (mode: string) => {
    const newModes = new Set(selectedModes)
    if (newModes.has(mode)) {
      newModes.delete(mode)
    } else {
      newModes.add(mode)
    }
    setSelectedModes(newModes)
  }

  const filteredStats = calculateFilteredStats(filteredMappers)

  return (
    <div className="atlas-shell">
      {/* Header */}
      <header className="atlas-header">
        <div className="container mx-auto px-4 py-6 md:py-8">
          <div className="mb-7 flex items-start justify-between gap-5">
            <div className="min-w-0">
              <div className="mb-3 flex items-center gap-3">
                <Compass className="h-7 w-7 shrink-0 text-osu-pink" />
                <p className="font-mono text-xs text-slate-400">{countries.length} {t.countriesIndexed}</p>
              </div>
              <h1 className="atlas-title">{t.title}</h1>
              <p className="atlas-subtitle mt-3">
                {countryMapperSubtitle(selectedCountry.name, language)}
              </p>
            </div>
            <LanguageToggle />
          </div>

          <WorldMapLanding />

          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Link
                href="/all-maps"
                className="atlas-primary-action"
              >
                <Calendar className="h-5 w-5" />
                {t.browseAllBeatmaps}
              </Link>
              <p className="mt-2 text-sm text-slate-400">
                {t.switchCountriesHelp}
              </p>
            </div>
            {lastUpdated && (
              <p className="font-mono text-xs text-slate-500">
                {selectedCountry.name} · {t.lastUpdated}: {formatDate(lastUpdated)}
              </p>
            )}
          </div>

          <div className="relative mt-6 max-w-2xl">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 h-5 w-5" />
            <input
              type="text"
              placeholder={t.searchPlaceholder}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="atlas-search-input pl-10"
            />
          </div>
        </div>
      </header>

      {/* Stats */}
      <div className="container mx-auto px-4 pt-2">
        <div className="atlas-stat-strip mb-8">
          <div className="atlas-stat-cell">
            <h3 className="atlas-stat-value">
              {loading ? '...' : formatNumber(filteredStats.mapperCount)}
            </h3>
            <p className="atlas-stat-label">{countryMappersLabel(selectedCountry.name, language)}</p>
          </div>
          <div className="atlas-stat-cell">
            <h3 className="atlas-stat-value">
              {loading ? '...' : formatNumber(filteredStats.beatmapCount)}
            </h3>
            <p className="atlas-stat-label">{t.totalBeatmaps}</p>
          </div>
          <div className="atlas-stat-cell">
            <h3 className="atlas-stat-value">
              {loading ? '...' : formatNumber(filteredStats.beatmapsetCount)}
            </h3>
            <p className="atlas-stat-label">{t.totalBeatmapsets}</p>
          </div>
        </div>

        {/* Compact sticky controls */}
        <div className="atlas-sticky-controls">
          <div className="atlas-panel p-5">
          <div className="space-y-4">

            {/* Second Row: Status Filter and Game Modes */}
            <div className="atlas-filter-controls flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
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

              {/* Game Mode Filter */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">{t.filterByMode}:</label>
                <div className="flex gap-1 flex-wrap">
                  {['0', '1', '2', '3'].map((mode) => (
                    <button
                      key={mode}
                      onClick={() => toggleMode(mode)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors duration-150 ${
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
            </div>

            {/* Third Row: Sorting Options */}
            <div className="atlas-sort-controls flex flex-col sm:flex-row sm:items-center gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
              {/* Mapper Sort */}
              <div className="atlas-sort-mappers flex flex-col sm:flex-row sm:items-center gap-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">{t.sortMappers}:</label>
                <div className="flex items-center">
                  <select
                    value={mapperSortBy}
                    onChange={(e) => {
                      const newSortBy = e.target.value as MapperSortOption
                      setMapperSortBy(newSortBy)
                      // Set default direction for Recent Activity to show most recent first
                      if (newSortBy === 'recent') {
                        setMapperSortDirection('desc')
                      } else if (newSortBy === 'first') {
                        setMapperSortDirection('asc')
                      } else if (newSortBy === 'beatmaps' || newSortBy === 'mapsets') {
                        setMapperSortDirection('desc')
                      }
                    }}
                    className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-l-md text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:border-osu-pink focus:ring-1 focus:ring-osu-pink outline-none transition-colors duration-150"
                  >
                    <option value="name">{t.sortByName}</option>
                    <option value="mapsets">{t.sortByBeatmapsets}</option>
                    <option value="beatmaps">{t.sortByBeatmaps}</option>
                    <option value="recent">{t.sortByRecent}</option>
                    <option value="first">{t.sortByFirst}</option>
                  </select>
                  <button
                    onClick={() => setMapperSortDirection(mapperSortDirection === 'asc' ? 'desc' : 'asc')}
                    className="px-2.5 py-1.5 border border-l-0 border-slate-300 dark:border-slate-700 rounded-r-md text-sm bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 focus:border-osu-pink focus:ring-1 focus:ring-osu-pink outline-none transition-colors duration-150"
                    title={mapperSortDirection === 'asc' ? t.ascending : t.descending}
                  >
                    {mapperSortDirection === 'asc' ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Beatmap Sort */}
              <div className="atlas-sort-beatmaps flex flex-col sm:flex-row sm:items-center gap-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">{t.sortBeatmaps}:</label>
                <div className="flex items-center">
                  <select
                    value={beatmapSortBy}
                    onChange={(e) => setBeatmapSortBy(e.target.value as SortOption)}
                    className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-l-md text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:border-osu-pink focus:ring-1 focus:ring-osu-pink outline-none transition-colors duration-150"
                  >
                    <option value="date">{t.sortByDate}</option>
                    <option value="artist">{t.sortByArtist}</option>
                    <option value="title">{t.sortByTitle}</option>
                    <option value="favorite">{t.sortByFavorites}</option>
                    <option value="playcount">{t.sortByPlaycount}</option>
                  </select>
                  <button
                    onClick={() => setBeatmapSortDirection(beatmapSortDirection === 'asc' ? 'desc' : 'asc')}
                    className="px-2.5 py-1.5 border border-l-0 border-slate-300 dark:border-slate-700 rounded-r-md text-sm bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 focus:border-osu-pink focus:ring-1 focus:ring-osu-pink outline-none transition-colors duration-150"
                    title={beatmapSortDirection === 'asc' ? t.ascending : t.descending}
                  >
                    {beatmapSortDirection === 'asc' ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>

        {/* Mappers List */}
        {loading && (
          <div className="atlas-panel mb-8 flex min-h-48 items-center justify-center p-8 text-center">
            <div>
              <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-osu-pink border-t-transparent"></div>
              <p className="text-base font-semibold text-slate-700 dark:text-slate-200">{t.loadingMapperData}</p>
            </div>
          </div>
        )}

        {!loading && !dataError && (
          <AnimatedList
            items={filteredMappers}
            getKey={(mapper) => mapper.user_id}
            className="atlas-mapper-list"
            renderItem={(mapper, index) => (
              <MapperCard
                mapper={mapper}
                selectedModes={selectedModes}
                selectedStatuses={selectedStatuses}
                displayStyle={displayStyle}
                isExpanded={expandedMappers.has(mapper.user_id)}
                onToggle={toggleMapper}
                beatmapSortBy={beatmapSortBy}
                beatmapSortDirection={beatmapSortDirection}
                mapperSortBy={mapperSortBy}
                sortMetricMapper={mapperSortSourceById.get(mapper.user_id)}
              />
            )}
          />
        )}

        {dataError && !loading && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-center shadow-sm dark:border-amber-700 dark:bg-amber-900/30">
            <p className="text-lg font-semibold text-amber-950 dark:text-amber-50">{dataError}</p>
            <p className="mt-2 text-sm text-amber-900 dark:text-amber-100">
              {t.generateCountryHint}
            </p>
          </div>
        )}

        {filteredMappers.length === 0 && !loading && !dataError && (
          <div className="text-center py-12">
            <p className="text-lg text-slate-600 dark:text-slate-400">
              {t.noMappersFound}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
