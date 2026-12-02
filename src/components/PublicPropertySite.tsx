import {
  ArrowUp,
  Camera,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  UserCheck,
} from 'lucide-react';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  buildWhatsAppInquiryUrl,
  formatSaPhoneForTel,
} from '../lib/agentAuth';
import { formatCurrency } from '../lib/metrics';
import { getListingPhotos } from '../lib/photos';
import {
  formatPropertySize,
  getPublicFeatureHighlights,
  summarizePropertyRooms,
} from '../lib/propertyFeatures';
import {
  buildPublicAgentDirectory,
  countActiveSearchFilters,
  DEFAULT_EXTRA_FEATURES,
  DEFAULT_SEARCH_CRITERIA,
  extractProvinces,
  extractSuburbCounts,
  filterPublicListings,
  type PublicSearchCriteria,
  type PublicSortMode,
} from '../lib/publicSearch';
import type {
  AgentSession,
  PublicAgentContact,
  PublicCatalog,
} from '../lib/types';
import { CompanyLogo } from './CompanyLogo';
import { PropertyImage } from './PropertyImage';
import { PublicSearchPanel } from './PublicSearchPanel';

const PublicPropertyDetailModal = lazy(() =>
  import('./PublicPropertyDetailModal').then((m) => ({
    default: m.PublicPropertyDetailModal,
  })),
);

const HERO_IMAGE = '/src/assets/images/prop_sandstone_villa_1795010217720.jpg';

interface PublicPropertySiteProps {
  catalog: PublicCatalog;
  loading: boolean;
  error: string;
  onRetry: () => void;
  agentSession: AgentSession | null;
  onOpenAgentLogin: () => void;
  onReturnToPortal: () => void;
}

