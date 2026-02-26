import { FALLBACK_NEIGHBORHOODS, isSeedCityId } from './data'
import type { CityProfile, NeighborhoodProfile, WeatherSnapshot } from './types'

type DatasetSource = 'live-openstreetmap' | 'fallback-local'
type WeatherSource = 'live-open-meteo' | 'fallback-local'

type Coordinate = {
  lat: number
  lon: number
}

type OverpassElement = {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: Coordinate
  tags?: Record<string, string>
}

type OverpassResponse = {
  elements?: OverpassElement[]
}

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
]

const CITY_CACHE_TTL_MS = 20 * 60 * 1000

const neighborhoodCache = new Map<
  string,
  {
    expiresAt: number
    source: DatasetSource
    neighborhoods: NeighborhoodProfile[]
  }
>()

const weatherCache = new Map<
  string,
  {
    expiresAt: number
    source: WeatherSource
    weather: WeatherSnapshot
  }
>()

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

const round = (value: number, precision = 1) => {
  const scale = 10 ** precision
  return Math.round(value * scale) / scale
}

function hashSeed(value: string) {
  let hash = 0
  for (let index = 0; index < value.length; index++) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0
  }
  return (hash % 1000) / 1000
}

function toCacheKey(city: CityProfile) {
  return `${city.id}:${city.center.lat.toFixed(3)}:${city.center.lon.toFixed(3)}`
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

function parseNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const normalized = Number(value.replace(/,/g, ''))
    if (Number.isFinite(normalized)) return normalized
  }
  return null
}

function coordinateOf(element: OverpassElement): Coordinate | null {
  if (typeof element.lat === 'number' && typeof element.lon === 'number') {
    return { lat: element.lat, lon: element.lon }
  }
  if (element.center && Number.isFinite(element.center.lat) && Number.isFinite(element.center.lon)) {
    return { lat: element.center.lat, lon: element.center.lon }
  }
  return null
}

function haversineKm(from: Coordinate, to: Coordinate) {
  const toRad = (degree: number) => (degree * Math.PI) / 180
  const dLat = toRad(to.lat - from.lat)
  const dLon = toRad(to.lon - from.lon)
  const lat1 = toRad(from.lat)
  const lat2 = toRad(to.lat)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(lat1) * Math.cos(lat2)
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function countWithinKm(points: Coordinate[], center: Coordinate, radiusKm: number) {
  return points.reduce((count, point) => {
    if (haversineKm(center, point) <= radiusKm) {
      return count + 1
    }
    return count
  }, 0)
}

function nearestDistanceKm(points: Coordinate[], center: Coordinate) {
  if (points.length === 0) return Infinity
  return points.reduce((min, point) => Math.min(min, haversineKm(center, point)), Infinity)
}

function projectToCanvas(points: Coordinate[]) {
  const latitudes = points.map((point) => point.lat)
  const longitudes = points.map((point) => point.lon)
  const minLat = Math.min(...latitudes)
  const maxLat = Math.max(...latitudes)
  const minLon = Math.min(...longitudes)
  const maxLon = Math.max(...longitudes)
  const latRange = Math.max(0.00001, maxLat - minLat)
  const lonRange = Math.max(0.00001, maxLon - minLon)

  return points.map((point) => ({
    x: round(12 + ((point.lon - minLon) / lonRange) * 76, 2),
    y: round(12 + ((maxLat - point.lat) / latRange) * 76, 2),
  }))
}

async function fetchOverpass(cityKey: string, query: string): Promise<OverpassResponse | null> {
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 12000)
      const response = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'text/plain' },
        body: query,
      })
      clearTimeout(timeout)
      if (!response.ok) continue
      const payload = (await response.json()) as OverpassResponse
      if (Array.isArray(payload.elements)) return payload
    } catch {
      continue
    }
  }

  console.warn(`[heat/live-data] Failed Overpass fetch for city ${cityKey}`)
  return null
}

