interface NominatimAddress {
  neighbourhood?: string;
  suburb?: string;
  quarter?: string;
  hamlet?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  county?: string;
  state?: string;
  state_code?: string;
  country?: string;
  country_code?: string;
}

interface NominatimResponse {
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: NominatimAddress;
}

function formatCoordsFallback(lat: number, lng: number): string {
  return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}

function formatNominatimAddress(
  address?: NominatimAddress,
  displayName?: string
): string | null {
  if (address) {
    const neighborhood =
      address.neighbourhood ||
      address.suburb ||
      address.quarter ||
      address.hamlet;
    const city =
      address.city ||
      address.town ||
      address.village ||
      address.municipality ||
      address.county;
    const state = address.state_code || address.state;
    const country = address.country;

    const parts: string[] = [];
    const pushUnique = (value?: string) => {
      if (!value) return;
      const trimmed = value.trim();
      if (!trimmed) return;
      if (
        !parts.some((existing) => existing.toLowerCase() === trimmed.toLowerCase())
      ) {
        parts.push(trimmed);
      }
    };

    if (state) {
      pushUnique(neighborhood);
      pushUnique(city);
      pushUnique(state);
    } else {
      pushUnique(city || neighborhood);
      pushUnique(country);
    }

    if (parts.length > 0) {
      return parts.join(", ");
    }
  }

  if (displayName) {
    const compact = displayName
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3)
      .join(", ");
    if (compact) return compact;
  }

  return null;
}

export async function reverseGeocode(
  lat: number,
  lng: number
): Promise<string> {
  const fallback = formatCoordsFallback(lat, lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return fallback;
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=14&addressdetails=1`;
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
      },
    });

    if (!response.ok) return fallback;
    const data = (await response.json()) as NominatimResponse;
    return formatNominatimAddress(data.address, data.display_name) ?? fallback;
  } catch {
    return fallback;
  }
}

export async function forwardGeocode(
  query: string
): Promise<{ label: string; lat: number; lng: number } | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&q=${encodeURIComponent(trimmed)}`;
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
      },
    });

    if (!response.ok) return null;
    const results = (await response.json()) as NominatimResponse[];
    const first = results[0];
    if (!first || !first.lat || !first.lon) return null;

    const lat = Number(first.lat);
    const lng = Number(first.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

    const label =
      formatNominatimAddress(first.address, first.display_name) ??
      formatCoordsFallback(lat, lng);

    return { label, lat, lng };
  } catch {
    return null;
  }
}

export async function getBrowserLocation(): Promise<{
  lat: number;
  lng: number;
  label: string;
}> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    throw new Error(
      "Location access is not supported in this browser. Type your city or drop a pin on the map."
    );
  }

  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 10000,
      maximumAge: 60000,
    });
  }).catch((err: GeolocationPositionError) => {
    if (err && typeof err.code === "number") {
      if (err.code === err.PERMISSION_DENIED) {
        throw new Error(
          "Location permission was denied. Type your city or drop a pin on the map."
        );
      }
      if (err.code === err.TIMEOUT) {
        throw new Error(
          "Location request timed out. Try again or drop a pin on the map."
        );
      }
      if (err.code === err.POSITION_UNAVAILABLE) {
        throw new Error(
          "Your location is currently unavailable. Type your city or drop a pin on the map."
        );
      }
    }
    throw new Error(
      "Could not read your location. Type your city or drop a pin on the map."
    );
  });

  const lat = position.coords.latitude;
  const lng = position.coords.longitude;
  const label = await reverseGeocode(lat, lng);
  return { lat, lng, label };
}
