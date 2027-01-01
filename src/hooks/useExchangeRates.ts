import {useCallback, useEffect, useState} from 'react';
import {
  type ExchangeRatesCache,
  fetchLiveExchangeRates,
  loadCachedRates,
  shouldRefreshRates,
} from '../lib/exchangeRates';

export function useExchangeRates(isOnline: boolean) {
  const [cache, setCache] = useState<ExchangeRatesCache>(() => loadCachedRates());
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    setRefreshing(true);
    const fresh = await fetchLiveExchangeRates();
    if (fresh) {
      setCache(fresh);
    }
    setRefreshing(false);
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
