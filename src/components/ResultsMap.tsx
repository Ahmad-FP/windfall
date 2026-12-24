import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import type { LocationInput, VerifiedOption } from "../../convex/lib/types";
import { formatMoney, getEffectivePrice } from "../lib/format";

export interface ResultsMapProps {
  userLocation: LocationInput;
  options: VerifiedOption[];
  selectedOptionId?: string | null;
  onSelectOption?: (id: string) => void;
  className?: string;
}

const TILE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}";
const TILE_ATTRIBUTION = "Tiles &copy; Esri";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function createNumberedPinIcon(
  rank: number,
  option: VerifiedOption,
  selected: boolean
): L.DivIcon {
  const isPriced = option.priceStatus === "verified_price";
  const classes = [
    "wf-pin-num",
    isPriced ? "wf-pin-num--priced" : "",
    selected ? "wf-pin-num--selected" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return L.divIcon({
    className: "wf-pin-wrapper",
    html: `<div class="${classes}">${rank}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

function createUserPinIcon(): L.DivIcon {
  return L.divIcon({
    className: "wf-pin-wrapper",
    html: '<div class="wf-pin-user" aria-hidden="true"></div>',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -12],
  });
}

function buildOptionPopupHtml(rank: number, option: VerifiedOption): string {
  const name = escapeHtml(option.name);
  const { headlinePrice } = getEffectivePrice(option);
  const priceLine =
    typeof headlinePrice === "number"
      ? `<div style="margin-top:3px;font-weight:600;font-size:13px;color:#0E6245;">${formatMoney(headlinePrice)}</div>`
      : "";
  const ratingLine =
    typeof option.rating === "number"
      ? `<div style="margin-top:2px;font-size:12px;color:#5F5F5A;">${option.rating.toFixed(1)}${
          typeof option.reviewCount === "number"
            ? ` (${option.reviewCount.toLocaleString("en-US")})`
            : ""
        }</div>`
      : "";

  return `<div style="min-width:140px;font-size:13px;line-height:1.35;"><div style="font-weight:600;color:#171715;">${rank}. ${name}</div>${priceLine}${ratingLine}</div>`;
}

export function ResultsMap({
  userLocation,
  options,
  selectedOptionId,
  onSelectOption,
  className = "h-[260px] w-full lg:h-full",
}: ResultsMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const markersByIdRef = useRef<Map<string, L.Marker>>(new Map());
  const onSelectRef = useRef(onSelectOption);
  onSelectRef.current = onSelectOption;

  const hasUserCoords =
    typeof userLocation.lat === "number" &&
    Number.isFinite(userLocation.lat) &&
    typeof userLocation.lng === "number" &&
    Number.isFinite(userLocation.lng);

  const mappableOptions = useMemo(
    () =>
      options
        .map((opt, idx) => ({ option: opt, rank: idx + 1 }))
        .filter(
          (
            entry
          ): entry is {
            option: VerifiedOption & { lat: number; lng: number };
            rank: number;
          } =>
            typeof entry.option.lat === "number" &&
            Number.isFinite(entry.option.lat) &&
            typeof entry.option.lng === "number" &&
            Number.isFinite(entry.option.lng)
        ),
    [options]
  );

  const hasPins = mappableOptions.length > 0;

  useEffect(() => {
    if (!hasPins || !containerRef.current) return;

    const initialCenter: [number, number] = hasUserCoords
      ? [userLocation.lat as number, userLocation.lng as number]
      : [mappableOptions[0].option.lat, mappableOptions[0].option.lng];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: 12,
      scrollWheelZoom: false,
    });

    L.tileLayer(TILE_URL, {
      attribution: TILE_ATTRIBUTION,
      maxZoom: 18,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    markerLayerRef.current = layerGroup;

    const timer = window.setTimeout(() => map.invalidateSize(), 80);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerLayerRef.current = null;
      markersByIdRef.current.clear();
    };
  }, [hasPins]);

  useEffect(() => {
    const map = mapRef.current;
    const layer = markerLayerRef.current;
    if (!map || !layer || !hasPins) return;

    layer.clearLayers();
    markersByIdRef.current.clear();

    const points: L.LatLngTuple[] = [];

    if (hasUserCoords) {
      const userPos: L.LatLngTuple = [
        userLocation.lat as number,
        userLocation.lng as number,
      ];
      points.push(userPos);

      L.marker(userPos, {
        icon: createUserPinIcon(),
        zIndexOffset: 200,
      })
        .addTo(layer)
        .bindPopup(`<div style="font-size:12px;font-weight:600;">You</div>`);
    }

    for (const { option, rank } of mappableOptions) {
      const pos: L.LatLngTuple = [option.lat, option.lng];
      points.push(pos);

      const isSelected = option.id === selectedOptionId;
      const marker = L.marker(pos, {
        icon: createNumberedPinIcon(rank, option, isSelected),
        zIndexOffset: isSelected ? 500 : 100 + (20 - rank),
      }).addTo(layer);

      marker.bindPopup(buildOptionPopupHtml(rank, option));
      marker.on("click", () => {
        onSelectRef.current?.(option.id);
      });

      markersByIdRef.current.set(option.id, marker);
    }

    if (points.length === 1) {
      map.setView(points[0], 13, { animate: false });
    } else if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points), {
        padding: [36, 36],
        maxZoom: 14,
        animate: false,
      });
    }
  }, [
    hasPins,
    hasUserCoords,
    userLocation.lat,
    userLocation.lng,
    mappableOptions,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const { option, rank } of mappableOptions) {
      const marker = markersByIdRef.current.get(option.id);
      if (!marker) continue;
      const isSelected = option.id === selectedOptionId;
      marker.setIcon(createNumberedPinIcon(rank, option, isSelected));
      marker.setZIndexOffset(isSelected ? 500 : 100 + (20 - rank));
      if (isSelected) {
        marker.openPopup();
        map.panTo(marker.getLatLng(), { animate: true });
      }
    }
  }, [selectedOptionId, mappableOptions]);

  if (!hasPins) return null;

  return (
    <div className={`overflow-hidden ${className}`}>
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
