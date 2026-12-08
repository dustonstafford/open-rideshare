import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import type { GeoJSONSource, Map as MapLibreMap, Marker } from 'maplibre-gl'
import type { LngLat } from '../domain/geo'
import 'maplibre-gl/dist/maplibre-gl.css'

export interface MapMarker {
  id: string
  point: LngLat
  label: string
  kind: 'pickup' | 'dropoff' | 'rider' | 'driver'
}

export interface MapHandle {
  flyTo: (center: LngLat, zoom?: number) => void
  resize: () => void
}

export interface MapViewProps {
  styleUrl: string
  center: LngLat
  zoom: number
  area: LngLat[] | null
  route: LngLat[] | null
  markers: MapMarker[]
  pinMode: boolean
  onUserMove?: (point: LngLat) => void
}

function accentColor(): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
  return value || '#1f5fe0'
}

function paint(map: MapLibreMap, area: LngLat[] | null, route: LngLat[] | null) {
  const accent = accentColor()
  const areaData = {
    type: 'Feature' as const,
    properties: {},
    geometry: {
      type: 'Polygon' as const,
      coordinates: [area && area.length > 2 ? area.map((point) => [point.lng, point.lat]) : []],
    },
  }
  const routeData = {
    type: 'Feature' as const,
    properties: {},
    geometry: {
      type: 'LineString' as const,
      coordinates: (route ?? []).map((point) => [point.lng, point.lat]),
    },
  }
  const areaSource = map.getSource('pickup-area') as GeoJSONSource | undefined
  if (areaSource) areaSource.setData(areaData)
  else {
    map.addSource('pickup-area', { type: 'geojson', data: areaData })
    map.addLayer({
      id: 'pickup-area-fill',
      type: 'fill',
      source: 'pickup-area',
      paint: { 'fill-color': accent, 'fill-opacity': 0.16 },
    })
    map.addLayer({
      id: 'pickup-area-line',
      type: 'line',
      source: 'pickup-area',
      paint: { 'line-color': accent, 'line-width': 2, 'line-opacity': 0.7 },
    })
  }
  const routeSource = map.getSource('trip-route') as GeoJSONSource | undefined
  if (routeSource) routeSource.setData(routeData)
  else {
    map.addSource('trip-route', { type: 'geojson', data: routeData })
    map.addLayer({
      id: 'trip-route-line',
      type: 'line',
      source: 'trip-route',
      paint: { 'line-color': accent, 'line-width': 4, 'line-opacity': 0.9 },
    })
  }
}

export const MapView = forwardRef<MapHandle, MapViewProps>(function MapView(props, ref) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markersRef = useRef<Marker[]>([])
  const propsRef = useRef(props)
  const programmatic = useRef(false)
  const styleRef = useRef(props.styleUrl)
  const [failed, setFailed] = useState(false)
  propsRef.current = props

  useImperativeHandle(ref, () => ({
    flyTo(center, zoom) {
      const map = mapRef.current
      if (!map) return
      programmatic.current = true
      map.flyTo({
        center: [center.lng, center.lat],
        zoom: zoom ?? map.getZoom(),
        essential: true,
      })
      map.once('moveend', () => {
        programmatic.current = false
      })
    },
    resize() {
      mapRef.current?.resize()
    },
  }))

  useEffect(() => {
    const node = containerRef.current
    if (!node) return
    let map: MapLibreMap
    try {
      map = new maplibregl.Map({
        container: node,
        style: propsRef.current.styleUrl,
        center: [propsRef.current.center.lng, propsRef.current.center.lat],
        zoom: propsRef.current.zoom,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
      })
    } catch {
      setFailed(true)
      return
    }
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-left')
    map.on('load', () => {
      window.__MAP_READY = true
      paint(map, propsRef.current.area, propsRef.current.route)
    })
    map.on('error', () => {
      /* Tile or style errors leave the sheet usable. */
    })
    map.on('dragend', () => {
      if (!propsRef.current.pinMode || programmatic.current) return
      const center = map.getCenter()
      propsRef.current.onUserMove?.({ lng: center.lng, lat: center.lat })
    })
    mapRef.current = map
    return () => {
      markersRef.current.forEach((marker) => marker.remove())
      markersRef.current = []
      map.remove()
      mapRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map || styleRef.current === props.styleUrl) return
    styleRef.current = props.styleUrl
    map.setStyle(props.styleUrl)
    map.once('style.load', () => {
      paint(map, propsRef.current.area, propsRef.current.route)
    })
  }, [props.styleUrl])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !map.isStyleLoaded()) return
    paint(map, props.area, props.route)
  }, [props.area, props.route, props.styleUrl])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    markersRef.current.forEach((marker) => marker.remove())
    markersRef.current = props.markers.map((item) => {
      const element = document.createElement('div')
      element.className = `map-marker is-${item.kind}`
      element.title = item.label
      return new maplibregl.Marker({ element }).setLngLat([item.point.lng, item.point.lat]).addTo(map)
    })
  }, [props.markers])

  if (failed) return <div className="map map-fallback" data-testid="map-fallback" />

  return <div ref={containerRef} className="map" data-testid="map" />
})