export function PublicPropertySite({
  catalog,
  loading,
  error,
  onRetry,
  agentSession,
  onOpenAgentLogin,
  onReturnToPortal,
}: PublicPropertySiteProps) {
  const [searchCriteria, setSearchCriteria] = useState<PublicSearchCriteria>(() => {
    const pathname =
      typeof window !== 'undefined'
        ? window.location.pathname.replace(/\/+$/, '').toLowerCase()
        : '';
    const initialCategory =
      pathname === '/rent'
        ? 'rent'
        : pathname === '/developments'
          ? 'developments'
          : pathname === '/agents'
            ? 'agents'
            : DEFAULT_SEARCH_CRITERIA.category;
    return {
      ...DEFAULT_SEARCH_CRITERIA,
      category: initialCategory,
      features: { ...DEFAULT_EXTRA_FEATURES },
    };
  });
  const [sortMode, setSortMode] = useState<PublicSortMode>('featured');
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    const pathname = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    const targetId =
      pathname === '/properties' ||
      pathname === '/developments' ||
      pathname === '/agents' ||
      pathname === '/rent'
        ? 'properties'
        : pathname === '/how-it-works'
          ? 'how-it-works'
          : pathname === '/contact'
            ? 'contact-office'
            : null;
    if (targetId) {
      window.requestAnimationFrame(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
      });
    }
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 12);
      setShowBackToTop(y > 520);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const secretTapTimestampsRef = useRef<number[]>([]);

  const triggerHiddenStaffAccess = useCallback(() => {
    if (agentSession) {
      onReturnToPortal();
    } else {
      onOpenAgentLogin();
    }
  }, [agentSession, onOpenAgentLogin, onReturnToPortal]);

  const handleHiddenFooterTap = () => {
    const now = Date.now();
    const recent = secretTapTimestampsRef.current.filter((t) => now - t < 1500);
    recent.push(now);
    if (recent.length >= 3) {
      secretTapTimestampsRef.current = [];
      triggerHiddenStaffAccess();
    } else {
      secretTapTimestampsRef.current = recent;
    }
  };

  // Discreet staff access via URL (#staff, #portal, or ?staff=1) and keyboard (Ctrl/Cmd+Shift+L)
  useEffect(() => {
    const checkUrlTrigger = () => {
      const hash = window.location.hash.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const hasSecretHash = hash === '#staff' || hash === '#portal';
      const hasSecretQuery = params.get('staff') === '1';
      if (hasSecretHash || hasSecretQuery) {
        triggerHiddenStaffAccess();
        params.delete('staff');
        const nextSearch = params.toString();
        const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`;
        window.history.replaceState(null, '', cleanUrl);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'l') {
        event.preventDefault();
        triggerHiddenStaffAccess();
      }
    };

    checkUrlTrigger();
    window.addEventListener('hashchange', checkUrlTrigger);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('hashchange', checkUrlTrigger);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [triggerHiddenStaffAccess]);

  const selectedListing = useMemo(
    () =>
      selectedListingId
        ? catalog.listings.find((l) => l.id === selectedListingId) ?? null
        : null,
    [catalog.listings, selectedListingId],
  );

  const agentMap = useMemo(() => {
    const map = new Map<string, PublicAgentContact>();
    for (const a of catalog.agents) {
      map.set(a.id, a);
    }
    return map;
  }, [catalog.agents]);

  const suburbCounts = useMemo(
    () => extractSuburbCounts(catalog.listings),
    [catalog.listings],
  );

  const provinces = useMemo(
    () => extractProvinces(catalog.listings),
    [catalog.listings],
  );

  const filteredListings = useMemo(
    () =>
      filterPublicListings(
        catalog.listings,
        agentMap,
        searchCriteria,
        sortMode,
      ),
    [catalog.listings, agentMap, searchCriteria, sortMode],
  );

  const agentDirectory = useMemo(
    () =>
      buildPublicAgentDirectory(
        catalog.agents,
        catalog.listings,
        searchCriteria.query,
      ),
    [catalog.agents, catalog.listings, searchCriteria.query],
  );

  const activeFiltersCount = countActiveSearchFilters(searchCriteria);

  const clearAllFilters = () => {
    setSearchCriteria((prev) => ({
      ...DEFAULT_SEARCH_CRITERIA,
      category: prev.category,
      features: { ...DEFAULT_EXTRA_FEATURES },
    }));
  };

  const catalogHeading =
    searchCriteria.category === 'rent'
      ? 'Properties to Rent'
      : searchCriteria.category === 'developments'
        ? 'Developments & Vacant Stands'
        : searchCriteria.category === 'agents'
          ? 'Our Property Advisors'
          : 'Properties for Sale';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Strict 3-Zone Top Bar */}
      <header
        className={`sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b transition-shadow duration-200 ${
          scrolled ? 'border-slate-200/90 shadow-sm' : 'border-slate-200'
        }`}
      >
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <a
            href="#top"
            aria-label="Moshoeshoe Street Properties Home"
            className="flex items-center shrink-0 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/20"
          >
            <CompanyLogo className="w-[164px] sm:w-[196px]" />
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#properties"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Properties
            </a>
            <a
              href="#how-it-works"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#contact-office"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Contact Office
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            {agentSession ? (
              <button
                type="button"
                onClick={onReturnToPortal}
                className="h-9 px-4 inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors whitespace-nowrap shrink-0"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Agent Portal</span>
              </button>
            ) : (
              <a
                href={`tel:${formatSaPhoneForTel('064 420 0440')}`}
                className="h-9 px-4 inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Phone className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">064 420 0440</span>
                <span className="sm:hidden">Call Office</span>
              </a>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-slate-900">
          <img
            src={HERO_IMAGE}
            alt="Moshoeshoe Street Properties residential showcase"
            fetchPriority="high"
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/70 to-slate-950/45"
          />

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              <div className="lg:col-span-6 space-y-4">
                <p className="text-xs sm:text-sm font-medium text-emerald-300">
                  Moshoeshoe Street Properties · South Africa
                </p>
                <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.12] [text-wrap:balance]">
                  Find Your Next Space with Moshoeshoe Street Properties
                </h1>
                <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-xl">
                  Whether you are searching for a place to call home, a convenient rental, or your
                  next real estate opportunity, Moshoeshoe Street Properties connects you with
                  quality spaces tailored to your needs—directly with your dedicated practitioner.
                </p>
                <p className="pt-1 text-xs sm:text-sm text-slate-300 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="font-semibold text-white tabular-nums">
                    {catalog.listings.length} Verified{' '}
                    {catalog.listings.length === 1 ? 'Listing' : 'Listings'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Gauteng &amp; Free State</span>
                  <span aria-hidden="true" className="hidden sm:inline">·</span>
                  <span>Direct Agent Contact</span>
                </p>
              </div>

              {/* Property-Portal Search Card */}
              <div className="lg:col-span-6 w-full">
                <PublicSearchPanel
                  criteria={searchCriteria}
                  onChangeCriteria={setSearchCriteria}
                  onResetFilters={clearAllFilters}
                  onSubmitSearch={() => {
                    document
                      .getElementById('properties')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  suburbCounts={suburbCounts}
                  provinces={provinces}
                  matchCount={filteredListings.length}
                  agentMatchCount={agentDirectory.length}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Live Property Catalogue / Agents Directory */}
        <section
          id="properties"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-6"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                {catalogHeading}
              </h2>
              <p className="text-sm text-slate-600 mt-1 tabular-nums">
                {searchCriteria.category === 'agents'
                  ? `Showing ${agentDirectory.length} active property ${agentDirectory.length === 1 ? 'advisor' : 'advisors'}`
                  : `Showing ${filteredListings.length} of ${catalog.listings.length} listed ${catalog.listings.length === 1 ? 'property' : 'properties'}`}
              </p>
            </div>

            {searchCriteria.category !== 'agents' && (
              <div className="flex flex-wrap items-center gap-3">
                <div
                  role="group"
                  aria-label="Filter by availability"
                  className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full"
                >
                  {(
                    [
                      { id: 'ALL', label: 'All Homes' },
                      { id: 'Available', label: 'Available' },
                      { id: 'Under Offer', label: 'Under Offer' },
                      { id: 'Sold (Pending)', label: 'Sold (Pending)' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() =>
                        setSearchCriteria((prev) => ({ ...prev, status: tab.id }))
                      }
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        searchCriteria.status === tab.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <label htmlFor="public-sort-select" className="sr-only">
                  Sort properties
                </label>
                <select
                  id="public-sort-select"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as PublicSortMode)}
                  className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
                >
                  <option value="featured">Sort: Featured</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                </select>
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-4 text-sm text-red-800"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={onRetry}
                className="h-8 px-3 text-xs font-medium text-white bg-red-700 rounded-md hover:bg-red-800 whitespace-nowrap"
              >
                Try Again
              </button>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse"
                >
                  <div className="aspect-[4/3] bg-slate-200" />
                  <div className="p-5 space-y-3">
                    <div className="h-3 w-36 bg-slate-200 rounded" />
                    <div className="h-5 w-3/4 bg-slate-200 rounded" />
                    <div className="h-6 w-1/2 bg-slate-200 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : searchCriteria.category === 'agents' ? (
            agentDirectory.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
                <h3 className="font-display text-base font-semibold text-slate-900">
                  No matching property advisors found
                </h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  Try clearing your search to browse all Moshoeshoe Street Properties advisors.
                </p>
                {searchCriteria.query && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="h-9 px-4 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                  >
                    Show All Advisors
                  </button>
                )}
              </div>
            ) : (
              <div
                data-testid="public-agents-grid"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
              >
                {agentDirectory.map(({ agent, listingCount, suburbs }) => {
                  const telHref = agent.phone
                    ? `tel:${formatSaPhoneForTel(agent.phone)}`
                    : '';
                  return (
                    <article
                      key={agent.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
                    >
                      <div className="space-y-1.5">
                        <p className="text-xs text-emerald-700 font-medium flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>{agent.role}</span>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className="font-mono text-slate-600 tabular-nums">
                            {listingCount} {listingCount === 1 ? 'listing' : 'listings'}
                          </span>
                        </p>
                        <h3 className="font-display text-base font-semibold text-slate-900">
                          {agent.name}
                        </h3>
                        {agent.phone && (
                          <p className="font-mono text-xs text-slate-600 tabular-nums">
                            {agent.phone}
                          </p>
                        )}
                        {suburbs.length > 0 && (
                          <p className="text-xs text-slate-500">
                            Active in {suburbs.join(', ')}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => {
                            setSearchCriteria({
                              ...DEFAULT_SEARCH_CRITERIA,
                              category: 'buy',
                              query: agent.name,
                              features: { ...DEFAULT_EXTRA_FEATURES },
                            });
                          }}
                          className="flex-1 h-9 px-3 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap"
                        >
                          {listingCount > 0 ? 'View Listings' : 'Check Listings'}
                        </button>
                        {telHref && (
                          <a
                            href={telHref}
                            aria-label={`Call ${agent.name}`}
                            className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors shrink-0"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call</span>
                          </a>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : filteredListings.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {searchCriteria.category === 'rent'
                  ? 'No rental properties currently listed'
                  : 'No matching properties found'}
              </h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                {searchCriteria.category === 'rent'
                  ? 'Call our Head Office on 064 420 0440 to enquire about upcoming rentals, or browse our available properties for sale.'
                  : 'Try broadening your suburb search, property type, price range, or room filters to see more available homes.'}
              </p>
              <div className="flex items-center justify-center gap-2.5 pt-1">
                {searchCriteria.category === 'rent' && (
                  <button
                    type="button"
                    onClick={() =>
                      setSearchCriteria((prev) => ({ ...prev, category: 'buy' }))
                    }
                    className="h-9 px-4 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                  >
                    Browse Properties for Sale
                  </button>
                )}
                {activeFiltersCount > 0 && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="h-9 px-4 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div
              data-testid="public-listings-grid"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
            >
              {filteredListings.map((listing, idx) => {
                const agent = agentMap.get(listing.agentId);
                const photos = getListingPhotos(listing);
                const telHref = agent?.phone
                  ? `tel:${formatSaPhoneForTel(agent.phone)}`
                  : '';
                const whatsappHref = agent?.phone
                  ? buildWhatsAppInquiryUrl(agent.phone, agent.name, listing)
                  : '';

                const profile = listing.propertyProfile;
                const roomCounts = summarizePropertyRooms(profile);
                const erfStr = formatPropertySize(profile?.erfSize, profile?.erfSizeUnit);
                const floorStr = formatPropertySize(profile?.floorSize, profile?.floorSizeUnit);
                const ecoHighlights = getPublicFeatureHighlights(profile).slice(0, 2);
                const specItems = [
                  roomCounts.bedrooms > 0 ? `${roomCounts.bedrooms} Bed` : null,
                  roomCounts.bathrooms > 0 ? `${roomCounts.bathrooms} Bath` : null,
                  roomCounts.garages > 0 ? `${roomCounts.garages} Garage` : null,
                  erfStr ? `Erf ${erfStr}` : floorStr ? `Floor ${floorStr}` : null,
                ].filter((s): s is string => Boolean(s));

                return (
                  <article
                    key={listing.id}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col hover:border-slate-300 hover:-translate-y-1 hover:shadow-lg transition-all duration-200 ease-out"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedListingId(listing.id)}
                      aria-label={`View details for ${listing.title}`}
                      className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900"
                    >
                      <PropertyImage
                        src={photos[0] ?? listing.imageUrl}
                        alt={listing.title}
                        priority={idx < 3}
                        className="w-full h-full group-hover:scale-[1.03] transition-transform duration-300 ease-out"
                      />
                      {photos.length > 1 && (
                        <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 text-[11px] font-mono bg-slate-950/75 text-white rounded inline-flex items-center gap-1">
                          <Camera className="w-3 h-3" />
                          <span>{photos.length}</span>
                        </span>
                      )}
                    </button>

                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-2">
                        <p className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-slate-700">
                            {listing.referenceCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{profile?.propertySubType ?? listing.propertyType}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              listing.status === 'Available'
                                ? 'font-medium text-teal-800'
                                : listing.status === 'Under Offer' ||
                                    listing.status === 'Sold (Pending)'
                                  ? 'font-medium text-amber-800'
                                  : 'font-medium text-slate-600'
                            }
                          >
                            {listing.status}
                          </span>
                        </p>

                        <h3 className="font-display text-base font-semibold text-slate-900 leading-snug">
                          <button
                            type="button"
                            onClick={() => setSelectedListingId(listing.id)}
                            className="text-left hover:text-teal-800 transition-colors"
                          >
                            {listing.title}
                          </button>
                        </h3>

                        <p className="text-xs text-slate-500 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">
                            {listing.suburb}
                            {listing.province ? `, ${listing.province}` : ''}
                          </span>
                        </p>

                        <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums pt-0.5">
                          {formatCurrency(listing.askingPrice)}
                        </p>

                        {(specItems.length > 0 || ecoHighlights.length > 0) && (
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-600 pt-0.5">
                            {specItems.length > 0 && (
                              <span className="font-medium text-slate-700">
                                {specItems.join(' · ')}
                              </span>
                            )}
                            {ecoHighlights.map((h) => (
                              <span
                                key={h}
                                className="px-1.5 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200/80 rounded text-[10px] font-medium"
                              >
                                {h}
                              </span>
                            ))}
                          </div>
                        )}

                        {listing.description && (
                          <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                            {listing.description}
                          </p>
                        )}
                      </div>

                      {/* Specific Listing Agent Footer */}
                      <div className="pt-3.5 border-t border-slate-100 space-y-3">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="text-slate-500">Listed by</p>
                            <p className="font-semibold text-slate-900 truncate">
                              {agent?.name ?? 'Assigned Agent'}
                            </p>
                          </div>
                          {agent?.phone && (
                            <span className="font-mono text-slate-700 tabular-nums shrink-0">
                              {agent.phone}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedListingId(listing.id)}
                            className="flex-1 h-9 px-3 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                          >
                            View House &amp; Contact
                          </button>

                          {telHref && (
                            <a
                              href={telHref}
                              aria-label={`Call ${agent?.name} about ${listing.referenceCode}`}
                              className="h-9 w-9 inline-flex items-center justify-center text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors shrink-0"
                            >
                              <Phone className="w-4 h-4" />
                            </a>
                          )}

                          {whatsappHref && (
                            <a
                              href={whatsappHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`WhatsApp ${agent?.name} about ${listing.referenceCode}`}
                              className="h-9 w-9 inline-flex items-center justify-center text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors shrink-0"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* How It Works */}
        <section
          id="how-it-works"
          className="bg-white border-y border-slate-200 py-14 sm:py-16"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="max-w-xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                Simple, Direct Home Buying
              </h2>
              <p className="text-sm text-slate-600 mt-1.5">
                Every house listed on Moshoeshoe Street Properties is represented directly by
                its assigned practitioner—no call centres or waiting queues.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="pt-5 border-t border-slate-200 space-y-2">
                <h3 className="font-display text-base font-semibold text-slate-900">
                  01. Browse Verified Homes
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Filter by suburb, property type, or budget to explore current family homes,
                  investment properties, and vacant stands with photos and asking prices.
                </p>
              </div>
              <div className="pt-5 border-t border-slate-200 space-y-2">
                <h3 className="font-display text-base font-semibold text-slate-900">
                  02. Contact the Specific Listing Agent
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Open any property to call, WhatsApp, or send a direct viewing request to the
                  exact agent managing that house.
                </p>
              </div>
              <div className="pt-5 border-t border-slate-200 space-y-2">
                <h3 className="font-display text-base font-semibold text-slate-900">
                  03. Arrange a Private Viewing
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Your agent confirms a viewing time, walks you through the property details,
                  and guides your offer smoothly through transfer.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer & Contact Office */}
      <footer id="contact-office" className="bg-slate-900 text-slate-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="space-y-3">
            <div className="inline-block bg-white rounded-md px-2.5 py-1.5">
              <CompanyLogo className="w-[172px]" />
            </div>
            <p className="text-xs text-slate-400 leading-relaxed max-w-xs">
              South African residential, investment, and vacant land property specialists
              connecting buyers directly with dedicated listing agents.
            </p>
          </div>

          <div className="space-y-2 text-sm">
            <h3 className="font-display text-sm font-semibold text-white">
              Head Office
            </h3>
            <p>
              <a
                href={`tel:${formatSaPhoneForTel('064 420 0440')}`}
                className="font-mono text-teal-300 hover:underline"
              >
                064 420 0440
              </a>
            </p>
            <p className="text-xs text-slate-400">
              www.moshoeshoestreetproperties.co.za
            </p>
          </div>

          <div className="space-y-2 text-sm md:text-right">
            <h3 className="font-display text-sm font-semibold text-white">
              Viewings &amp; Service Areas
            </h3>
            <p className="text-xs text-slate-400">
              Serving Gauteng &amp; Free State residential, investment, and vacant land buyers.
            </p>
            <p className="text-xs text-slate-400">
              Private viewings arranged directly with your assigned property practitioner.
            </p>
          </div>
        </div>

        <div className="border-t border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
            <p
              onClick={handleHiddenFooterTap}
              data-testid="hidden-staff-trigger"
              className="select-none cursor-default"
            >
              © {new Date().getFullYear()} Moshoeshoe Street Properties. All rights reserved.
            </p>
            <div className="flex items-center gap-5">
              <a href="#properties" className="hover:text-white transition-colors">
                Properties
              </a>
              <a href="#how-it-works" className="hover:text-white transition-colors">
                How It Works
              </a>
            </div>
          </div>
        </div>
      </footer>

      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
          className="animate-msp-scale-in fixed bottom-5 right-5 z-30 h-11 w-11 rounded-full bg-emerald-800 text-white shadow-lg border border-emerald-700/60 hover:bg-emerald-900 active:scale-95 transition-all inline-flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
      )}

      {selectedListing && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px]">
              <div className="bg-white rounded-xl px-5 py-3 text-sm font-medium text-slate-700 shadow-lg">
                Loading property details…
              </div>
            </div>
          }
        >
          <PublicPropertyDetailModal
            listing={selectedListing}
            agent={agentMap.get(selectedListing.agentId)}
            onClose={() => setSelectedListingId(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
