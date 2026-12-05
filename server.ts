import dotenv from 'dotenv';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface VerifiedPlaceInput {
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number | null;
  userRatingCount?: number | null;
  category: string;
  googleMapsUri: string;
  priceLevel?: string | null;
  role: 'attraction' | 'restaurant' | 'hotel';
}

interface GenerateItineraryBody {
  destination: string;
  destinationLat?: number;
  destinationLng?: number;
  days: number;
  startDate?: string;
  budget: number;
  currency: 'INR' | 'USD' | 'EUR' | 'GBP' | 'JPY';
  travelers: number;
  travelStyle: string;
  interests: string[];
  verifiedPlaces?: VerifiedPlaceInput[];
}

interface PhotonFeature {
  properties?: {
    osm_type?: string;
    osm_id?: number;
    osm_key?: string;
    osm_value?: string;
    type?: string;
    name?: string;
    street?: string;
    housenumber?: string;
    locality?: string;
    district?: string;
    city?: string;
    county?: string;
    state?: string;
    country?: string;
  };
  geometry?: {
    coordinates?: [number, number];
  };
}

interface NominatimItem {
  place_id?: number;
  osm_type?: string;
  osm_id?: number;
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  class?: string;
  type?: string;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
};

const FETCH_HEADERS = {
  'User-Agent': 'TripGenie/1.0 (https://github.com/tripgenie)',
  Accept: 'application/json',
};

// 15-minute in-memory cache for discovered places to keep repeated queries instant
const placesDiscoveryCache = new Map<
  string,
  { timestamp: number; center: { lat: number; lng: number; name: string }; places: VerifiedPlaceInput[] }
>();
const CACHE_TTL_MS = 15 * 60 * 1000;

function sanitizeString(value: unknown, maxLen = 200): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function buildOpenStreetMapPlaceUrl(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lng.toFixed(6)}#map=16/${lat.toFixed(6)}/${lng.toFixed(6)}`;
}

