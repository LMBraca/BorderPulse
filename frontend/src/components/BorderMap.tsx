"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { CrossingMapMarker } from "@/lib/types";
import { STATUS_COLORS } from "@/lib/types";
import { getMapMarkers } from "@/lib/api";

// react-leaflet touches `window`, so it's loaded on the client only
let MapContainer: any;
let TileLayer: any;
let CircleMarker: any;
let Popup: any;
let useMap: any;
let ZoomControl: any;

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

/**
 * Dark basemap. Mapbox (the same account as the crossing pages' traffic map) when a token is set;
 * otherwise Esri's free dark canvas, so local previews still show borders, roads and cities.
 * (CARTO's free basemaps now require an API key, which is why they were dropped.)
 */
const BASEMAP = MAPBOX_TOKEN
  ? {
      url: `https://api.mapbox.com/styles/v1/mapbox/dark-v11/tiles/{z}/{x}/{y}?access_token=${MAPBOX_TOKEN}`,
      tileSize: 512,
      zoomOffset: -1,
      attribution: '© <a href="https://www.mapbox.com/about/maps/">Mapbox</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }
  : {
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      tileSize: 256,
      zoomOffset: 0,
      attribution: "© Esri",
    };

function MarkerPopup({ marker }: { marker: CrossingMapMarker }) {
  const t = useTranslations("map");
  const tc = useTranslations("common");
  const color = STATUS_COLORS[marker.status];
  return (
    <div className="min-w-[160px]">
      <div className="font-display font-semibold text-[15px] text-[#F1F5F9] leading-snug">{marker.name}</div>
      {marker.worstWait !== null ? (
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="text-[22px] font-bold font-display tabular-nums" style={{ color }}>
            {marker.worstWait}
          </span>
          <span className="text-[13px] text-[#94A3B8]">{tc("min")}</span>
          <span className="text-[12px] text-[#8A9AB2]">· {t("slowestLane")}</span>
        </div>
      ) : (
        <div className="text-[13px] text-[#8A9AB2] mt-1">{t("noData")}</div>
      )}
      <Link
        href={`/crossing/${marker.id}`}
        className="mt-2.5 inline-flex items-center justify-center w-full h-9 rounded-lg text-[13px] font-semibold text-[#0A1628] bg-[#F1F5F9] hover:bg-white"
      >
        {t("openCrossing")}
      </Link>
    </div>
  );
}

/** Frame every crossing once the markers first arrive, so phones see the whole border (Texas included). */
function FitToMarkers({ markers }: { markers: CrossingMapMarker[] }) {
  const map = useMap();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || markers.length === 0) return;
    done.current = true;
    const lats = markers.map((m) => m.latitude);
    const lons = markers.map((m) => m.longitude);
    map.fitBounds(
      [
        [Math.min(...lats), Math.min(...lons)],
        [Math.max(...lats), Math.max(...lons)],
      ],
      { padding: [36, 36] }
    );
  }, [map, markers]);
  return null;
}

export default function BorderMap() {
  const t = useTranslations("map");
  const [markers, setMarkers] = useState<CrossingMapMarker[]>([]);
  const [leafletReady, setLeafletReady] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    import("react-leaflet").then((rl) => {
      MapContainer = rl.MapContainer;
      TileLayer = rl.TileLayer;
      CircleMarker = rl.CircleMarker;
      Popup = rl.Popup;
      useMap = rl.useMap;
      ZoomControl = rl.ZoomControl;
      setLeafletReady(true);
    });
  }, []);

  useEffect(() => {
    getMapMarkers()
      .then(setMarkers)
      .catch(() => setError(true));

    const interval = setInterval(() => {
      getMapMarkers().then(setMarkers).catch(() => {});
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  if (error) {
    return (
      <div className="flex items-center justify-center h-full text-[#8A9AB2] text-sm">
        {t("loadError")}
      </div>
    );
  }

  if (!leafletReady) {
    return <div className="w-full h-full skeleton" />;
  }

  return (
    <MapContainer
      center={[31.0, -106.5]}
      zoom={5}
      style={{ height: "100%", width: "100%", background: "#0A1628" }}
      zoomControl={false}
      attributionControl={true}
    >
      <TileLayer
        url={BASEMAP.url}
        tileSize={BASEMAP.tileSize}
        zoomOffset={BASEMAP.zoomOffset}
        attribution={BASEMAP.attribution}
        maxZoom={18}
      />
      <FitToMarkers markers={markers} />
      <ZoomControl position="bottomright" />

      {markers.map((marker) => {
        const color = STATUS_COLORS[marker.status];
        // One size for every dot, so a long wait never hides its neighbours; color carries the wait
        const radius = marker.worstWait !== null ? 9 : 7;

        return (
          <CircleMarker
            key={marker.id}
            center={[marker.latitude, marker.longitude]}
            radius={radius}
            pathOptions={{
              color: "#060E1A",
              fillColor: color,
              fillOpacity: 0.9,
              weight: 2,
              opacity: 1,
            }}
          >
            <Popup>
              <MarkerPopup marker={marker} />
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
