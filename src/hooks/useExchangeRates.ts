import {useCallback, useEffect, useRef, useState} from 'react';
import {
  type ExchangeRatesCache,
  fetchLiveExchangeRates,
  loadCachedRates,
  shouldRefreshRates,
} from '../lib/exchangeRates';

export function useExchangeRates(isOnline: boolean) {
  const [cache, setCache] = useState<ExchangeRatesCache>(() => loadCachedRates());
  const [refreshing, setRefreshing] = useState(false);
  const inFlightRef = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlightRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    inFlightRef.current = true;
    setRefreshing(true);
    try {
      const fresh = await fetchLiveExchangeRates();
      if (fresh) {
        setCache(fresh);
      }
    } finally {
      inFlightRef.current = false;
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!isOnline) return;
    if (shouldRefreshRates(cache)) {
      void refresh();
    }
  }, [isOnline, cache, refresh]);

  return {
    rates: cache.rates,
    updatedAt: cache.updatedAt,
    source: cache.source,
    refreshing,
    refresh,
  };
}