function formatDateLabel(startDate: string | undefined, dayIndex: number): string | undefined {
  if (!startDate) return undefined;
  const parsed = new Date(`${startDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return undefined;
  parsed.setDate(parsed.getDate() + dayIndex);
  return parsed.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function formatPhotonAddress(props: NonNullable<PhotonFeature['properties']>): string {
  const parts = [
    props.street ? `${props.housenumber ? `${props.housenumber} ` : ''}${props.street}` : '',
    props.locality || props.district || '',
    props.city || props.county || '',
    props.state || '',
    props.country || '',
  ].filter(Boolean);
  return Array.from(new Set(parts)).join(', ');
}

function formatPhotonLabel(props: NonNullable<PhotonFeature['properties']>): string {
  const parts = [
    props.name || '',
    props.city || props.county || '',
    props.state || '',
    props.country || '',
  ].filter(Boolean);
  return Array.from(new Set(parts)).join(', ');
}

function formatOsmCategory(osmKey?: string, osmValue?: string, fallback = 'Place'): string {
  const raw = osmValue || osmKey || fallback;
  if (raw === 'yes') return fallback;
  return raw
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: FETCH_HEADERS, signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function searchPhotonAutocomplete(
  query: string,
  options: { lat?: number; lng?: number; regionsOnly?: boolean; limit?: number }
) {
  const url = new URL('https://photon.komoot.io/api/');
  url.searchParams.set('q', query);
  url.searchParams.set('limit', String(options.limit ?? 8));
  url.searchParams.set('lang', 'en');
  if (
    options.lat != null &&
    options.lng != null &&
    Number.isFinite(options.lat) &&
    Number.isFinite(options.lng)
  ) {
    url.searchParams.set('lat', String(options.lat));
    url.searchParams.set('lon', String(options.lng));
  }

  const data = await fetchJsonWithTimeout<{ features?: PhotonFeature[] }>(url.toString(), 4000);
  const features = data?.features ?? [];

  const regionTypes = new Set([
    'city',
    'town',
    'village',
    'state',
    'country',
    'county',
    'district',
    'locality',
    'island',
    'borough',
  ]);

  const mapped = features
    .map((f) => {
      const coords = f.geometry?.coordinates;
      const props = f.properties ?? {};
      if (!coords || coords.length < 2 || !props.name) return null;
      const lng = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const id = `osm-${props.osm_type || 'N'}-${props.osm_id || `${lat.toFixed(4)}-${lng.toFixed(4)}`}`;
      const label = formatPhotonLabel(props) || props.name;
      return {
        placeId: id,
        name: props.name,
        label,
        address: formatPhotonAddress(props) || label,
        lat,
        lng,
        type: props.type || '',
        category: formatOsmCategory(props.osm_key, props.osm_value, 'Destination'),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (options.regionsOnly) {
    const filtered = mapped.filter((m) => regionTypes.has(m.type));
    if (filtered.length > 0) return filtered.slice(0, 6);
  }

  if (mapped.length > 0) {
    return mapped.slice(0, 6);
  }

  // Nominatim fallback
  const nomUrl = new URL('https://nominatim.openstreetmap.org/search');
  nomUrl.searchParams.set('format', 'json');
  nomUrl.searchParams.set('q', query);
  nomUrl.searchParams.set('limit', '6');
  nomUrl.searchParams.set('accept-language', 'en');
  const nomData = await fetchJsonWithTimeout<NominatimItem[]>(nomUrl.toString(), 4500);
  return (nomData ?? [])
    .map((item) => {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || !item.display_name) return null;
      const shortName = item.name || item.display_name.split(',')[0].trim();
      return {
        placeId: `osm-nom-${item.place_id ?? `${lat.toFixed(4)}-${lng.toFixed(4)}`}`,
        name: shortName,
        label: item.display_name.split(',').slice(0, 3).join(',').trim(),
        address: item.display_name,
        lat,
        lng,
        type: item.type || '',
        category: formatOsmCategory(item.class, item.type, 'Place'),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

async function resolveDestinationCenterFree(
  destination: string
): Promise<{ lat: number; lng: number; name: string } | null> {
  const hits = await searchPhotonAutocomplete(destination, { regionsOnly: true, limit: 5 });
  if (hits.length > 0) {
    return { lat: hits[0].lat, lng: hits[0].lng, name: hits[0].label };
  }
  return null;
}

async function searchWikipediaLandmarks(
  lat: number,
  lng: number,
  destinationName: string
): Promise<VerifiedPlaceInput[]> {
  const url = new URL('https://en.wikipedia.org/w/api.php');
  url.searchParams.set('action', 'query');
  url.searchParams.set('list', 'geosearch');
  url.searchParams.set('gscoord', `${lat}|${lng}`);
  url.searchParams.set('gsradius', '10000');
  url.searchParams.set('gslimit', '25');
  url.searchParams.set('format', 'json');

  const data = await fetchJsonWithTimeout<{
    query?: {
      geosearch?: Array<{
        pageid: number;
        title: string;
        lat: number;
        lon: number;
        dist: number;
      }>;
    };
  }>(url.toString(), 4000);

  const ignoreTitlePattern =
    /\b(district|taluka|tehsil|constituency|division|municipality|municipal corporation|assembly|lok sabha|airport|railway station|list of)\b/i;

  const destShort = destinationName.split(',')[0].trim().toLowerCase();
  const items = data?.query?.geosearch ?? [];
  const results: VerifiedPlaceInput[] = [];

  for (const item of items) {
    const title = item.title?.trim();
    if (!title || ignoreTitlePattern.test(title)) continue;
    if (title.toLowerCase() === destShort) continue;
    if (!Number.isFinite(item.lat) || !Number.isFinite(item.lon)) continue;

    let category = 'Landmark & Sightseeing';
    if (/beach|bay|cove|island/i.test(title)) category = 'Beach & Coast';
    else if (/temple|church|basilica|shrine|mosque|cathedral|chapel/i.test(title)) category = 'Heritage Site';
    else if (/museum|gallery|palace|fort|castle|monument/i.test(title)) category = 'Museum & Heritage';
    else if (/park|garden|lake|waterfall|hill|viewpoint/i.test(title)) category = 'Nature & Park';
    else if (/market|bazaar|street|square|plaza/i.test(title)) category = 'Local Market';

    results.push({
      placeId: `wiki-${item.pageid}`,
      name: title,
      address: `${destinationName} (${(item.dist / 1000).toFixed(1)} km from center)`,
      lat: item.lat,
      lng: item.lon,
      rating: null,
      userRatingCount: null,
      category,
      googleMapsUri: buildOpenStreetMapPlaceUrl(item.lat, item.lon),
      priceLevel: null,
      role: 'attraction',
    });
  }

  return results.slice(0, 14);
}

async function searchPhotonPlacesInBox(
  query: string,
  center: { lat: number; lng: number },
  role: 'attraction' | 'restaurant' | 'hotel',
  fallbackCategory: string,
  limit: number
): Promise<VerifiedPlaceInput[]> {
  const delta = 0.25;
  const bbox = `${(center.lng - delta).toFixed(4)},${(center.lat - delta).toFixed(4)},${(
    center.lng + delta
  ).toFixed(4)},${(center.lat + delta).toFixed(4)}`;

  const url = new URL('https://photon.komoot.io/api/');
  url.searchParams.set('q', query);
  url.searchParams.set('lat', String(center.lat));
  url.searchParams.set('lon', String(center.lng));
  url.searchParams.set('bbox', bbox);
  url.searchParams.set('limit', String(limit));
  url.searchParams.set('lang', 'en');

  const data = await fetchJsonWithTimeout<{ features?: PhotonFeature[] }>(url.toString(), 4000);
  const genericNames = new Set([
    'hotel',
    'restaurant',
    'cafe',
    'resort',
    'beach',
    'park',
    'shop',
    'shops',
    'road',
    'street',
  ]);

  const out: VerifiedPlaceInput[] = [];
  for (const f of data?.features ?? []) {
    const props = f.properties ?? {};
    const coords = f.geometry?.coordinates;
    const name = props.name?.trim();
    if (!name || !coords || coords.length < 2) continue;
    if (genericNames.has(name.toLowerCase()) || name.length < 3) continue;
    if (props.osm_key === 'highway' || props.osm_key === 'boundary') continue;

    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const id = `osm-${props.osm_type || 'N'}-${props.osm_id || `${lat.toFixed(4)}-${lng.toFixed(4)}`}`;
    out.push({
      placeId: id,
      name,
      address: formatPhotonAddress(props) || `${props.city || props.state || ''}`.trim(),
      lat,
      lng,
      rating: null,
      userRatingCount: null,
      category: formatOsmCategory(props.osm_key, props.osm_value, fallbackCategory),
      googleMapsUri: buildOpenStreetMapPlaceUrl(lat, lng),
      priceLevel: null,
      role,
    });
  }
  return out;
}

async function searchNominatimPlaces(
  query: string,
  center: { lat: number; lng: number },
  role: 'attraction' | 'restaurant' | 'hotel',
  fallbackCategory: string,
  limit = 8
): Promise<VerifiedPlaceInput[]> {
  const delta = 0.28;
  const viewbox = `${(center.lng - delta).toFixed(4)},${(center.lat + delta).toFixed(4)},${(
    center.lng + delta
  ).toFixed(4)},${(center.lat - delta).toFixed(4)}`;

  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('format', 'json');
  url.searchParams.set('q', query);
  url.searchParams.set('viewbox', viewbox);
  url.searchParams.set('bounded', '1');
  url.searchParams.set('limit', String(limit));
  url.searchParams.set('accept-language', 'en');

  const data = await fetchJsonWithTimeout<NominatimItem[]>(url.toString(), 4500);
  const out: VerifiedPlaceInput[] = [];
  for (const item of data ?? []) {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    const name = item.name?.trim() || item.display_name?.split(',')[0]?.trim();
    if (!name || name.length < 3 || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    out.push({
      placeId: `osm-nom-${item.place_id ?? `${lat.toFixed(4)}-${lng.toFixed(4)}`}`,
      name,
      address: item.display_name ?? '',
      lat,
      lng,
      rating: null,
      userRatingCount: null,
      category: formatOsmCategory(item.class, item.type, fallbackCategory),
      googleMapsUri: buildOpenStreetMapPlaceUrl(lat, lng),
      priceLevel: null,
      role,
    });
  }
  return out;
}

async function discoverFreePlaces(
  destination: string,
  latInput: number | undefined,
  lngInput: number | undefined,
  interests: string[],
  travelStyle: string
): Promise<{ center: { lat: number; lng: number; name: string }; places: VerifiedPlaceInput[] }> {
  const primaryInterest = interests[0] ? interests[0].split('&')[0].trim() : 'sightseeing';
  const cacheKey = `${destination.toLowerCase()}::${primaryInterest.toLowerCase()}::${travelStyle.toLowerCase()}`;
  const cached = placesDiscoveryCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return { center: cached.center, places: cached.places };
  }

  let center: { lat: number; lng: number; name: string } | null =
    latInput != null && lngInput != null && Number.isFinite(latInput) && Number.isFinite(lngInput)
      ? { lat: latInput, lng: lngInput, name: destination }
      : null;

  if (!center) {
    center = await resolveDestinationCenterFree(destination);
  }

  if (!center) {
    throw new Error(
      `Could not find "${destination}" on OpenStreetMap. Try selecting a city from the autocomplete suggestions.`
    );
  }

  const hotelQuery =
    travelStyle === 'Luxury'
      ? 'resort'
      : travelStyle === 'Budget-friendly'
        ? 'hostel'
        : 'hotel';

  const interestKeyword =
    primaryInterest.toLowerCase().includes('beach')
      ? 'beach'
      : primaryInterest.toLowerCase().includes('nature')
        ? 'park'
        : primaryInterest.toLowerCase().includes('culture')
          ? 'museum'
          : primaryInterest.toLowerCase().includes('shopping')
            ? 'market'
            : 'attraction';

  const [wikiRes, interestPhotonRes, foodPhotonRes, cafePhotonRes, hotelPhotonRes] =
    await Promise.allSettled([
      searchWikipediaLandmarks(center.lat, center.lng, center.name),
      searchPhotonPlacesInBox(interestKeyword, center, 'attraction', 'Attraction', 10),
      searchPhotonPlacesInBox('restaurant', center, 'restaurant', 'Restaurant', 10),
      searchPhotonPlacesInBox('cafe', center, 'restaurant', 'Cafe', 6),
      searchPhotonPlacesInBox(hotelQuery, center, 'hotel', 'Hotel', 6),
    ]);

  const combined: VerifiedPlaceInput[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();

  const pushUnique = (list: VerifiedPlaceInput[]) => {
    for (const p of list) {
      const nameKey = p.name.trim().toLowerCase();
      if (seenIds.has(p.placeId) || seenNames.has(nameKey)) continue;
      seenIds.add(p.placeId);
      seenNames.add(nameKey);
      combined.push(p);
    }
  };

  for (const r of [wikiRes, interestPhotonRes, foodPhotonRes, cafePhotonRes, hotelPhotonRes]) {
    if (r.status === 'fulfilled') {
      pushUnique(r.value);
    }
  }

  // Nominatim fallback if attractions or restaurants are sparse
  if (combined.filter((p) => p.role === 'attraction').length < 4) {
    const fallbackAttractions = await searchNominatimPlaces(
      `attraction in ${destination}`,
      center,
      'attraction',
      'Attraction',
      8
    );
    pushUnique(fallbackAttractions);
  }
  if (combined.filter((p) => p.role === 'restaurant').length < 3) {
    const fallbackFood = await searchNominatimPlaces(
      `restaurant in ${destination}`,
      center,
      'restaurant',
      'Restaurant',
      6
    );
    pushUnique(fallbackFood);
  }
  if (combined.filter((p) => p.role === 'hotel').length < 2) {
    const fallbackHotels = await searchNominatimPlaces(
      `hotel in ${destination}`,
      center,
      'hotel',
      'Hotel',
      4
    );
    pushUnique(fallbackHotels);
  }

  if (combined.length > 0) {
    placesDiscoveryCache.set(cacheKey, {
      timestamp: Date.now(),
      center,
      places: combined,
    });
  }

  return { center, places: combined };
}

function parseModelJson<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const unfenced = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(unfenced) as T;
}

function haversineMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function wmoCodeToCondition(code: number | undefined): string {
  if (code == null) return 'Clear';
  if (code === 0) return 'Clear sky';
  if (code === 1 || code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Foggy';
  if (code >= 51 && code <= 57) return 'Light drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code >= 85 && code <= 86) return 'Snow showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Partly cloudy';
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Free OpenStreetMap Photon/Nominatim autocomplete (no API key needed)
  app.get('/api/places/autocomplete', async (req: Request, res: Response) => {
    const q = sanitizeString(req.query.q, 120);
    if (q.length < 2) {
      return res.json({ suggestions: [] });
    }
    const lat = req.query.lat != null ? Number(req.query.lat) : undefined;
    const lng = req.query.lng != null ? Number(req.query.lng) : undefined;
    const regionsOnly = req.query.regionsOnly === 'true';

    try {
      const suggestions = await searchPhotonAutocomplete(q, {
        lat: Number.isFinite(lat) ? lat : undefined,
        lng: Number.isFinite(lng) ? lng : undefined,
        regionsOnly,
      });
      return res.json({ suggestions });
    } catch {
      return res.json({ suggestions: [] });
    }
  });

  // Free OpenStreetMap + Wikipedia place discovery (no API key needed)
  app.get('/api/places/discover', async (req: Request, res: Response) => {
    const destination = sanitizeString(req.query.destination, 120);
    if (!destination) {
      return res.status(400).json({ error: 'Destination is required.' });
    }
    const lat = req.query.lat != null ? Number(req.query.lat) : undefined;
    const lng = req.query.lng != null ? Number(req.query.lng) : undefined;
    const interestsRaw = sanitizeString(req.query.interests, 200);
    const interests = interestsRaw
      ? interestsRaw.split(',').map((s) => s.trim()).filter(Boolean)
      : ['Sightseeing'];
    const travelStyle = sanitizeString(req.query.style, 60) || 'Budget-friendly';

    try {
      const result = await discoverFreePlaces(destination, lat, lng, interests, travelStyle);
      return res.json(result);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to discover places.';
      return res.status(400).json({ error: msg });
    }
  });

  // Free OSRM route geometry & distance/time calculation (no API key needed)
  app.get('/api/route', async (req: Request, res: Response) => {
    const rawCoords = sanitizeString(req.query.coords, 1200);
    const mode = sanitizeString(req.query.mode, 20).toUpperCase() || 'DRIVING';
    if (!rawCoords) {
      return res.status(400).json({ error: 'coords parameter is required.' });
    }

    const pairs = rawCoords
      .split(';')
      .map((pair) => {
        const [lngStr, latStr] = pair.split(',');
        const lng = Number(lngStr);
        const lat = Number(latStr);
        return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
      })
      .filter((p): p is { lat: number; lng: number } => p !== null);

    if (pairs.length < 2) {
      return res.status(400).json({ error: 'At least two valid coordinates are required.' });
    }

    const profile = mode === 'WALKING' ? 'foot' : 'driving';
    const osrmCoords = pairs.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
    const osrmUrl = `https://router.project-osrm.org/route/v1/${profile}/${osrmCoords}?overview=full&geometries=geojson`;

    const osrmRes = await fetchJsonWithTimeout<{
      code?: string;
      routes?: Array<{
        distance?: number;
        duration?: number;
        geometry?: { coordinates?: [number, number][] };
      }>;
    }>(osrmUrl, 4500);

    const route = osrmRes?.routes?.[0];
    if (osrmRes?.code === 'Ok' && route && route.geometry?.coordinates?.length) {
      const pathLatLng = route.geometry.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]);
      const baseDurationSec = Number(route.duration) || 60;
      // Approximate slightly slower speed for public transit compared to driving
      const adjustedDurationSec = mode === 'TRANSIT' ? baseDurationSec * 1.35 : baseDurationSec;
      return res.json({
        distanceMeters: Math.round(Number(route.distance) || 0),
        durationMillis: Math.round(adjustedDurationSec * 1000),
        path: pathLatLng,
      });
    }

    // Graceful Haversine fallback if OSRM cannot route across water/islands
    let totalMeters = 0;
    for (let i = 1; i < pairs.length; i++) {
      totalMeters += haversineMeters(pairs[i - 1], pairs[i]);
    }
    const speedMps = mode === 'WALKING' ? 1.35 : mode === 'TRANSIT' ? 6.5 : 9.5;
    return res.json({
      distanceMeters: Math.round(totalMeters),
      durationMillis: Math.round((totalMeters / speedMps) * 1000),
      path: pairs.map((p) => [p.lat, p.lng] as [number, number]),
    });
  });

  app.post('/api/itinerary/generate', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error:
            'GEMINI_API_KEY is missing. Add your free Google AI Studio key to .env (GEMINI_API_KEY) and restart the server.',
        });
      }

      const body = req.body as Partial<GenerateItineraryBody>;
      const destination = sanitizeString(body.destination, 120);
      let destinationLat = body.destinationLat != null ? Number(body.destinationLat) : NaN;
      let destinationLng = body.destinationLng != null ? Number(body.destinationLng) : NaN;
      const days = Math.min(10, Math.max(1, Math.round(Number(body.days) || 3)));
      const budget = Math.max(1, Number(body.budget) || 10000);
      const currency =
        body.currency && body.currency in CURRENCY_SYMBOLS ? body.currency : 'INR';
      const travelers = Math.min(20, Math.max(1, Math.round(Number(body.travelers) || 2)));
      const travelStyle = sanitizeString(body.travelStyle, 60) || 'Budget-friendly';
      const startDate = sanitizeString(body.startDate, 20) || undefined;
      const interests = Array.isArray(body.interests)
        ? body.interests.map((item) => sanitizeString(item, 40)).filter(Boolean).slice(0, 10)
        : ['Sightseeing', 'Food & Dining'];

      if (!destination) {
        return res.status(400).json({ error: 'Please enter a valid destination.' });
      }

      const rawVerified = Array.isArray(body.verifiedPlaces) ? body.verifiedPlaces : [];
      let verifiedPlaces: VerifiedPlaceInput[] = rawVerified
        .filter(
          (p): p is VerifiedPlaceInput =>
            Boolean(p) &&
            typeof p.placeId === 'string' &&
            typeof p.name === 'string' &&
            Number.isFinite(Number(p.lat)) &&
            Number.isFinite(Number(p.lng))
        )
        .slice(0, 30);

      if (verifiedPlaces.length === 0) {
        const discovered = await discoverFreePlaces(
          destination,
          Number.isFinite(destinationLat) ? destinationLat : undefined,
          Number.isFinite(destinationLng) ? destinationLng : undefined,
          interests,
          travelStyle
        );
        verifiedPlaces = discovered.places;
        if (!Number.isFinite(destinationLat) || !Number.isFinite(destinationLng)) {
          destinationLat = discovered.center.lat;
          destinationLng = discovered.center.lng;
        }
      }

      if (verifiedPlaces.length === 0) {
        return res.status(400).json({
          error: `No real places found for "${destination}". Please pick a city from the suggestions or try a nearby destination.`,
        });
      }

      if (!Number.isFinite(destinationLat) || !Number.isFinite(destinationLng)) {
        destinationLat = Number(verifiedPlaces[0].lat);
        destinationLng = Number(verifiedPlaces[0].lng);
      }

      const placeById = new Map<string, VerifiedPlaceInput>();
      const placeByName = new Map<string, VerifiedPlaceInput>();

      for (const place of verifiedPlaces) {
        placeById.set(place.placeId, place);
        placeByName.set(place.name.trim().toLowerCase(), place);
      }

      const resolveVerifiedPlace = (idOrName: string): VerifiedPlaceInput | undefined => {
        const cleaned = idOrName.trim();
        return placeById.get(cleaned) ?? placeByName.get(cleaned.toLowerCase());
      };

      const attractionAndFoodCatalog = verifiedPlaces
        .filter((p) => p.role !== 'hotel')
        .slice(0, 22)
        .map((p) => ({
          placeId: p.placeId,
          name: p.name,
          category: p.category,
          role: p.role,
        }));

      const hotelCatalog = verifiedPlaces
        .filter((p) => p.role === 'hotel')
        .slice(0, 4)
        .map((p) => ({
          placeId: p.placeId,
          name: p.name,
        }));

      const symbol = CURRENCY_SYMBOLS[currency];

      const systemInstruction = `You are TripGenie, a fast, practical travel planner creating realistic day-by-day travel itineraries.
STRICT RULES:
1. Select itinerary stops ONLY from verifiedPlaces using their exact "placeId". Never invent placeIds.
2. Select 1 to 3 hotels ONLY from verifiedHotels using their exact "placeId" (or return [] if verifiedHotels is empty).
3. Create exactly ${days} days with 3 to 4 well-paced stops per day (attractions + meals), avoiding duplicate placeIds when possible.
4. Keep total budgetBreakdown (accommodation + food + transport + activities) between 85% and 100% of ${symbol}${budget} (${currency}) for ${travelers} traveler(s) (${travelStyle}), and ensure stop estimatedCost values fit into food, transport, and activities.
5. Be concise for fast output: 1 short sentence per description/summary/whyItFits (<=16 words), short travelTip (<=10 words), 4 short packing items, no emojis.`;

      const prompt = JSON.stringify({
        tripRequest: {
          destination,
          days,
          budget,
          currency,
          travelers,
          travelStyle,
          interests,
        },
        verifiedPlaces: attractionAndFoodCatalog,
        verifiedHotels: hotelCatalog,
      });

      const responseConfig = {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            tripTitle: { type: Type.STRING },
            overview: { type: Type.STRING },
            localTransportGuide: { type: Type.STRING },
            bestTimeTip: { type: Type.STRING },
            packingChecklist: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            budgetBreakdown: {
              type: Type.OBJECT,
              properties: {
                accommodation: { type: Type.NUMBER },
                food: { type: Type.NUMBER },
                transport: { type: Type.NUMBER },
                activities: { type: Type.NUMBER },
              },
              required: ['accommodation', 'food', 'transport', 'activities'],
            },
            hotels: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  placeId: { type: Type.STRING },
                  estimatedNightlyRate: { type: Type.NUMBER },
                  whyItFits: { type: Type.STRING },
                },
                required: ['placeId', 'estimatedNightlyRate', 'whyItFits'],
              },
            },
            days: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  dayNumber: { type: Type.INTEGER },
                  theme: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  stops: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        placeId: { type: Type.STRING },
                        startTime: { type: Type.STRING },
                        endTime: { type: Type.STRING },
                        durationMinutes: { type: Type.INTEGER },
                        category: { type: Type.STRING },
                        description: { type: Type.STRING },
                        travelTip: { type: Type.STRING },
                        estimatedCost: { type: Type.NUMBER },
                        costCategory: { type: Type.STRING },
                        transportToNext: { type: Type.STRING },
                      },
                      required: [
                        'placeId',
                        'startTime',
                        'endTime',
                        'durationMinutes',
                        'category',
                        'description',
                        'travelTip',
                        'estimatedCost',
                        'costCategory',
                      ],
                    },
                  },
                },
                required: ['dayNumber', 'theme', 'summary', 'stops'],
              },
            },
          },
          required: [
            'tripTitle',
            'overview',
            'localTransportGuide',
            'bestTimeTip',
            'packingChecklist',
            'budgetBreakdown',
            'hotels',
            'days',
          ],
        },
      };

      let response;
      try {
        response = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: prompt,
          config: responseConfig,
        });
      } catch (primaryErr: unknown) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        if (msg.includes('NOT_FOUND') || msg.includes('404')) {
          response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: prompt,
            config: {
              ...responseConfig,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });
        } else {
          throw primaryErr;
        }
      }

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({ error: 'Empty response from AI itinerary generator.' });
      }

      const parsed = parseModelJson<{
        tripTitle?: string;
        overview?: string;
        localTransportGuide?: string;
        bestTimeTip?: string;
        packingChecklist?: string[];
        budgetBreakdown?: {
          accommodation?: number;
          food?: number;
          transport?: number;
          activities?: number;
        };
        hotels?: Array<{
          placeId: string;
          estimatedNightlyRate: number;
          whyItFits: string;
        }>;
        days?: Array<{
          dayNumber: number;
          theme: string;
          summary: string;
          stops: Array<{
            placeId: string;
            startTime: string;
            endTime: string;
            durationMinutes: number;
            category: string;
            description: string;
            travelTip: string;
            estimatedCost: number;
            costCategory: string;
            transportToNext?: string;
          }>;
        }>;
      }>(rawText);

      const validCostCategory = (val: string): 'accommodation' | 'food' | 'transport' | 'activities' => {
        if (val === 'accommodation' || val === 'food' || val === 'transport' || val === 'activities') {
          return val;
        }
        return 'activities';
      };

      const mergedDays = (parsed.days ?? []).slice(0, days).map((day, idx) => {
        const dayNum = idx + 1;
        const mergedStops = (day.stops ?? [])
          .map((stop, stopIdx) => {
            const verified = resolveVerifiedPlace(stop.placeId);
            if (!verified) return null;
            return {
              id: `day-${dayNum}-stop-${stopIdx}-${verified.placeId}`,
              placeId: verified.placeId,
              name: verified.name,
              address: verified.address,
              lat: Number(verified.lat),
              lng: Number(verified.lng),
              rating: verified.rating ?? null,
              userRatingCount: verified.userRatingCount ?? null,
              googleMapsUri:
                verified.googleMapsUri || buildOpenStreetMapPlaceUrl(Number(verified.lat), Number(verified.lng)),
              startTime: sanitizeString(stop.startTime, 20) || '09:00 AM',
              endTime: sanitizeString(stop.endTime, 20) || '11:00 AM',
              durationMinutes: Math.max(15, Math.min(480, Math.round(Number(stop.durationMinutes) || 90))),
              category: sanitizeString(stop.category, 40) || verified.category || 'Sightseeing',
              description: sanitizeString(stop.description, 400),
              travelTip: sanitizeString(stop.travelTip, 260),
              estimatedCost: Math.max(0, Math.round(Number(stop.estimatedCost) || 0)),
              costCategory: validCostCategory(stop.costCategory),
              transportToNext: stop.transportToNext ? sanitizeString(stop.transportToNext, 120) : undefined,
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);

        return {
          dayNumber: dayNum,
          dateLabel: formatDateLabel(startDate, idx),
          theme: sanitizeString(day.theme, 100) || `Day ${dayNum} Exploration`,
          summary: sanitizeString(day.summary, 280),
          stops: mergedStops,
        };
      });

      if (mergedDays.length === 0 || mergedDays.every((d) => d.stops.length === 0)) {
        return res.status(502).json({
          error: 'Could not match generated stops to discovered places. Please try generating again.',
        });
      }

      const mergedHotels = (parsed.hotels ?? [])
        .map((hotel) => {
          const verified = resolveVerifiedPlace(hotel.placeId);
          if (!verified) return null;
          return {
            placeId: verified.placeId,
            name: verified.name,
            address: verified.address,
            lat: Number(verified.lat),
            lng: Number(verified.lng),
            rating: verified.rating ?? null,
            userRatingCount: verified.userRatingCount ?? null,
            googleMapsUri:
              verified.googleMapsUri || buildOpenStreetMapPlaceUrl(Number(verified.lat), Number(verified.lng)),
            estimatedNightlyRate: Math.max(0, Math.round(Number(hotel.estimatedNightlyRate) || 0)),
            whyItFits: sanitizeString(hotel.whyItFits, 220),
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      const stopCategoryTotals = {
        accommodation: 0,
        food: 0,
        transport: 0,
        activities: 0,
      };
      for (const day of mergedDays) {
        for (const stop of day.stops) {
          stopCategoryTotals[stop.costCategory] += stop.estimatedCost;
        }
      }

      const budgetBreakdown = {
        accommodation: Math.max(0, Math.round(Number(parsed.budgetBreakdown?.accommodation) || 0)),
        food: Math.max(stopCategoryTotals.food, Math.round(Number(parsed.budgetBreakdown?.food) || 0)),
        transport: Math.max(stopCategoryTotals.transport, Math.round(Number(parsed.budgetBreakdown?.transport) || 0)),
        activities: Math.max(stopCategoryTotals.activities, Math.round(Number(parsed.budgetBreakdown?.activities) || 0)),
      };

      return res.json({
        id: `trip-${Date.now()}`,
        createdAt: new Date().toISOString(),
        input: {
          destination,
          destinationLat,
          destinationLng,
          days,
          startDate,
          budget,
          currency,
          travelers,
          travelStyle,
          interests,
        },
        tripTitle: sanitizeString(parsed.tripTitle, 140) || `${days}-Day ${destination} Itinerary`,
        overview: sanitizeString(parsed.overview, 500),
        localTransportGuide: sanitizeString(parsed.localTransportGuide, 350),
        bestTimeTip: sanitizeString(parsed.bestTimeTip, 260),
        packingChecklist: Array.isArray(parsed.packingChecklist)
          ? parsed.packingChecklist.map((i) => sanitizeString(i, 100)).filter(Boolean).slice(0, 6)
          : [],
        days: mergedDays,
        hotels: mergedHotels,
        budgetBreakdown,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate itinerary.';
      console.error('Itinerary generation error:', err);
      const status =
        message.includes('RESOURCE_EXHAUSTED') || message.includes('429')
          ? 429
          : message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')
            ? 403
            : 500;
      return res.status(status).json({ error: message });
    }
  });

  // Free Open-Meteo weather forecast (no API key needed)
  app.get('/api/weather', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const days = Math.min(7, Math.max(1, Math.round(Number(req.query.days) || 5)));

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ available: false, error: 'Invalid coordinates.' });
    }

    try {
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.searchParams.set('latitude', String(lat));
      url.searchParams.set('longitude', String(lng));
      url.searchParams.set(
        'daily',
        'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
      );
      url.searchParams.set('timezone', 'auto');
      url.searchParams.set('forecast_days', String(days));

      const data = await fetchJsonWithTimeout<{
        daily?: {
          time?: string[];
          weather_code?: number[];
          temperature_2m_max?: number[];
          temperature_2m_min?: number[];
          precipitation_probability_max?: number[];
        };
      }>(url.toString(), 4000);

      const times = data?.daily?.time ?? [];
      const forecast = times.map((dateIso, idx) => {
        const parsed = new Date(`${dateIso}T00:00:00`);
        const dateStr = Number.isNaN(parsed.getTime())
          ? dateIso
          : parsed.toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            });
        return {
          date: dateStr,
          conditionText: wmoCodeToCondition(data?.daily?.weather_code?.[idx]),
          maxTempC: data?.daily?.temperature_2m_max?.[idx],
          minTempC: data?.daily?.temperature_2m_min?.[idx],
          precipChance: data?.daily?.precipitation_probability_max?.[idx],
        };
      });

      return res.json({ available: forecast.length > 0, days: forecast });
    } catch {
      return res.json({ available: false, days: [] });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TripGenie server listening on http://localhost:${PORT}`);
  });
}

void createApp();
