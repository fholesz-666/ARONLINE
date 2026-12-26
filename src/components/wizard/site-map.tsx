"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useState } from "react";
import { Circle, CircleMarker, LayersControl, MapContainer, Polygon, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";

export interface MapBuilding {
  id: string;
  footprint: [number, number][]; // [lon, lat]
  label?: string;
  include?: boolean;
  /** Číslo budovy zobrazené přímo v mapě (nejbližší okolní budovy). */
  number?: number;
  /** Zvýraznění (např. budova propojená vedením). */
  highlight?: boolean;
}

export interface MapRoute {
  id: string;
  /** Body trasy [lon, lat] včetně bodu na obrysu objektu. */
  points: [number, number][];
  color: string;
  active?: boolean;
  label?: string;
}

function ClickHandler({ onPick, disabled }: { onPick?: (lon: number, lat: number) => void; disabled?: boolean }) {
  useMapEvents({
    click(e) {
      if (!disabled && onPick) onPick(e.latlng.lng, e.latlng.lat);
    },
  });
  return null;
}

function Recenter({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, Math.max(map.getZoom(), zoom));
  }, [center[0], center[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Změna kurzoru při kreslení trasy. */
function Crosshair({ on }: { on: boolean }) {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    el.style.cursor = on ? "crosshair" : "";
    return () => {
      el.style.cursor = "";
    };
  }, [map, on]);
  return null;
}

const toLatLng = (f: [number, number][]) => f.map(([lon, lat]) => [lat, lon] as [number, number]);

export default function SiteMap({
  location,
  main,
  neighbours,
  radiusM,
  onPick,
  onPickBuilding,
  disabled,
  routes = [],
  drawing = false,
  height = "tall",
}: {
  location: { lon: number; lat: number } | null;
  main: MapBuilding | null;
  neighbours: MapBuilding[];
  radiusM?: number | null;
  onPick?: (lon: number, lat: number) => void;
  onPickBuilding?: (id: string, lon: number, lat: number) => void;
  disabled?: boolean;
  routes?: MapRoute[];
  /** Režim kreslení trasy (kurzor zaměřovač). */
  drawing?: boolean;
  height?: "tall" | "medium";
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const h = height === "tall" ? "h-[320px] sm:h-[480px]" : "h-[280px] sm:h-[360px]";
  if (!ready) return <div className={`${h} border border-line bg-line-soft`} />;
  const center: [number, number] = location ? [location.lat, location.lon] : [49.8, 15.5];
  return (
    <MapContainer center={center} zoom={location ? 18 : 7} maxZoom={21} className={`relative z-0 ${h} w-full overflow-hidden rounded-md border border-line`} scrollWheelZoom>
      <LayersControl position="topright">
        <LayersControl.BaseLayer checked name="Ortofoto ČÚZK">
          <TileLayer
            url="https://ags.cuzk.gov.cz/arcgis1/rest/services/ORTOFOTO_WM/MapServer/tile/{z}/{y}/{x}"
            attribution="© ČÚZK"
            maxZoom={21}
            maxNativeZoom={20}
          />
        </LayersControl.BaseLayer>
        <LayersControl.BaseLayer name="Základní mapa ČÚZK">
          <TileLayer
            url="https://ags.cuzk.gov.cz/arcgis1/rest/services/ZTM_WM/MapServer/tile/{z}/{y}/{x}"
            attribution="© ČÚZK"
            maxZoom={21}
            maxNativeZoom={17}
          />
        </LayersControl.BaseLayer>
        <LayersControl.BaseLayer name="OpenStreetMap">
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© přispěvatelé OpenStreetMap" maxZoom={21} maxNativeZoom={19} />
        </LayersControl.BaseLayer>
      </LayersControl>
      <ClickHandler onPick={onPick} disabled={disabled} />
      <Crosshair on={drawing} />
      {location && <Recenter center={center} zoom={17} />}
      {neighbours.map((b) => {
        const numbered = b.number != null;
        const color = b.highlight ? "#3ddc84" : b.include === false ? "#94a3b8" : numbered ? "#7cc4ff" : "#ffffff";
        return (
          <Polygon
            key={b.id}
            positions={toLatLng(b.footprint)}
            pathOptions={{
              color,
              weight: b.highlight ? 2.5 : numbered ? 1.8 : 1,
              fillOpacity: b.highlight ? 0.3 : numbered ? 0.18 : 0.08,
              dashArray: b.include === false ? "4 4" : undefined,
            }}
            // klik na budovu se nešíří do mapy (jinak by se zpracoval dvakrát)
            bubblingMouseEvents={false}
            eventHandlers={{
              click: (e) => {
                if (disabled) return;
                if (onPickBuilding) onPickBuilding(b.id, e.latlng.lng, e.latlng.lat);
                else onPick?.(e.latlng.lng, e.latlng.lat);
              },
            }}
          >
            {numbered ? (
              <Tooltip permanent direction="center" className="map-num" interactive={false}>
                {b.number}
              </Tooltip>
            ) : (
              b.label && <Tooltip>{b.label}</Tooltip>
            )}
          </Polygon>
        );
      })}
      {main && (
        <Polygon positions={toLatLng(main.footprint)} pathOptions={{ color: "#ffd02e", weight: 4, fillColor: "#f2b705", fillOpacity: 0.15 }}>
          <Tooltip>Posuzovaný objekt</Tooltip>
        </Polygon>
      )}
      {main && radiusM ? (
        <Circle
          center={[
            main.footprint.reduce((s, p) => s + p[1], 0) / main.footprint.length,
            main.footprint.reduce((s, p) => s + p[0], 0) / main.footprint.length,
          ]}
          radius={radiusM}
          pathOptions={{ color: "#ffffff", weight: 1.5, dashArray: "6 6", fill: false }}
          interactive={false}
        />
      ) : null}
      {routes.map((r) =>
        r.points.length >= 2 ? (
          <Polyline
            key={r.id}
            positions={toLatLng(r.points)}
            pathOptions={{ color: r.color, weight: r.active ? 5 : 3.5, opacity: r.active ? 1 : 0.85, dashArray: r.active ? "8 6" : undefined }}
            interactive={!!r.label}
          >
            {r.label && <Tooltip sticky>{r.label}</Tooltip>}
          </Polyline>
        ) : null,
      )}
      {routes
        .filter((r) => r.active)
        .flatMap((r) => r.points.slice(1).map((p, i) => <CircleMarker key={`${r.id}-${i}`} center={[p[1], p[0]]} radius={5} pathOptions={{ color: r.color, fillColor: "#fff", fillOpacity: 1, weight: 2.5 }} interactive={false} />))}
      {location && <CircleMarker center={center} radius={4} pathOptions={{ color: "#b3261e", fillOpacity: 1 }} interactive={false} />}
    </MapContainer>
  );
}
