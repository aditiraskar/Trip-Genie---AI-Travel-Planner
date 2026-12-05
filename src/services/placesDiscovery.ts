import { VerifiedPlace } from '../types/trip';

export async function discoverFreePlacesForDestination(
  destination: string,
  coords: { lat?: number; lng?: number },
  interests: string[],
  travelStyle: string
): Promise<{
  center: { lat: number; lng: number; name: string };
  places: VerifiedPlace[];
}> {
  const params = new URLSearchParams({
    destination,
    interests: interests.join(','),
    style: travelStyle,
  });
  if (coords.lat != null && coords.lng != null) {
    params.set('lat', String(coords.lat));
    params.set('lng', String(coords.lng));
  }

  const res = await fetch(`/api/places/discover?${params.toString()}`);
  const payload = (await res.json()) as {
    center?: { lat: number; lng: number; name: string };
    places?: VerifiedPlace[];
    error?: string;
  };

  if (!res.ok || !payload.center || !Array.isArray(payload.places)) {
    throw new Error(payload.error || 'Could not discover places for this destination.');
  }

  return {
    center: payload.center,
    places: payload.places,
  };
}
