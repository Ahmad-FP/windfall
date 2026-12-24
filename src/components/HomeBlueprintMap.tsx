import { useEffect, useRef } from "react";
import L from "leaflet";
import { MapPin } from "lucide-react";
import type { LocationInput } from "../../convex/lib/types";
import { reverseGeocode } from "../lib/geocode";

export interface HomeBlueprintMapProps {
  location: LocationInput;
  onPinSelect: (loc: LocationInput) => void;
}

const DEFAULT_CENTER: [number, number] = [30.2672, -97.7431];

const TILE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}";
const TILE_ATTRIBUTION = "Tiles &copy; Esri";

function createUserPinIcon(): L.DivIcon {
  return L.divIcon({
    className: "wf-pin-wrapper",
    html: '<div class="wf-pin-user" aria-hidden="true"></div>',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

export function HomeBlueprintMap({
  location,
  onPinSelect,
}: HomeBlueprintMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onPinSelectRef = useRef(onPinSelect);
  const seqRef = useRef(0);
  onPinSelectRef.current = onPinSelect;

  const hasCoords =
    typeof location.lat === "number" &&
    Number.isFinite(location.lat) &&
    typeof location.lng === "number" &&
    Number.isFinite(location.lng);

  useEffect(() => {
    if (!containerRef.current) return;

    const start: [number, number] = hasCoords
      ? [location.lat as number, location.lng as number]
      : DEFAULT_CENTER;

    const map = L.map(containerRef.current, {
      center: start,
      zoom: 12,
      zoomControl: false,
      scrollWheelZoom: false,
    });

    L.control.zoom({ position: "bottomright" }).addTo(map);

    L.tileLayer(TILE_URL, {
      attribution: TILE_ATTRIBUTION,
      maxZoom: 18,
    }).addTo(map);

    const marker = L.marker(start, {
      draggable: true,
      icon: createUserPinIcon(),
    }).addTo(map);

    const pickCoords = (lat: number, lng: number) => {
      const seq = ++seqRef.current;
      const fixedLat = Number(lat.toFixed(6));
      const fixedLng = Number(lng.toFixed(6));
      onPinSelectRef.current({
        label: `${fixedLat.toFixed(3)}, ${fixedLng.toFixed(3)}`,
        lat: fixedLat,
        lng: fixedLng,
        source: "pin",
      });
      void reverseGeocode(fixedLat, fixedLng).then((resolved) => {
        if (seq === seqRef.current) {
          onPinSelectRef.current({
            label: resolved,
            lat: fixedLat,
            lng: fixedLng,
            source: "pin",
          });
        }
      });
    };

    map.on("click", (ev: L.LeafletMouseEvent) => {
      marker.setLatLng(ev.latlng);
      pickCoords(ev.latlng.lat, ev.latlng.lng);
    });

    marker.on("dragend", () => {
      const pos = marker.getLatLng();
      pickCoords(pos.lat, pos.lng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    const timer = window.setTimeout(() => map.invalidateSize(), 80);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker || !hasCoords) return;
    const target: [number, number] = [
      location.lat as number,
      location.lng as number,
    ];
    marker.setLatLng(target);
    map.panTo(target, { animate: true });
  }, [hasCoords, location.lat, location.lng]);

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />
      <div className="pointer-events-none absolute right-3 top-3 z-[400] inline-flex items-center gap-1.5 rounded-[8px] border border-[#171715]/12 bg-[#FFFFFF]/95 px-2.5 py-1.5 text-[12px] font-medium text-[#171715] shadow-[0_2px_8px_rgba(23,23,21,0.08)]">
        <MapPin className="h-3.5 w-3.5 text-[#0E6245]" aria-hidden="true" />
        <span>
          {hasCoords && location.label
            ? location.label
            : "Click map to drop pin"}
        </span>
      </div>
    </div>
  );
}