function buildSyntheticFallbackNeighborhoods(city: CityProfile): NeighborhoodProfile[] {
  const entropy = hashSeed(`${city.name}:${city.center.lat}:${city.center.lon}`)
  const basePopulation = Math.round(32000 + entropy * 70000)
  const names = ['Central', 'North', 'East', 'South', 'West', 'Riverside']
  const positions = [
    { x: 50, y: 50 },
    { x: 50, y: 22 },
    { x: 77, y: 50 },
    { x: 50, y: 79 },
    { x: 24, y: 50 },
    { x: 67, y: 67 },
  ]

  return names.map((label, index) => {
    const localEntropy = hashSeed(`${city.id}:${label}:${index}`)
    return {
      id: `${city.id}-${label.toLowerCase()}`,
      cityId: city.id,
      name: `${city.name} ${label}`,
      population: Math.round(basePopulation + localEntropy * 90000),
      seniorsPct: round(clamp(7 + localEntropy * 9, 6, 22)),
      chronicIllnessPct: round(clamp(11 + localEntropy * 10, 9, 30)),
      treeCoverPct: round(clamp(10 + (1 - localEntropy) * 20, 5, 36)),
      povertyPct: round(clamp(10 + localEntropy * 16, 7, 35)),
      heatIslandIndex: round(clamp(58 + localEntropy * 28, 50, 94)),
      coolingCenterCapacity: Math.round(clamp(35 + (1 - localEntropy) * 75, 28, 130)),
      hospitalAccessMinutes: round(clamp(13 + localEntropy * 16, 10, 38)),
      position: positions[index] ?? { x: 20 + index * 10, y: 20 + index * 8 },
    }
  })
}

function getNeighborhoodFallback(city: CityProfile): NeighborhoodProfile[] {
  if (isSeedCityId(city.id)) {
    return FALLBACK_NEIGHBORHOODS.filter((zone) => zone.cityId === city.id)
  }
  return buildSyntheticFallbackNeighborhoods(city)
}

