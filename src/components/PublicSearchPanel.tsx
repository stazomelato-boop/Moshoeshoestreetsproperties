import {
  ChevronDown,
  Map as MapIcon,
  Minus,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  countActiveSearchFilters,
  type PublicExtraFeatures,
  type PublicSearchCategory,
  type PublicSearchCriteria,
  type PublicStatusFilter,
} from '../lib/publicSearch';
import type { PropertyType } from '../lib/types';

interface PublicSearchPanelProps {
  criteria: PublicSearchCriteria;
  onChangeCriteria: (
    updater: (prev: PublicSearchCriteria) => PublicSearchCriteria,
  ) => void;
  onResetFilters: () => void;
  onSubmitSearch: () => void;
  suburbCounts: Array<{ suburb: string; province: string; count: number }>;
  provinces: string[];
  matchCount: number;
  agentMatchCount: number;
}

const SEARCH_TABS: ReadonlyArray<{ id: PublicSearchCategory; label: string }> = [
  { id: 'buy', label: 'Buy' },
  { id: 'rent', label: 'Rent' },
  { id: 'developments', label: 'Developments' },
  { id: 'agents', label: 'Agents' },
];

const MIN_PRICE_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'ALL', label: 'Min Price' },
  { value: '150000', label: 'R 150 000' },
  { value: '250000', label: 'R 250 000' },
  { value: '350000', label: 'R 350 000' },
  { value: '500000', label: 'R 500 000' },
  { value: '750000', label: 'R 750 000' },
  { value: '1000000', label: 'R 1 000 000' },
  { value: '1500000', label: 'R 1 500 000' },
  { value: '2000000', label: 'R 2 000 000' },
];

const MAX_PRICE_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'ALL', label: 'Max Price' },
  { value: '300000', label: 'R 300 000' },
  { value: '450000', label: 'R 450 000' },
  { value: '600000', label: 'R 600 000' },
  { value: '850000', label: 'R 850 000' },
  { value: '1000000', label: 'R 1 000 000' },
  { value: '1500000', label: 'R 1 500 000' },
  { value: '2500000', label: 'R 2 500 000' },
  { value: '5000000', label: 'R 5 000 000' },
];

const BEDROOM_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'ALL', label: 'Bedrooms' },
  { value: '1', label: '1+ Bedrooms' },
  { value: '2', label: '2+ Bedrooms' },
  { value: '3', label: '3+ Bedrooms' },
  { value: '4', label: '4+ Bedrooms' },
  { value: '5', label: '5+ Bedrooms' },
];

const BATHROOM_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'ALL', label: 'Bathrooms' },
  { value: '1', label: '1+ Bathrooms' },
  { value: '2', label: '2+ Bathrooms' },
  { value: '3', label: '3+ Bathrooms' },
  { value: '4', label: '4+ Bathrooms' },
];

const EXTRA_FEATURE_TOGGLES: ReadonlyArray<{
  key: keyof PublicExtraFeatures;
  label: string;
}> = [
  { key: 'garage', label: 'Garage / Parking' },
  { key: 'security', label: 'Walled / Security' },
  { key: 'petFriendly', label: 'Pet Friendly' },
  { key: 'solar', label: 'Solar / Backup Power' },
  { key: 'waterBackup', label: 'Borehole / Water Tank' },
];

