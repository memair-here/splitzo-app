import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  Loader2,
  LocateFixed,
  MapPin,
  Search,
  ShoppingBag,
  Utensils,
  X,
} from 'lucide-react';
import {type FormEvent, useCallback, useEffect, useRef, useState} from 'react';
import type {TabPlace} from '../types/tab';

interface NearbyPlacesModalProps {
  open: boolean;
  onClose: () => void;
  onSelectPlace: (place: TabPlace) => void;
  mode?: 'pick' | 'quick-create';
  isDark?: boolean;
}

type CategoryMode = 'food' | 'shops';

interface NearbyPlaceItem {
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

const DEFAULT_VIEWPORT = {lat: 33.6844, lng: 73.0479};

function isQuotaError(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err);
  return /RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|QuotaExceeded|429|quota/i.test(text);
}

interface PlacesContentProps {
  category: CategoryMode;
  searchQuery: string;
  center: {lat: number; lng: number} | null;
  geoStatus: 'idle' | 'locating' | 'ready' | 'denied';
  onRequestLocation: () => void;
  onSelectPlace: (place: TabPlace) => void;
  isDark: boolean;
}

function PlacesSearchContent({
  category,
  searchQuery,
  center,
  geoStatus,
  onRequestLocation,
  onSelectPlace,
  isDark,
}: PlacesContentProps) {
  const placesLib = useMapsLibrary('places');
  const coreLib = useMapsLibrary('core');
  const map = useMap();
  const coreLibRef = useRef(coreLib);
  coreLibRef.current = coreLib;
  const mapRef = useRef(map);
  mapRef.current = map;
  const [places, setPlaces] = useState<NearbyPlaceItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lastKeyRef = useRef<string>('');
  const inFlightRef = useRef<string | null>(null);

  const centerLat = center ? Number(center.lat.toFixed(4)) : null;
  const centerLng = center ? Number(center.lng.toFixed(4)) : null;
  const trimmedQuery = searchQuery.trim();
  const requestKey = trimmedQuery
    ? `text:${category}:${trimmedQuery}:${centerLat ?? ''},${centerLng ?? ''}`
    : centerLat !== null && centerLng !== null
      ? `nearby:${category}:${centerLat},${centerLng}`
      : '';

  useEffect(() => {
    if (!placesLib || !requestKey) return;
    if (lastKeyRef.current === requestKey || inFlightRef.current === requestKey) {
      return;
    }

    let cancelled = false;
    inFlightRef.current = requestKey;
    setLoading(true);
    setError(null);

    const run = async () => {
      try {
        const types =
          category === 'food'
            ? ['restaurant', 'cafe', 'bakery']
            : ['shopping_mall', 'convenience_store', 'store', 'supermarket'];

        let found: google.maps.places.Place[] = [];

        if (trimmedQuery) {
          const textRequest: google.maps.places.SearchByTextRequest = {
            textQuery: trimmedQuery,
            fields: ['id', 'displayName', 'formattedAddress', 'location'],
            maxResultCount: 8,
            ...(centerLat !== null && centerLng !== null
              ? {
                  locationBias: {
                    center: {lat: centerLat, lng: centerLng},
                    radius: 8000,
                  },
                }
              : {}),
          };
          const res = await placesLib.Place.searchByText(textRequest);
          found = res.places ?? [];
        } else if (centerLat !== null && centerLng !== null) {
          const nearbyRequest: google.maps.places.SearchNearbyRequest = {
            fields: ['id', 'displayName', 'formattedAddress', 'location'],
            locationRestriction: {
              center: {lat: centerLat, lng: centerLng},
              radius: 2500,
            },
            includedPrimaryTypes: types,
            maxResultCount: 8,
            rankPreference: placesLib.SearchNearbyRankPreference.POPULARITY,
          };
          const res = await placesLib.Place.searchNearby(nearbyRequest);
          found = res.places ?? [];
        }

        if (cancelled) return;
        lastKeyRef.current = requestKey;
        inFlightRef.current = null;

        const mapped: NearbyPlaceItem[] = found
          .filter((p) => p.location && p.displayName)
          .map((p) => ({
            placeId: p.id || `${p.displayName}-${p.location!.lat()}`,
            name: String(p.displayName),
            address: p.formattedAddress ? String(p.formattedAddress) : '',
            lat: p.location!.lat(),
            lng: p.location!.lng(),
          }));

        setPlaces(mapped);
        setSelectedId(mapped[0]?.placeId ?? null);

        const activeMap = mapRef.current;
        const activeCore = coreLibRef.current;
        if (activeMap && mapped.length > 0) {
          if (mapped.length === 1) {
            activeMap.panTo({lat: mapped[0].lat, lng: mapped[0].lng});
            activeMap.setZoom(15);
          } else if (activeCore) {
            const bounds = new activeCore.LatLngBounds();
            mapped.forEach((m) => bounds.extend({lat: m.lat, lng: m.lng}));
            activeMap.fitBounds(bounds, 48);
          }
        }
      } catch (err) {
        if (cancelled) return;
        lastKeyRef.current = requestKey;
        inFlightRef.current = null;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setError('Places quota reached. You can still type a bill title manually.');
        } else {
          setError('Could not load nearby spots. Try searching by name or area.');
        }
        setPlaces([]);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [placesLib, requestKey, category, trimmedQuery, centerLat, centerLng]);

  const mapCenter = center ?? DEFAULT_VIEWPORT;

  return (
    <div className="space-y-3">
      <div className="relative h-52 w-full overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-100 dark:border-white/10 dark:bg-zinc-900">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={mapCenter}
          defaultZoom={center ? 14 : 11}
          colorScheme={isDark ? 'DARK' : 'LIGHT'}
          gestureHandling="greedy"
          disableDefaultUI
          zoomControl
          className="h-full w-full"
        >
          {center && (
            <AdvancedMarker position={center} title="Your location">
              <div className="h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500 shadow-md" />
            </AdvancedMarker>
          )}
          {places.map((spot) => {
            const isActive = spot.placeId === selectedId;
            return (
              <AdvancedMarker
                key={spot.placeId}
                position={{lat: spot.lat, lng: spot.lng}}
                title={spot.name}
                onClick={() => {
                  setSelectedId(spot.placeId);
                  map?.panTo({lat: spot.lat, lng: spot.lng});
                }}
              >
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-white shadow-lg transition-transform ${
                    isActive
                      ? 'scale-110 bg-violet-600 text-white'
                      : 'bg-zinc-900 text-violet-300'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" />
                </div>
              </AdvancedMarker>
            );
          })}
        </GoogleMap>

        {geoStatus === 'locating' && (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-center gap-2 rounded-full border border-zinc-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-md backdrop-blur-md dark:border-white/10 dark:bg-[#111113]/95 dark:text-zinc-200">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-500" />
            <span>Finding your location...</span>
          </div>
        )}
      </div>

      {!center && !trimmedQuery && geoStatus !== 'locating' && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 dark:border-white/[0.08] dark:bg-white/[0.03]">
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            {geoStatus === 'denied'
              ? 'Location blocked. Search any spot or area above.'
              : 'Allow location or search a spot name above.'}
          </p>
          <button
            type="button"
            onClick={onRequestLocation}
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full bg-violet-600 px-3 py-1 text-xs font-semibold text-white transition-all hover:bg-violet-500 active:scale-95 whitespace-nowrap"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            <span>Locate</span>
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-400/35 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-500" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs font-medium text-zinc-500 dark:text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin text-violet-500" />
          <span>Searching nearby spots...</span>
        </div>
      ) : places.length > 0 ? (
        <ul className="max-h-56 space-y-1.5 overflow-y-auto no-scrollbar pr-0.5">
          {places.map((spot) => {
            const isActive = spot.placeId === selectedId;
            return (
              <li key={spot.placeId}>
                <button
                  type="button"
                  onClick={() =>
                    onSelectPlace({
                      name: spot.name,
                      address: spot.address,
                      placeId: spot.placeId,
                    })
                  }
                  className={`flex min-h-[54px] w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-all active:scale-[0.98] ${
                    isActive
                      ? 'border-violet-400/50 bg-violet-50 dark:border-violet-400/40 dark:bg-violet-500/15'
                      : 'border-zinc-200 bg-zinc-50 hover:border-zinc-300 dark:border-white/[0.08] dark:bg-[#09090B]/70 dark:hover:border-white/20'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                      {spot.name}
                    </span>
                    {spot.address && (
                      <span className="block truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                        {spot.address}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 rounded-full bg-violet-600/10 px-2.5 py-1 text-[11px] font-semibold text-violet-700 dark:bg-violet-500/20 dark:text-violet-200 whitespace-nowrap">
                    Select
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : requestKey && !error ? (
        <p className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
          No spots found. Try another keyword or switch category.
        </p>
      ) : null}
    </div>
  );
}

export function NearbyPlacesModal({
  open,
  onClose,
  onSelectPlace,
  mode = 'pick',
  isDark = true,
}: NearbyPlacesModalProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const [category, setCategory] = useState<CategoryMode>('food');
  const [draftSearch, setDraftSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [center, setCenter] = useState<{lat: number; lng: number} | null>(null);
  const [geoStatus, setGeoStatus] = useState<'idle' | 'locating' | 'ready' | 'denied'>('idle');

  const requestLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus('denied');
      return;
    }
    setGeoStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCenter({lat: pos.coords.latitude, lng: pos.coords.longitude});
        setGeoStatus('ready');
      },
      () => {
        setGeoStatus('denied');
      },
      {enableHighAccuracy: false, timeout: 7000, maximumAge: 60_000}
    );
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmittedSearch(draftSearch.trim());
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nearby-places-title"
    >
      <div className="animate-splitzo-spring w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-white/10 dark:bg-[#111113] sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="nearby-places-title"
              className="font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50"
            >
              Nearby spots
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              {mode === 'quick-create'
                ? 'Tap a spot to start a split there.'
                : 'Tap a restaurant or shop to fill the title.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 -mt-2 flex h-10 w-10 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-zinc-100 active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Category pills */}
        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-100 p-1 dark:border-white/10 dark:bg-white/[0.04]">
            <button
              type="button"
              onClick={() => setCategory('food')}
              className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all active:scale-95 ${
                category === 'food'
                  ? 'bg-white text-zinc-950 shadow-sm dark:bg-violet-600 dark:text-white'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <Utensils className="h-3.5 w-3.5" />
              <span>Food</span>
            </button>
            <button
              type="button"
              onClick={() => setCategory('shops')}
              className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all active:scale-95 ${
                category === 'shops'
                  ? 'bg-white text-zinc-950 shadow-sm dark:bg-violet-600 dark:text-white'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Shops</span>
            </button>
          </div>

          <button
            type="button"
            onClick={requestLocation}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-semibold text-zinc-700 transition-all hover:border-violet-400/50 hover:text-violet-700 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:border-violet-400/40 dark:hover:text-violet-200 whitespace-nowrap"
          >
            <LocateFixed className="h-3.5 w-3.5 text-emerald-500" />
            <span>Near me</span>
          </button>
        </div>

        {/* Text search */}
        <form onSubmit={handleSearchSubmit} className="mt-3 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={draftSearch}
              onChange={(e) => setDraftSearch(e.target.value)}
              placeholder="Search restaurant, cafe, or area..."
              className="min-h-[42px] w-full rounded-full border border-zinc-200 bg-zinc-50 pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-violet-400 focus:outline-none dark:border-white/10 dark:bg-[#09090B]/80 dark:text-zinc-50 dark:placeholder:text-zinc-600"
            />
          </div>
          <button
            type="submit"
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-full bg-[#8B5CF6] px-4 text-xs font-semibold text-white transition-all hover:bg-violet-500 active:scale-95 whitespace-nowrap"
          >
            Go
          </button>
        </form>

        <div className="mt-4">
          {!apiKey ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center dark:border-white/10 dark:bg-[#09090B]/60">
              <MapPin className="mx-auto h-6 w-6 text-violet-500" />
              <p className="mt-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Maps key not configured
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Add VITE_GOOGLE_MAPS_API_KEY in settings to browse nearby spots. Splitzo still works 100% offline.
              </p>
            </div>
          ) : (
            <APIProvider apiKey={apiKey} language="en" region="US">
              <PlacesSearchContent
                category={category}
                searchQuery={submittedSearch}
                center={center}
                geoStatus={geoStatus}
                onRequestLocation={requestLocation}
                onSelectPlace={(place) => {
                  onSelectPlace(place);
                  onClose();
                }}
                isDark={isDark}
              />
            </APIProvider>
          )}
        </div>
      </div>
    </div>
  );
}