async function buildNeighborhoodsFromOpenStreetMap(
  city: CityProfile,
): Promise<{ source: DatasetSource; neighborhoods: NeighborhoodProfile[] }> {
  const cityKey = toCacheKey(city)
  const cached = neighborhoodCache.get(cityKey)
  if (cached && cached.expiresAt > Date.now()) {
    return {
      source: cached.source,
      neighborhoods: cached.neighborhoods,
    }
  }

  const placeQuery = `
[out:json][timeout:25];
(
  node["place"~"suburb|neighbourhood|quarter|district"](around:35000,${city.center.lat},${city.center.lon});
  way["place"~"suburb|neighbourhood|quarter|district"](around:35000,${city.center.lat},${city.center.lon});
  relation["place"~"suburb|neighbourhood|quarter|district"](around:35000,${city.center.lat},${city.center.lon});
);
out center;`

  const featureQuery = `
[out:json][timeout:25];
(
  node["amenity"~"hospital|clinic|doctors|school|community_centre|library"](around:35000,${city.center.lat},${city.center.lon});
  way["amenity"~"hospital|clinic|doctors|school|community_centre|library"](around:35000,${city.center.lat},${city.center.lon});
  relation["amenity"~"hospital|clinic|doctors|school|community_centre|library"](around:35000,${city.center.lat},${city.center.lon});
  node["leisure"~"park|garden"](around:35000,${city.center.lat},${city.center.lon});
  way["leisure"~"park|garden"](around:35000,${city.center.lat},${city.center.lon});
  relation["leisure"~"park|garden"](around:35000,${city.center.lat},${city.center.lon});
  node["landuse"~"forest|grass|recreation_ground"](around:35000,${city.center.lat},${city.center.lon});
  way["landuse"~"forest|grass|recreation_ground"](around:35000,${city.center.lat},${city.center.lon});
);
out center;`

  const [placePayload, featurePayload] = await Promise.all([
    fetchOverpass(cityKey, placeQuery),
    fetchOverpass(cityKey, featureQuery),
  ])

  const placeElements = placePayload?.elements ?? []
  const featureElements = featurePayload?.elements ?? []

  const uniqueNeighborhoods = new Map<
    string,
    {
      name: string
      tags: Record<string, string>
      point: Coordinate
    }
  >()

  for (const element of placeElements) {
    const coordinate = coordinateOf(element)
    const name = element.tags?.name?.trim()
    if (!coordinate || !name) continue
    const key = name.toLowerCase()
    if (!uniqueNeighborhoods.has(key)) {
      uniqueNeighborhoods.set(key, {
        name,
        tags: element.tags ?? {},
        point: coordinate,
      })
    }
  }

  if (uniqueNeighborhoods.size < 4) {
    const neighborhoods = getNeighborhoodFallback(city)
    neighborhoodCache.set(cityKey, {
      source: 'fallback-local',
      neighborhoods,
      expiresAt: Date.now() + CITY_CACHE_TTL_MS,
    })
    return { source: 'fallback-local', neighborhoods }
  }

  const hospitals: Coordinate[] = []
  const communityAssets: Coordinate[] = []
  const greenAssets: Coordinate[] = []

  for (const feature of featureElements) {
    const coordinate = coordinateOf(feature)
    if (!coordinate) continue
    const amenity = feature.tags?.amenity?.toLowerCase() ?? ''
    const leisure = feature.tags?.leisure?.toLowerCase() ?? ''
    const landuse = feature.tags?.landuse?.toLowerCase() ?? ''

    if (['hospital', 'clinic', 'doctors'].includes(amenity)) {
      hospitals.push(coordinate)
      continue
    }

    if (['school', 'community_centre', 'library'].includes(amenity)) {
      communityAssets.push(coordinate)
      continue
    }

    if (
      ['park', 'garden'].includes(leisure) ||
      ['forest', 'grass', 'recreation_ground'].includes(landuse)
    ) {
      greenAssets.push(coordinate)
    }
  }

  const sortedByDistance = [...uniqueNeighborhoods.values()]
    .map((entry) => ({
      ...entry,
      distanceFromCenterKm: haversineKm(entry.point, city.center),
    }))
    .filter((entry) => entry.distanceFromCenterKm <= 38)
    .sort((left, right) => left.distanceFromCenterKm - right.distanceFromCenterKm)
    .slice(0, 9)

  if (sortedByDistance.length < 4) {
    const neighborhoods = getNeighborhoodFallback(city)
    neighborhoodCache.set(cityKey, {
      source: 'fallback-local',
      neighborhoods,
      expiresAt: Date.now() + CITY_CACHE_TTL_MS,
    })
    return { source: 'fallback-local', neighborhoods }
  }

  const projectedPositions = projectToCanvas(sortedByDistance.map((entry) => entry.point))

  const neighborhoods: NeighborhoodProfile[] = sortedByDistance.map((entry, index) => {
    const entropy = hashSeed(`${city.id}:${entry.name}`)
    const hospitalsNear = countWithinKm(hospitals, entry.point, 4.2)
    const communityNear = countWithinKm(communityAssets, entry.point, 3.5)
    const greensNear = countWithinKm(greenAssets, entry.point, 2.8)
    const nearestHospitalKm = nearestDistanceKm(hospitals, entry.point)

    const taggedPopulation = parseNumber(entry.tags.population)
    const population = taggedPopulation
      ? Math.round(taggedPopulation)
      : Math.round(
          clamp(18000 + entropy * 150000 + communityNear * 2200 + hospitalsNear * 1100, 12000, 320000),
        )

    const treeCoverPct = round(clamp(7 + greensNear * 3.7 + entropy * 7, 4, 42))
    const povertyPct = round(
      clamp(
        10 + (3 - Math.min(3, hospitalsNear)) * 4 + (2 - Math.min(2, greensNear)) * 3 + entropy * 9,
        7,
        38,
      ),
    )
    const seniorsPct = round(
      clamp(
        (city.id === 'phoenix' ? 12 : city.id === 'manila' ? 8 : 7) + entropy * 7 + hospitalsNear * 0.35,
        5,
        24,
      ),
    )
    const hospitalAccessMinutes = round(
      clamp((Number.isFinite(nearestHospitalKm) ? nearestHospitalKm : 11) * 1.7 + 7, 8, 45),
    )
    const chronicIllnessPct = round(
      clamp(8 + povertyPct * 0.35 + seniorsPct * 0.25 + (hospitalAccessMinutes > 24 ? 2.3 : 0), 8, 31),
    )
    const heatIslandIndex = round(
      clamp(92 - treeCoverPct * 1.12 + (communityNear === 0 ? 5 : 0) + (hospitalsNear === 0 ? 3 : 0), 45, 95),
    )
    const coolingCenterCapacity = Math.round(
      clamp(24 + communityNear * 22 + hospitalsNear * 12 + entropy * 24, 18, 260),
    )

    return {
      id: `${city.id}-${slugify(entry.name)}-${index + 1}`,
      cityId: city.id,
      name: entry.name,
      population,
      seniorsPct,
      chronicIllnessPct,
      treeCoverPct,
      povertyPct,
      heatIslandIndex,
      coolingCenterCapacity,
      hospitalAccessMinutes,
      position: projectedPositions[index],
    }
  })

  neighborhoodCache.set(cityKey, {
    source: 'live-openstreetmap',
    neighborhoods,
    expiresAt: Date.now() + CITY_CACHE_TTL_MS,
  })

  return {
    source: 'live-openstreetmap',
    neighborhoods,
  }
}

