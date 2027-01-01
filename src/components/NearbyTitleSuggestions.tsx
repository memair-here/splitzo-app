import {APIProvider, useMapsLibrary} from '@vis.gl/react-google-maps';
import {Loader2, Map as MapIcon, MapPin, X} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import type {TabPlace} from '../types/tab';

interface NearbyTitleSuggestionsProps {
  query: string;
  active: boolean;
  center: {lat: number; lng: number} | null;
  geoStatus: 'idle' | 'locating' | 'ready' | 'denied';
  onSelectPlace: (place: TabPlace) => void;
  onDismiss: () => void;
  onOpenMap: () => void;
  onRequestLocation: () => void;
}

interface PlaceSuggestion {
  placeId: string;
  name: string;
  address: string;
}

function isQuotaError(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err);
  return /RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|QuotaExceeded|429|quota/i.test(text);
}

function SuggestionsLoader({
  query,
  center,
  geoStatus,
  onSelectPlace,
  onDismiss,
  onOpenMap,
  onRequestLocation,
}: Omit<NearbyTitleSuggestionsProps, 'active'>) {
  const placesLib = useMapsLibrary('places');
  const [items, setItems] = useState<PlaceSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [debouncedQuery, setDebouncedQuery] = useState(query.trim());

  const lastKeyRef = useRef<string>('');
  const inFlightRef = useRef<string | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  const centerLat = center ? Number(center.lat.toFixed(4)) : null;
  const centerLng = center ? Number(center.lng.toFixed(4)) : null;
  const hasText = debouncedQuery.length >= 2;
  const requestKey = hasText
    ? `text:${debouncedQuery}:${centerLat ?? ''},${centerLng ?? ''}`
    : centerLat !== null && centerLng !== null
      ? `nearby:${centerLat},${centerLng}`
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
        let found: google.maps.places.Place[] = [];

        if (hasText) {
          const textRequest: google.maps.places.SearchByTextRequest = {
            textQuery: debouncedQuery,
            fields: ['id', 'displayName', 'formattedAddress', 'location'],
            maxResultCount: 5,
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
            includedPrimaryTypes: [
              'restaurant',
              'cafe',
              'bakery',
              'shopping_mall',
              'convenience_store',
            ],
            maxResultCount: 6,
            rankPreference: placesLib.SearchNearbyRankPreference.POPULARITY,
          };
          const res = await placesLib.Place.searchNearby(nearbyRequest);
          found = res.places ?? [];
        }

        if (cancelled) return;
        lastKeyRef.current = requestKey;
        inFlightRef.current = null;

        const mapped: PlaceSuggestion[] = found
          .filter((p) => p.displayName)
          .map((p) => ({
            placeId: p.id || `${p.displayName}-${p.formattedAddress ?? ''}`,
            name: String(p.displayName),
            address: p.formattedAddress ? String(p.formattedAddress) : '',
          }));

        setItems(mapped);
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        inFlightRef.current = null;
        setLoading(false);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setError('Place suggestions limit reached.');
        } else {
          setError('Could not load nearby suggestions right now.');
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [placesLib, requestKey, hasText, debouncedQuery, centerLat, centerLng]);

  const showPromptForLocation = !hasText && center === null && geoStatus !== 'locating';

  return (
    <div className="mt-2.5 overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50/90 dark:border-white/10 dark:bg-[#09090B]/90">
      <div className="flex items-center justify-between gap-2 border-b border-zinc-200/70 px-3 py-2 dark:border-white/[0.07]">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-tight text-zinc-500 dark:text-zinc-400">
          {loading || geoStatus === 'locating' ? (
            <Loader2 className="h-3 w-3 animate-spin text-violet-500" />
          ) : (
            <MapPin className="h-3 w-3 text-violet-500 dark:text-violet-400" />
          )}
          <span>{hasText ? 'Matching spots' : 'Nearby suggestions'}</span>
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenMap}
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold text-violet-600 transition-colors hover:bg-violet-500/10 dark:text-violet-300"
          >
            <MapIcon className="h-3 w-3" />
            <span>Map</span>
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Hide suggestions"
            className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {showPromptForLocation ? (
        <div className="flex items-center justify-between gap-3 px-3 py-2.5">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {geoStatus === 'denied'
              ? 'Location blocked. Type a spot name or open the map.'
              : 'Allow location to suggest nearby cafes and restaurants.'}
          </p>
          {geoStatus !== 'denied' && (
            <button
              type="button"
              onClick={onRequestLocation}
              className="shrink-0 rounded-full bg-violet-600 px-3 py-1 text-[11px] font-semibold text-white transition-all hover:bg-violet-500 active:scale-95 whitespace-nowrap"
            >
              Allow
            </button>
          )}
        </div>
      ) : error ? (
        <p className="px-3 py-2.5 text-xs text-amber-700 dark:text-amber-300">
          {error}
        </p>
      ) : items.length > 0 ? (
        <ul className="divide-y divide-zinc-200/60 dark:divide-white/[0.06]">
          {items.map((spot) => (
            <li key={spot.placeId}>
              <button
                type="button"
                onClick={() =>
                  onSelectPlace({
                    name: spot.name,
                    address: spot.address || undefined,
                    placeId: spot.placeId,
                  })
                }
                className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-violet-500/8 active:bg-violet-500/15 dark:hover:bg-white/[0.04]"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-500/12 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300">
                  <MapPin className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                    {spot.name}
                  </span>
                  {spot.address && (
                    <span className="block truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                      {spot.address}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : !loading && geoStatus !== 'locating' && requestKey ? (
        <p className="px-3 py-2.5 text-xs text-zinc-500 dark:text-zinc-400">
          No matching spots found. Keep typing or open the map.
        </p>
      ) : null}
    </div>
  );
}

export function NearbyTitleSuggestions(props: NearbyTitleSuggestionsProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

  if (!props.active || !apiKey || !isOnline) {
    return null;
  }

  return (
    <APIProvider apiKey={apiKey} language="en" region="US">
      <SuggestionsLoader
        query={props.query}
        center={props.center}
        geoStatus={props.geoStatus}
        onSelectPlace={props.onSelectPlace}
        onDismiss={props.onDismiss}
        onOpenMap={props.onOpenMap}
        onRequestLocation={props.onRequestLocation}
      />
    </APIProvider>
  );
}
