import type {
  CityId,
  CityProfile,
  NeighborhoodProfile,
  ScenarioInput,
  SeedCityId,
} from './types'

export const CITY_PROFILES: Record<SeedCityId, CityProfile> = {
  phoenix: {
    id: 'phoenix',
    name: 'Phoenix',
    country: 'United States',
    countryCode: 'US',
    center: { lat: 33.4484, lon: -112.074 },
    baselineTemperatureC: 41,
    baselineHumidityPct: 22,
    baselineAqi: 78,
    summary:
      'Fast-growing desert metro with severe urban heat island hotspots and uneven cooling access.',
  },
  manila: {
    id: 'manila',
    name: 'Metro Manila',
    country: 'Philippines',
    countryCode: 'PH',
    center: { lat: 14.5995, lon: 120.9842 },
    baselineTemperatureC: 35,
    baselineHumidityPct: 74,
    baselineAqi: 96,
    summary:
      'Dense coastal city where humidity, traffic emissions, and flood-prone neighborhoods compound heat risk.',
  },
  nairobi: {
    id: 'nairobi',
    name: 'Nairobi',
    country: 'Kenya',
    countryCode: 'KE',
    center: { lat: -1.2921, lon: 36.8219 },
    baselineTemperatureC: 30,
    baselineHumidityPct: 58,
    baselineAqi: 68,
    summary:
      'Rapidly urbanizing highland city with strong microclimate differences and constrained public health capacity.',
  },
}

export const SEED_CITY_OPTIONS = Object.values(CITY_PROFILES)

export const FALLBACK_NEIGHBORHOODS: NeighborhoodProfile[] = [
  {
    id: 'phx-west-valley',
    cityId: 'phoenix',
    name: 'West Valley',
    population: 128000,
    seniorsPct: 19,
    chronicIllnessPct: 22,
    treeCoverPct: 11,
    povertyPct: 18,
    heatIslandIndex: 79,
    coolingCenterCapacity: 95,
    hospitalAccessMinutes: 22,
    position: { x: 24, y: 52 },
  },
  {
    id: 'phx-airport-corridor',
    cityId: 'phoenix',
    name: 'Airport Corridor',
    population: 71000,
    seniorsPct: 12,
    chronicIllnessPct: 18,
    treeCoverPct: 7,
    povertyPct: 21,
    heatIslandIndex: 88,
    coolingCenterCapacity: 42,
    hospitalAccessMinutes: 27,
    position: { x: 50, y: 67 },
  },
  {
    id: 'phx-south-mountain',
    cityId: 'phoenix',
    name: 'South Mountain',
    population: 106000,
    seniorsPct: 14,
    chronicIllnessPct: 20,
    treeCoverPct: 9,
    povertyPct: 24,
    heatIslandIndex: 82,
    coolingCenterCapacity: 68,
    hospitalAccessMinutes: 31,
    position: { x: 45, y: 79 },
  },
  {
    id: 'phx-midtown',
    cityId: 'phoenix',
    name: 'Midtown',
    population: 84000,
    seniorsPct: 17,
    chronicIllnessPct: 19,
    treeCoverPct: 16,
    povertyPct: 15,
    heatIslandIndex: 70,
    coolingCenterCapacity: 110,
    hospitalAccessMinutes: 16,
    position: { x: 56, y: 44 },
  },
  {
    id: 'phx-north-gateway',
    cityId: 'phoenix',
    name: 'North Gateway',
    population: 59000,
    seniorsPct: 11,
    chronicIllnessPct: 14,
    treeCoverPct: 24,
    povertyPct: 9,
    heatIslandIndex: 52,
    coolingCenterCapacity: 84,
    hospitalAccessMinutes: 19,
    position: { x: 68, y: 23 },
  },
  {
    id: 'mnl-tondo',
    cityId: 'manila',
    name: 'Tondo',
    population: 163000,
    seniorsPct: 10,
    chronicIllnessPct: 17,
    treeCoverPct: 6,
    povertyPct: 30,
    heatIslandIndex: 90,
    coolingCenterCapacity: 48,
    hospitalAccessMinutes: 33,
    position: { x: 35, y: 24 },
  },
  {
    id: 'mnl-makati',
    cityId: 'manila',
    name: 'Makati',
    population: 91000,
    seniorsPct: 8,
    chronicIllnessPct: 13,
    treeCoverPct: 18,
    povertyPct: 9,
    heatIslandIndex: 68,
    coolingCenterCapacity: 112,
    hospitalAccessMinutes: 18,
    position: { x: 54, y: 53 },
  },
  {
    id: 'mnl-pasig',
    cityId: 'manila',
    name: 'Pasig',
    population: 142000,
    seniorsPct: 9,
    chronicIllnessPct: 16,
    treeCoverPct: 14,
    povertyPct: 17,
    heatIslandIndex: 73,
    coolingCenterCapacity: 86,
    hospitalAccessMinutes: 23,
    position: { x: 67, y: 42 },
  },
  {
    id: 'mnl-quezon',
    cityId: 'manila',
    name: 'Quezon City South',
    population: 156000,
    seniorsPct: 12,
    chronicIllnessPct: 19,
    treeCoverPct: 12,
    povertyPct: 21,
    heatIslandIndex: 77,
    coolingCenterCapacity: 94,
    hospitalAccessMinutes: 26,
    position: { x: 58, y: 29 },
  },
  {
    id: 'mnl-navotas',
    cityId: 'manila',
    name: 'Navotas',
    population: 76000,
    seniorsPct: 11,
    chronicIllnessPct: 15,
    treeCoverPct: 5,
    povertyPct: 28,
    heatIslandIndex: 86,
    coolingCenterCapacity: 39,
    hospitalAccessMinutes: 35,
    position: { x: 22, y: 19 },
  },
  {
    id: 'nbo-kibera',
    cityId: 'nairobi',
    name: 'Kibera',
    population: 141000,
    seniorsPct: 7,
    chronicIllnessPct: 14,
    treeCoverPct: 8,
    povertyPct: 34,
    heatIslandIndex: 82,
    coolingCenterCapacity: 32,
    hospitalAccessMinutes: 38,
    position: { x: 44, y: 66 },
  },
  {
    id: 'nbo-eastlands',
    cityId: 'nairobi',
    name: 'Eastlands',
    population: 172000,
    seniorsPct: 8,
    chronicIllnessPct: 16,
    treeCoverPct: 10,
    povertyPct: 26,
    heatIslandIndex: 78,
    coolingCenterCapacity: 61,
    hospitalAccessMinutes: 31,
    position: { x: 63, y: 54 },
  },
  {
    id: 'nbo-westlands',
    cityId: 'nairobi',
    name: 'Westlands',
    population: 69000,
    seniorsPct: 9,
    chronicIllnessPct: 12,
    treeCoverPct: 26,
    povertyPct: 8,
    heatIslandIndex: 55,
    coolingCenterCapacity: 102,
    hospitalAccessMinutes: 17,
    position: { x: 39, y: 38 },
  },
  {
    id: 'nbo-kasarani',
    cityId: 'nairobi',
    name: 'Kasarani',
    population: 99000,
    seniorsPct: 10,
    chronicIllnessPct: 15,
    treeCoverPct: 16,
    povertyPct: 18,
    heatIslandIndex: 67,
    coolingCenterCapacity: 73,
    hospitalAccessMinutes: 24,
    position: { x: 61, y: 30 },
  },
  {
    id: 'nbo-langata',
    cityId: 'nairobi',
    name: 'Langata',
    population: 81000,
    seniorsPct: 11,
    chronicIllnessPct: 15,
    treeCoverPct: 19,
    povertyPct: 15,
    heatIslandIndex: 61,
    coolingCenterCapacity: 77,
    hospitalAccessMinutes: 22,
    position: { x: 46, y: 78 },
  },
]

