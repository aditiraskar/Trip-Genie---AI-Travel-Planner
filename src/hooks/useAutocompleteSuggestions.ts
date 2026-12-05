import { useCallback, useEffect, useRef, useState } from 'react';

export interface PlaceSuggestion {
  placeId: string;
  name: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
  category: string;
}

export interface AutocompleteOptions {
  regionsOnly?: boolean;
  lat?: number;
  lng?: number;
}

export function useAutocompleteSuggestions(
  inputString: string,
  options: AutocompleteOptions = {}
) {
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const trimmed = inputString.trim();
  const regionsOnly = Boolean(options.regionsOnly);
  const biasLat = options.lat;
  const biasLng = options.lng;

  useEffect(() => {
    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions((prev) => (prev.length > 0 ? [] : prev));
      setIsLoading(false);
      return;
    }

    const requestKey = `${trimmed}::${regionsOnly}::${biasLat ?? ''}::${biasLng ?? ''}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    const controller = new AbortController();
    let cancelled = false;

    const timerId = window.setTimeout(async () => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;
      setIsLoading(true);

      try {
        const params = new URLSearchParams({
          q: trimmed,
          regionsOnly: String(regionsOnly),
        });
        if (biasLat != null && biasLng != null) {
          params.set('lat', String(biasLat));
          params.set('lng', String(biasLng));
        }
        const res = await fetch(`/api/places/autocomplete?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('Autocomplete failed');
        const data = (await res.json()) as { suggestions?: PlaceSuggestion[] };
        if (!cancelled) {
          setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
        }
      } catch {
        if (!cancelled) {
          setSuggestions([]);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }, 260);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timerId);
    };
  }, [trimmed, regionsOnly, biasLat, biasLng]);

  const resetSession = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setSuggestions([]);
    setIsLoading(false);
  }, []);

  return {
    suggestions,
    isLoading,
    resetSession,
  };
}
