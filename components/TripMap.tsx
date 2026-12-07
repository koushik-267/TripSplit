'use client'

import { useEffect, useRef } from 'react'
import type { Stop } from '@/lib/types'

const DEFAULT_LIGHT_STYLE = 'https://tiles.openfreemap.org/styles/positron'

export default function TripMap({ stops, dark = false }: { stops: Stop[]; dark?: boolean }) {
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!container.current || !stops.length) return
    let map: import('maplibre-gl').Map | undefined
    let cancelled = false

    const lightStyle = process.env.NEXT_PUBLIC_MAP_STYLE_LIGHT?.trim() || DEFAULT_LIGHT_STYLE
    const darkStyle = process.env.NEXT_PUBLIC_MAP_STYLE_DARK?.trim() || DEFAULT_LIGHT_STYLE
    const styleUrl = dark ? darkStyle : lightStyle

    import('maplibre-gl').then(({ default: maplibregl }) => {
      if (cancelled || !container.current) return
      const firstCoord = stops[0]?.coordinates ?? [75.2, 26.3]

      map = new maplibregl.Map({
        container: container.current,
        style: styleUrl,
        center: firstCoord,
        zoom: 5.2,
        attributionControl: false,
      })

      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
      map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right')

      map.on('load', () => {
        if (!map || cancelled) return

        if (stops.length >= 2) {
          map.addSource('trip-route', {
            type: 'geojson',
            data: {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'LineString',
                coordinates: stops.map((s) => s.coordinates),
              },
            },
          })

          map.addLayer({
            id: 'trip-route-shadow',
            type: 'line',
            source: 'trip-route',
            paint: {
              'line-color': dark ? '#0f1412' : '#ffffff',
              'line-width': 8,
              'line-opacity': 0.8,
            },
          })

          map.addLayer({
            id: 'trip-route-line',
            type: 'line',
            source: 'trip-route',
            paint: {
              'line-color': dark ? '#ff785a' : '#f26a4f',
              'line-width': 3.5,
              'line-dasharray': [1.6, 1.2],
            },
          })
        }

        const bounds = new maplibregl.LngLatBounds()
        stops.forEach((stop, index) => {
          bounds.extend(stop.coordinates)
          const element = document.createElement('div')
          element.className = 'map-marker'
          element.innerHTML = `<span>${index + 1}</span>`

          const nextStop = stops[index + 1]
          const legHtml = nextStop
            ? `<div style="margin-top:4px;font-size:11px;opacity:0.75;">Next: ${escapeHtml(stop.mode)} → ${escapeHtml(nextStop.name)}</div>`
            : `<div style="margin-top:4px;font-size:11px;opacity:0.75;">Final stop</div>`

          new maplibregl.Marker({ element })
            .setLngLat(stop.coordinates)
            .setPopup(
              new maplibregl.Popup({ offset: 18 }).setHTML(
                `<div style="font-family:inherit;color:#1d2420;"><strong>${escapeHtml(stop.name)}</strong><div style="font-size:11px;margin-top:2px;">${escapeHtml(stop.date)} · ${escapeHtml(stop.duration)}</div>${legHtml}</div>`,
              ),
            )
            .addTo(map!)
        })

        if (stops.length >= 2) {
          map.fitBounds(bounds, { padding: 48, maxZoom: 9.5, duration: 700 })
        } else {
          map.flyTo({ center: firstCoord, zoom: 8.5, duration: 500 })
        }
      })
    })

    return () => {
      cancelled = true
      map?.remove()
    }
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
