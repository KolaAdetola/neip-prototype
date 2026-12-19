"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect } from "react";
import { Circle, CircleMarker, MapContainer, Marker, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import type { StateRow } from "@/lib/stats";
import { classIndex } from "@/lib/stats";
import type { IndicatorDef } from "@/lib/indicators";
import { formatWithUnit } from "@/lib/indicators";
import type { ProjectRow } from "@/lib/queries";
import { NIGERIA_BOUNDS } from "@/lib/geo";
import { NO_DATA, SEQ } from "@/lib/format";
import { shapeMarkup, styleFor } from "@/lib/status";
import { TILE_ATTRIBUTION, TILE_URL } from "@/lib/constants";

export interface MapPin {
  lat: number;
  lng: number;
  radiusKm: number;
}

interface Props {
  states?: StateRow[];
  indicator?: IndicatorDef;
  breaks?: number[];
  selected?: string | null;
  onSelect?: (code: string) => void;
  projects?: ProjectRow[];
  onSelectProject?: (id: string) => void;
  selectedProject?: string | null;
  /** Dim state markers (used on the projects map where states are only context). */
  statesAsContext?: boolean;
  pin?: MapPin | null;
  onPick?: (lat: number, lng: number) => void;
  label?: string;
}

const MAX_BOUNDS: L.LatLngBoundsExpression = [
  [1.5, 0],
  [16.5, 17.5],
];

function FitNigeria() {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(NIGERIA_BOUNDS, { animate: false });
    // keep the map correct if its container changes size (responsive layouts)
    const ro = new ResizeObserver(() => {
      map.invalidateSize();
    });
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
  return null;
}

/**
 * Touch screens: at the whole-country view one-finger drags scroll the page, not the map. Once the user
 * pinch-zooms in, panning is needed to look around, so one-finger dragging is enabled until they zoom back out.
 */
function TouchPanWhenZoomed() {
  const map = useMap();
  useEffect(() => {
    const sync = () => {
      const zoomedIn = map.getZoom() > map.getBoundsZoom(NIGERIA_BOUNDS) + 0.1;
      if (zoomedIn) map.dragging.enable();
      else map.dragging.disable();
    };
    map.on("zoomend", sync);
    return () => {
      map.off("zoomend", sync);
    };
  }, [map]);
  return null;
}

function ClickToPick({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(4)), Number(e.latlng.lng.toFixed(4)));
    },
  });
  return null;
}

function FlyToPin({ pin }: { pin: MapPin }) {
  const map = useMap();
  useEffect(() => {
    const b = L.latLng(pin.lat, pin.lng).toBounds(pin.radiusKm * 2000 * 1.6);
    map.fitBounds(b, { maxZoom: 9, animate: true });
  }, [map, pin.lat, pin.lng, pin.radiusKm]);
  return null;
}

export default function NigeriaMap({
  states = [],
  indicator,
  breaks = [],
  selected,
  onSelect,
  projects = [],
  onSelectProject,
  selectedProject,
  statesAsContext,
  pin,
  onPick,
  label = "Map of Nigeria",
}: Props) {
  const isTouch = typeof window !== "undefined" && L.Browser.mobile;
  // draw the selected state last so it sits on top
  // when project shapes sit on top of state markers, enlarge the state circles so their colour stays visible as a halo
  const overlay = projects.length > 0 && !statesAsContext;
  const ordered = [...states].sort((a, b) => Number(a.code === selected) - Number(b.code === selected));

  return (
    <MapContainer
      bounds={NIGERIA_BOUNDS}
      maxBounds={MAX_BOUNDS}
      minZoom={5}
      maxZoom={11}
      scrollWheelZoom={false}
      dragging={!isTouch}
      zoomSnap={0.25}
      className="h-full w-full rounded-xl"
      aria-label={label}
      attributionControl
    >
      <FitNigeria />
      {isTouch && <TouchPanWhenZoomed />}
      <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={19} className="neip-basemap" />
      {onPick && <ClickToPick onPick={onPick} />}

      {ordered.map((s) => {
        const v = indicator ? s.values[indicator.code] : undefined;
        const has = typeof v === "number";
        const fill = statesAsContext ? "#8a9890" : has ? SEQ[classIndex(v as number, breaks)] : NO_DATA;
        const isSel = s.code === selected;
        return (
          <CircleMarker
            key={s.code}
            center={[s.lat, s.lng]}
            radius={statesAsContext ? 4 : overlay ? (isSel ? 15 : 13) : isSel ? 12 : 9.5}
            pathOptions={{
              fillColor: fill,
              fillOpacity: statesAsContext ? 0.55 : 0.96,
              color: isSel ? "#16231b" : "#ffffff",
              weight: isSel ? 3 : 2,
            }}
            eventHandlers={onSelect ? { click: () => onSelect(s.code) } : undefined}
          >
            <Tooltip className="neip-tip" direction="top" offset={[0, -6]} sticky={false}>
              <strong>{s.name}</strong>
              {indicator && (
                <>
                  <br />
                  {indicator.label}: <span className="num">{has ? formatWithUnit(v as number, indicator) : "no data"}</span>
                </>
              )}
            </Tooltip>
          </CircleMarker>
        );
      })}

      {pin && (
        <>
          <Circle
            center={[pin.lat, pin.lng]}
            radius={pin.radiusKm * 1000}
            pathOptions={{ color: "#16231b", weight: 1.5, dashArray: "6 4", fillColor: "#16231b", fillOpacity: 0.05 }}
          />
          <CircleMarker center={[pin.lat, pin.lng]} radius={6} pathOptions={{ color: "#fff", weight: 2, fillColor: "#16231b", fillOpacity: 1 }} />
          <FlyToPin pin={pin} />
        </>
      )}

      {projects.map((p) => {
        const st = styleFor(p.status);
        const isSel = p.projectId === selectedProject;
        const size = isSel ? 20 : overlay ? 12 : 16;
        const icon = L.divIcon({
          className: "",
          html: shapeMarkup(st.shape, st.color, size),
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });
        return (
          <Marker
            key={p.projectId}
            position={[p.lat, p.lng]}
            icon={icon}
            zIndexOffset={isSel ? 1000 : 0}
            eventHandlers={onSelectProject ? { click: () => onSelectProject(p.projectId) } : undefined}
            keyboard={false}
          >
            <Tooltip className="neip-tip" direction="top" offset={[0, -8]}>
              <strong>{p.projectId}</strong>
              <br />
              {p.projectType} · {p.status}
              <br />
              {p.stateName} · <span className="num">{p.capacityKw.toLocaleString("en-GB")} kW</span>
            </Tooltip>
          </Marker>
        );
      })}
    </MapContainer>
  );
}