export function PublicSearchPanel({
  criteria,
  onChangeCriteria,
  onResetFilters,
  onSubmitSearch,
  suburbCounts,
  provinces,
  matchCount,
  agentMatchCount,
}: PublicSearchPanelProps) {
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [suburbPickerOpen, setSuburbPickerOpen] = useState(false);
  const suburbPickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!suburbPickerOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        suburbPickerRef.current &&
        !suburbPickerRef.current.contains(event.target as Node)
      ) {
        setSuburbPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [suburbPickerOpen]);

  const activeCount = countActiveSearchFilters(criteria);
  const extraFilterCount =
    (criteria.status !== 'ALL' ? 1 : 0) +
    (criteria.province !== 'ALL' ? 1 : 0) +
    Object.values(criteria.features).filter(Boolean).length;

  const isAgentsTab = criteria.category === 'agents';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSuburbPickerOpen(false);
    onSubmitSearch();
  };

  const selectClass =
    'w-full h-12 pl-4 pr-10 text-sm font-medium text-white bg-emerald-950/30 border border-white/35 rounded-xl appearance-none cursor-pointer transition-colors hover:bg-emerald-950/45 hover:border-white/55 focus:outline-none focus:ring-2 focus:ring-emerald-300/80';

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Property search panel"
      className="w-full max-w-[520px] lg:ml-auto bg-emerald-800/95 backdrop-blur-md border border-emerald-600/70 rounded-2xl p-5 sm:p-6 shadow-2xl"
    >
      {/* Top Category Tabs: Buy | Rent | Developments | Agents */}
      <div
        role="tablist"
        aria-label="Search category"
        className="flex items-center justify-between gap-2 sm:gap-4 mb-5 px-1"
      >
        {SEARCH_TABS.map((tab) => {
          const isActive = criteria.category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() =>
                onChangeCriteria((prev) => ({ ...prev, category: tab.id }))
              }
              className={`pb-2 text-sm sm:text-[15px] font-semibold transition-colors whitespace-nowrap shrink-0 border-b-[3px] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 rounded-t ${
                isActive
                  ? 'text-white border-emerald-300'
                  : 'text-emerald-100/85 border-transparent hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Primary Crisp White Search Input + Suburb Area Map Picker */}
      <div className="relative" ref={suburbPickerRef}>
        <div className="h-[54px] bg-white rounded-xl flex items-center pl-3 sm:pl-4 pr-1.5 sm:pr-2 shadow-sm border border-white/80 focus-within:ring-2 focus-within:ring-emerald-300">
          <Search className="w-[18px] h-[18px] sm:w-5 sm:h-5 text-slate-500 shrink-0 pointer-events-none" />
          <label htmlFor="public-property-search" className="sr-only">
            Search City, Suburb, Web Ref, or Agent
          </label>
          <input
            id="public-property-search"
            type="search"
            value={criteria.query}
            onChange={(e) =>
              onChangeCriteria((prev) => ({ ...prev, query: e.target.value }))
            }
            placeholder={
              isAgentsTab
                ? 'Search advisor name or suburb...'
                : 'Search City, Suburb or Web Ref...'
            }
            className="flex-1 min-w-0 h-full px-2 sm:px-3 text-[13px] sm:text-[15px] text-slate-900 placeholder:text-slate-400 bg-transparent focus:outline-none"
          />
          {criteria.query && (
            <button
              type="button"
              onClick={() =>
                onChangeCriteria((prev) => ({ ...prev, query: '' }))
              }
              aria-label="Clear search query"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0 mr-1"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setSuburbPickerOpen((prev) => !prev)}
            aria-label="Browse listed suburbs and areas"
            aria-expanded={suburbPickerOpen}
            title="Browse listed suburbs and areas"
            className={`w-10 h-10 inline-flex items-center justify-center rounded-lg border transition-colors shrink-0 ${
              suburbPickerOpen
                ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                : 'bg-white border-slate-200 text-emerald-700 hover:bg-emerald-50 hover:border-emerald-300'
            }`}
          >
            <MapIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Suburb / Area Quick Picker Popover */}
        {suburbPickerOpen && (
          <div
            role="region"
            aria-label="Suburbs with active listings"
            className="animate-msp-panel-reveal absolute left-0 right-0 top-[60px] z-30 bg-white border border-slate-200 rounded-xl shadow-xl p-3 max-h-64 overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
              <span className="text-xs font-semibold text-slate-700">
                Browse Listed Suburbs ({suburbCounts.length})
              </span>
              <button
                type="button"
                onClick={() => setSuburbPickerOpen(false)}
                className="text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>
            {suburbCounts.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No suburbs listed yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {suburbCounts.map((item) => (
                  <button
                    key={item.suburb}
                    type="button"
                    onClick={() => {
                      onChangeCriteria((prev) => ({
                        ...prev,
                        query: item.suburb,
                      }));
                      setSuburbPickerOpen(false);
                    }}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 text-left text-xs rounded-lg hover:bg-emerald-50 text-slate-800 transition-colors"
                  >
                    <span className="font-medium truncate">{item.suburb}</span>
                    <span className="font-mono text-[11px] text-emerald-700 tabular-nums shrink-0">
                      {item.count}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Property Filter Dropdown Grid (hidden when searching Agents directory) */}
      {!isAgentsTab && (
        <div className="mt-3.5 space-y-3">
          {/* Full-width Property Type */}
          <div className="relative">
            <label htmlFor="public-type-filter" className="sr-only">
              Property Type
            </label>
            <select
              id="public-type-filter"
              value={criteria.propertyType}
              onChange={(e) =>
                onChangeCriteria((prev) => ({
                  ...prev,
                  propertyType: e.target.value as 'ALL' | PropertyType,
                }))
              }
              className={selectClass}
            >
              <option value="ALL" className="bg-white text-slate-900">
                Property Type
              </option>
              <option value="Residential" className="bg-white text-slate-900">
                Residential Houses
              </option>
              <option value="Townhouse" className="bg-white text-slate-900">
                Townhouses
              </option>
              <option value="Estate" className="bg-white text-slate-900">
                Estates
              </option>
              <option value="Vacant Land" className="bg-white text-slate-900">
                Vacant Land &amp; Stands
              </option>
              <option value="Commercial" className="bg-white text-slate-900">
                Commercial
              </option>
            </select>
            <ChevronDown className="w-4 h-4 text-white/85 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Min Price | Max Price */}
          <div className="grid grid-cols-2 gap-3">
            <div className="relative">
              <label htmlFor="public-min-price-filter" className="sr-only">
                Min Price
              </label>
              <select
                id="public-min-price-filter"
                value={criteria.minPrice}
                onChange={(e) =>
                  onChangeCriteria((prev) => ({
                    ...prev,
                    minPrice: e.target.value,
                  }))
                }
                className={selectClass}
              >
                {MIN_PRICE_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-white text-slate-900"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-white/85 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <div className="relative">
              <label htmlFor="public-max-price-filter" className="sr-only">
                Max Price
              </label>
              <select
                id="public-max-price-filter"
                value={criteria.maxPrice}
                onChange={(e) =>
                  onChangeCriteria((prev) => ({
                    ...prev,
                    maxPrice: e.target.value,
                  }))
                }
                className={selectClass}
              >
                {MAX_PRICE_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-white text-slate-900"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-white/85 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Bedrooms | Bathrooms */}
          <div className="grid grid-cols-2 gap-3">
            <div className="relative">
              <label htmlFor="public-bedrooms-filter" className="sr-only">
                Bedrooms
              </label>
              <select
                id="public-bedrooms-filter"
                value={criteria.minBedrooms}
                onChange={(e) =>
                  onChangeCriteria((prev) => ({
                    ...prev,
                    minBedrooms: e.target.value,
                  }))
                }
                className={selectClass}
              >
                {BEDROOM_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-white text-slate-900"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-white/85 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <div className="relative">
              <label htmlFor="public-bathrooms-filter" className="sr-only">
                Bathrooms
              </label>
              <select
                id="public-bathrooms-filter"
                value={criteria.minBathrooms}
                onChange={(e) =>
                  onChangeCriteria((prev) => ({
                    ...prev,
                    minBathrooms: e.target.value,
                  }))
                }
                className={selectClass}
              >
                {BATHROOM_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-white text-slate-900"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-white/85 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* More filters + toggle */}
          <button
            type="button"
            onClick={() => setMoreFiltersOpen((prev) => !prev)}
            aria-expanded={moreFiltersOpen}
            className="w-full h-11 px-4 text-sm font-semibold text-white bg-emerald-950/20 border border-white/35 rounded-xl hover:bg-emerald-950/40 hover:border-white/55 transition-colors flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            <span>
              {moreFiltersOpen
                ? 'Fewer filters'
                : extraFilterCount > 0
                  ? `More filters (${extraFilterCount})`
                  : 'More filters'}
            </span>
            {moreFiltersOpen ? (
              <Minus className="w-4 h-4" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
          </button>

          {/* Expandable Extra Filters */}
          {moreFiltersOpen && (
            <div className="animate-msp-panel-reveal pt-3 border-t border-white/20 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="relative">
                  <label htmlFor="public-status-filter" className="sr-only">
                    Listing Status
                  </label>
                  <select
                    id="public-status-filter"
                    value={criteria.status}
                    onChange={(e) =>
                      onChangeCriteria((prev) => ({
                        ...prev,
                        status: e.target.value as PublicStatusFilter,
                      }))
                    }
                    className={selectClass}
                  >
                    <option value="ALL" className="bg-white text-slate-900">
                      All Statuses
                    </option>
                    <option value="Available" className="bg-white text-slate-900">
                      Available
                    </option>
                    <option value="Under Offer" className="bg-white text-slate-900">
                      Under Offer
                    </option>
                    <option value="Sold (Pending)" className="bg-white text-slate-900">
                      Sold (Pending)
                    </option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-white/85 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                <div className="relative">
                  <label htmlFor="public-province-filter" className="sr-only">
                    Province
                  </label>
                  <select
                    id="public-province-filter"
                    value={criteria.province}
                    onChange={(e) =>
                      onChangeCriteria((prev) => ({
                        ...prev,
                        province: e.target.value,
                      }))
                    }
                    className={selectClass}
                  >
                    <option value="ALL" className="bg-white text-slate-900">
                      All Provinces
                    </option>
                    {provinces.map((prov) => (
                      <option
                        key={prov}
                        value={prov}
                        className="bg-white text-slate-900"
                      >
                        {prov}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-white/85 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-0.5">
                {EXTRA_FEATURE_TOGGLES.map((item) => {
                  const checked = criteria.features[item.key];
                  return (
                    <label
                      key={item.key}
                      className="inline-flex items-center gap-2 text-xs font-medium text-emerald-50 cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          onChangeCriteria((prev) => ({
                            ...prev,
                            features: {
                              ...prev.features,
                              [item.key]: e.target.checked,
                            },
                          }))
                        }
                        className="w-4 h-4 rounded border-white/40 text-red-600 focus:ring-emerald-300"
                      />
                      <span>{item.label}</span>
                    </label>
                  );
                })}
              </div>

              {activeCount > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="text-xs font-medium text-emerald-200 hover:text-white underline"
                  >
                    Clear all filters
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Primary High-Contrast Search CTA */}
      <div className="mt-4">
        <button
          type="submit"
          className="w-full h-12 px-5 text-[15px] font-semibold text-white bg-red-600 hover:bg-red-700 active:bg-red-800 active:scale-[0.985] rounded-xl shadow-md hover:shadow-lg transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
        >
          {isAgentsTab
            ? `Search Agents (${agentMatchCount})`
            : activeCount > 0
              ? `Search (${matchCount})`
              : 'Search'}
        </button>
      </div>
    </form>
  );
}
