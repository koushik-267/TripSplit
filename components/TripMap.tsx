'use client'

import { useEffect, useRef } from 'react'
import { estimateLegTransit } from '@/lib/finance'
import type { Stop } from '@/lib/types'

const DEFAULT_LIGHT_STYLE = 'https://tiles.openfreemap.org/styles/positron'

function isValidCoord(coords: [number, number]): boolean {
  const [lng, lat] = coords
  return Number.isFinite(lng) && Number.isFinite(lat) && lng >= -180 && lng <= 180 && lat >= -85 && lat <= 85
}

export default function TripMap({ stops, dark = false }: { stops: Stop[]; dark?: boolean }) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<import('maplibre-gl').Map | null>(null)
  const markersRef = useRef<import('maplibre-gl').Marker[]>([])
  const loadedRef = useRef(false)
  const stopsRef = useRef(stops)
  stopsRef.current = stops

  const syncRouteAndMarkers = useRef((map: import('maplibre-gl').Map, maplibregl: typeof import('maplibre-gl'), currentStops: Stop[], isDark: boolean) => {
    const validStops = currentStops.filter((s) => isValidCoord(s.coordinates))
    if (!validStops.length) return

    // Update or create GeoJSON source & layers
    const geojsonData: GeoJSON.Feature<GeoJSON.LineString> = {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates: validStops.length >= 2 ? validStops.map((s) => s.coordinates) : [],
      },
    }

    const existingSource = map.getSource('trip-route') as import('maplibre-gl').GeoJSONSource | undefined
    if (existingSource) {
      existingSource.setData(geojsonData)
    } else {
      map.addSource('trip-route', { type: 'geojson', data: geojsonData })
      map.addLayer({
        id: 'trip-route-shadow',
        type: 'line',
        source: 'trip-route',
        paint: {
          'line-color': isDark ? '#0f1412' : '#ffffff',
          'line-width': 7,
          'line-opacity': 0.85,
        },
      })
      map.addLayer({
        id: 'trip-route-line',
        type: 'line',
        source: 'trip-route',
        paint: {
          'line-color': isDark ? '#ff785a' : '#eb5e43',
          'line-width': 3.5,
          'line-dasharray': [1.6, 1.2],
        },
      })
    }

    // Clear old markers & create fresh markers cleanly without transform conflicts
    markersRef.current.forEach((m) => m.remove())
    markersRef.current = []

    const bounds = new maplibregl.LngLatBounds()
    validStops.forEach((stop, index) => {
      bounds.extend(stop.coordinates)

      const wrapper = document.createElement('div')
      wrapper.className = 'map-marker-wrap'
      const pin = document.createElement('div')
      pin.className = 'map-marker-pin'
      pin.innerHTML = `<span>${index + 1}</span>`
      wrapper.appendChild(pin)

      const nextStop = validStops[index + 1]
      const legInfo = nextStop ? estimateLegTransit(stop, nextStop, stop.mode) : null
      const legHtml = nextStop && legInfo
        ? `<div style="margin-top:4px;font-size:11px;opacity:0.78;">${escapeHtml(stop.mode)} → ${escapeHtml(nextStop.name)} (${legInfo.label}, ${legInfo.km} km)</div>`
        : `<div style="margin-top:4px;font-size:11px;opacity:0.78;">Final destination</div>`

      const marker = new maplibregl.Marker({ element: wrapper, anchor: 'bottom' })
        .setLngLat(stop.coordinates)
        .setPopup(
          new maplibregl.Popup({ offset: 18 }).setHTML(
            `<div style="font-family:inherit;color:#1d2420;"><strong>${escapeHtml(stop.name)}</strong><div style="font-size:11px;opacity:0.75;">${escapeHtml(stop.state)}</div><div style="font-size:11px;margin-top:2px;">${escapeHtml(stop.date)} · ${escapeHtml(stop.duration)}</div>${legHtml}</div>`,
          ),
        )
        .addTo(map)

      markersRef.current.push(marker)
    })

    if (validStops.length >= 2) {
      map.fitBounds(bounds, { padding: 48, maxZoom: 10, duration: 550 })
    } else {
      map.flyTo({ center: validStops[0].coordinates, zoom: 9, duration: 500 })
    }
  })

  // Initialize map only once per theme change
  useEffect(() => {
    if (!container.current) return
    let cancelled = false
    loadedRef.current = false

    const lightStyle = process.env.NEXT_PUBLIC_MAP_STYLE_LIGHT?.trim() || DEFAULT_LIGHT_STYLE
    const darkStyle = process.env.NEXT_PUBLIC_MAP_STYLE_DARK?.trim() || DEFAULT_LIGHT_STYLE
    const styleUrl = dark ? darkStyle : lightStyle

    import('maplibre-gl').then(({ default: maplibregl }) => {
      if (cancelled || !container.current) return
      const initialStops = stopsRef.current.filter((s) => isValidCoord(s.coordinates))
      const firstCoord = initialStops[0]?.coordinates ?? [77.209, 28.6139]

      const map = new maplibregl.Map({
        container: container.current,
        style: styleUrl,
        center: firstCoord,
        zoom: 5.2,
        attributionControl: false,
      })

      mapRef.current = map
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
      map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right')

      map.on('load', () => {
        if (cancelled) return
        loadedRef.current = true
        syncRouteAndMarkers.current(map, maplibregl, stopsRef.current, dark)
      })
    })

    return () => {
      cancelled = true
      loadedRef.current = false
      markersRef.current.forEach((m) => m.remove())
      markersRef.current = []
      mapRef.current?.remove()
      mapRef.current = null
    }
  }, [dark])

  // Update stops in-place without tearing down the map!
  useEffect(() => {
    if (!mapRef.current || !loadedRef.current) return
    import('maplibre-gl').then(({ default: maplibregl }) => {
      if (!mapRef.current || !loadedRef.current) return
      syncRouteAndMarkers.current(mapRef.current, maplibregl, stops, dark)
    })
  }, [stops, dark])

  return <div className="trip-map" ref={container} aria-label="Interactive multi-stop route map" />
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}
