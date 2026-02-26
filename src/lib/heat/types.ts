export type SeedCityId = 'phoenix' | 'manila' | 'nairobi'
export type CityId = SeedCityId | `custom-${string}`

export type RiskLevel = 'Guarded' | 'Elevated' | 'High' | 'Extreme'

export interface CityProfile {
  id: CityId
  name: string
  country: string
  countryCode: string
  center: {
    lat: number
    lon: number
  }
  baselineTemperatureC: number
  baselineHumidityPct: number
  baselineAqi: number
  summary: string
}

export interface NeighborhoodProfile {
  id: string
  cityId: CityId
  name: string
  population: number
  seniorsPct: number
  chronicIllnessPct: number
  treeCoverPct: number
  povertyPct: number
  heatIslandIndex: number
  coolingCenterCapacity: number
  hospitalAccessMinutes: number
  position: {
    x: number
    y: number
  }
}

export interface ScenarioInput {
  cityId: CityId
  cityName?: string
  country?: string
  customLat?: number
  customLon?: number
  temperatureDeltaC: number
  humidityDeltaPct: number
  gridStressPct: number
  extraCoolingCenters: number
  outreachCoveragePct: number
  mobileClinics: number
}

export interface CitySearchResult {
  id: CityId
  name: string
  country: string
  lat: number
  lon: number
}

export interface WeatherSnapshot {
  temperatureC: number
  humidityPct: number
  aqi: number
}

export interface NeighborhoodRisk {
  id: string
  name: string
  population: number
  position: {
    x: number
    y: number
  }
  vulnerability: number
  baselineScore: number
  adjustedScore: number
  riskLevel: RiskLevel
  riskDelta: number
  predictedErVisits: number
  preventedErVisits: number
  drivers: string[]
}

export interface ScenarioSummary {
  baselineRisk: number
  interventionRisk: number
  highRiskNeighborhoods: number
  estimatedErVisits: number
  preventedErVisits: number
  priorityZones: string[]
}

export interface ScenarioOutput {
  city: CityProfile
  input: ScenarioInput
  weather: WeatherSnapshot
  neighborhoods: NeighborhoodRisk[]
  sources: {
    weather: 'live-open-meteo' | 'fallback-local'
    neighborhoods: 'live-openstreetmap' | 'fallback-local'
  }
  summary: ScenarioSummary
  generatedAt: string
}

export interface ActionPlanConstraints {
  volunteerTeams: number
  maxBudgetUsd: number
  communicationChannels: string[]
}

export interface ActionPlanRequest {
  scenario: ScenarioOutput
  constraints: ActionPlanConstraints
}

export interface ActionPlanResponse {
  source: 'gemini' | 'template'
  model?: string
  generatedAt: string
  playbook: string
  checklist: string[]
  note?: string
}