async function getLiveWeather(
  city: CityProfile,
): Promise<{ source: WeatherSource; weather: WeatherSnapshot }> {
  const cityKey = toCacheKey(city)
  const cached = weatherCache.get(cityKey)
  if (cached && cached.expiresAt > Date.now()) {
    return cached
  }

  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 12000)
    const [forecastResponse, airResponse] = await Promise.all([
      fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${city.center.lat}&longitude=${city.center.lon}&current=temperature_2m,relative_humidity_2m&timezone=auto`,
        { signal: controller.signal },
      ),
      fetch(
        `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${city.center.lat}&longitude=${city.center.lon}&current=us_aqi&timezone=auto`,
        { signal: controller.signal },
      ),
    ])
    clearTimeout(timeout)

    if (!forecastResponse.ok || !airResponse.ok) {
      throw new Error('Live weather source unavailable')
    }

    const forecastPayload = (await forecastResponse.json()) as {
      current?: {
        temperature_2m?: number
        relative_humidity_2m?: number
      }
    }
    const airPayload = (await airResponse.json()) as {
      current?: {
        us_aqi?: number
      }
    }

    const temperature = parseNumber(forecastPayload.current?.temperature_2m)
    const humidity = parseNumber(forecastPayload.current?.relative_humidity_2m)
    const aqi = parseNumber(airPayload.current?.us_aqi)

    if (temperature === null || humidity === null || aqi === null) {
      throw new Error('Live weather payload incomplete')
    }

    const payload = {
      source: 'live-open-meteo' as const,
      weather: {
        temperatureC: round(temperature),
        humidityPct: round(humidity),
        aqi: round(aqi),
      },
      expiresAt: Date.now() + CITY_CACHE_TTL_MS,
    }

    weatherCache.set(cityKey, payload)

    return payload
  } catch {
    const payload = {
      source: 'fallback-local' as const,
      weather: {
        temperatureC: city.baselineTemperatureC,
        humidityPct: city.baselineHumidityPct,
        aqi: city.baselineAqi,
      },
      expiresAt: Date.now() + CITY_CACHE_TTL_MS,
    }
    weatherCache.set(cityKey, payload)
    return payload
  }
}

export async function getCitySignals(city: CityProfile) {
  const [weatherResult, neighborhoodResult] = await Promise.all([
    getLiveWeather(city),
    buildNeighborhoodsFromOpenStreetMap(city),
  ])

  return {
    weather: weatherResult.weather,
    weatherSource: weatherResult.source,
    neighborhoods: neighborhoodResult.neighborhoods,
    neighborhoodSource: neighborhoodResult.source,
  }
}
