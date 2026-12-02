"use client";

import { useEffect } from "react";
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from "react-leaflet";
import type { LatLngTuple } from "leaflet";

interface LocationMapPickerProps {
  latitude: number;
  longitude: number;
  onChange: (latitude: number, longitude: number) => void;
  label: string;
  height?: number;
}

function MapClickHandler({
  onChange,
}: Pick<LocationMapPickerProps, "onChange">) {
  useMapEvents({
    click(event) {
      onChange(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

function MapCenter({ latitude, longitude }: Pick<LocationMapPickerProps, "latitude" | "longitude">) {
  const map = useMap();

  useEffect(() => {
    map.setView([latitude, longitude], map.getZoom());
  }, [latitude, longitude, map]);

  return null;
}

export function LocationMapPicker({
  latitude,
  longitude,
  onChange,
  label,
  height = 260,
}: LocationMapPickerProps) {
  const center: LatLngTuple = [latitude, longitude];

  return (
    <div>
      <div
        role="application"
        aria-label={label}
        className="overflow-hidden rounded-xl border border-slate-200"
        style={{ height }}
      >
        <MapContainer
          center={center}
          zoom={11}
          scrollWheelZoom={false}
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapCenter latitude={latitude} longitude={longitude} />
          <MapClickHandler onChange={onChange} />
          <CircleMarker
            center={center}
            radius={8}
            pathOptions={{ color: "#3B66F5", fillColor: "#3B66F5", fillOpacity: 0.9 }}
          />
        </MapContainer>
      </div>
      <p className="mt-1 text-[11px] text-slate-500">
        Select a point on the map. Map tiles © OpenStreetMap contributors.
      </p>
    </div>
  );
}