export const DEFAULT_SCENARIO_INPUT: ScenarioInput = {
  cityId: 'phoenix',
  temperatureDeltaC: 5,
  humidityDeltaPct: 6,
  gridStressPct: 42,
  extraCoolingCenters: 2,
  outreachCoveragePct: 45,
  mobileClinics: 1,
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

const round = (value: number, precision = 4) => {
  const scale = 10 ** precision
  return Math.round(value * scale) / scale
}

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

export function isSeedCityId(value: string): value is SeedCityId {
  return value in CITY_PROFILES
}

export function toCustomCityId(name: string, lat: number, lon: number): CityId {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 36)

  return `custom-${slug || 'city'}-${Math.abs(Math.round(lat * 10))}-${Math.abs(Math.round(lon * 10))}` as CityId
}

export function resolveCityProfile(input: ScenarioInput): CityProfile {
  if (isSeedCityId(input.cityId)) {
    return CITY_PROFILES[input.cityId]
  }

  const lat = isFiniteNumber(input.customLat) ? clamp(round(input.customLat), -90, 90) : 0
  const lon = isFiniteNumber(input.customLon) ? clamp(round(input.customLon), -180, 180) : 0

  return {
    id: input.cityId,
    name: input.cityName?.trim() || 'Custom City',
    country: input.country?.trim() || 'Unknown',
    countryCode: 'XX',
    center: { lat, lon },
    baselineTemperatureC: 32,
    baselineHumidityPct: 55,
    baselineAqi: 80,
    summary:
      'User-defined city using live weather and open map feeds; fallback estimates activate if providers are unavailable.',
  }
}
