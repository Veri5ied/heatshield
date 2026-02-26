import { isSeedCityId, resolveCityProfile } from './data'
import { getCitySignals } from './live-data'
import type {
  NeighborhoodProfile,
  NeighborhoodRisk,
  RiskLevel,
  ScenarioInput,
  ScenarioOutput,
} from './types'

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

const round = (value: number, precision = 1) => {
  const scale = 10 ** precision
  return Math.round(value * scale) / scale
}

export function normalizeScenarioInput(input: ScenarioInput): ScenarioInput {
  const cityId =
    isSeedCityId(input.cityId) || input.cityId.startsWith('custom-')
      ? input.cityId
      : 'phoenix'

  return {
    cityId,
    cityName: input.cityName?.trim() || undefined,
    country: input.country?.trim() || undefined,
    customLat:
      typeof input.customLat === 'number' && Number.isFinite(input.customLat)
        ? clamp(round(input.customLat, 4), -90, 90)
        : undefined,
    customLon:
      typeof input.customLon === 'number' && Number.isFinite(input.customLon)
        ? clamp(round(input.customLon, 4), -180, 180)
        : undefined,
    temperatureDeltaC: clamp(round(input.temperatureDeltaC, 1), 0, 12),
    humidityDeltaPct: clamp(round(input.humidityDeltaPct, 1), -10, 30),
    gridStressPct: clamp(round(input.gridStressPct, 0), 0, 100),
    extraCoolingCenters: clamp(Math.round(input.extraCoolingCenters), 0, 6),
    outreachCoveragePct: clamp(round(input.outreachCoveragePct, 0), 0, 100),
    mobileClinics: clamp(Math.round(input.mobileClinics), 0, 6),
  }
}

function resolveRiskLevel(score: number): RiskLevel {
  if (score >= 75) return 'Extreme'
  if (score >= 60) return 'High'
  if (score >= 40) return 'Elevated'
  return 'Guarded'
}

function getDrivers(
  neighborhood: NeighborhoodProfile,
  temperatureC: number,
  humidityPct: number,
  gridStressPct: number,
): string[] {
  const candidates: Array<{ label: string; score: number }> = [
    {
      label: 'severe local heat island',
      score: neighborhood.heatIslandIndex / 100,
    },
    {
      label: 'limited tree cover',
      score: (100 - neighborhood.treeCoverPct) / 100,
    },
    {
      label: 'high chronic illness prevalence',
      score: neighborhood.chronicIllnessPct / 35,
    },
    {
      label: 'higher poverty exposure',
      score: neighborhood.povertyPct / 40,
    },
    {
      label: 'long hospital travel time',
      score: neighborhood.hospitalAccessMinutes / 45,
    },
    {
      label: 'extreme daytime temperature',
      score: (temperatureC - 29) / 18,
    },
    {
      label: 'humidity-amplified heat stress',
      score: (humidityPct - 45) / 45,
    },
    {
      label: 'grid reliability risk',
      score: gridStressPct / 100,
    },
  ]

  return candidates
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => item.label)
}

function scoreNeighborhood(
  neighborhood: NeighborhoodProfile,
  weather: { temperatureC: number; humidityPct: number; aqi: number },
  input: ScenarioInput,
): NeighborhoodRisk {
  const heatPressure =
    ((clamp((weather.temperatureC - 28) / 18, 0, 1.8) * 0.46 +
      clamp((weather.humidityPct - 35) / 65, 0, 1.5) * 0.2 +
      clamp((weather.aqi - 35) / 145, 0, 1.5) * 0.14 +
      clamp(input.gridStressPct / 100, 0, 1) * 0.2) /
      1.0) *
    100

  const vulnerability =
    ((clamp(neighborhood.seniorsPct / 25, 0, 1.5) * 0.24 +
      clamp(neighborhood.chronicIllnessPct / 30, 0, 1.5) * 0.27 +
      clamp((100 - neighborhood.treeCoverPct) / 100, 0, 1) * 0.15 +
      clamp(neighborhood.povertyPct / 35, 0, 1.6) * 0.2 +
      clamp(neighborhood.heatIslandIndex / 100, 0, 1) * 0.14) /
      1.0) *
    100

  const baselineScore = clamp(
    heatPressure * 0.56 + vulnerability * 0.44 + neighborhood.heatIslandIndex * 0.08,
    0,
    100,
  )

  const interventionStrength =
    input.extraCoolingCenters * 1.8 +
    input.mobileClinics * 1.4 +
    input.outreachCoveragePct * 0.08

  const targetingMultiplier = clamp(
    0.6 +
      neighborhood.povertyPct / 120 +
      neighborhood.seniorsPct / 200 +
      (100 - neighborhood.treeCoverPct) / 300,
    0.6,
    1.45,
  )

  const coverageBoost = clamp(
    neighborhood.coolingCenterCapacity / 100 +
      (40 - neighborhood.hospitalAccessMinutes) / 50,
    0.55,
    1.5,
  )

  const riskDelta = clamp(
    interventionStrength * targetingMultiplier * coverageBoost,
    0,
    42,
  )

  const adjustedScore = clamp(baselineScore - riskDelta, 0, 100)
  const baselineErVisits = (neighborhood.population / 10000) * (baselineScore / 19)
  const adjustedErVisits = (neighborhood.population / 10000) * (adjustedScore / 19)

  return {
    id: neighborhood.id,
    name: neighborhood.name,
    population: neighborhood.population,
    position: neighborhood.position,
    vulnerability: round(vulnerability),
    baselineScore: round(baselineScore),
    adjustedScore: round(adjustedScore),
    riskLevel: resolveRiskLevel(adjustedScore),
    riskDelta: round(baselineScore - adjustedScore),
    predictedErVisits: round(adjustedErVisits),
    preventedErVisits: round(Math.max(0, baselineErVisits - adjustedErVisits)),
    drivers: getDrivers(
      neighborhood,
      weather.temperatureC,
      weather.humidityPct,
      input.gridStressPct,
    ),
  }
}

export async function simulateScenario(rawInput: ScenarioInput): Promise<ScenarioOutput> {
  const input = normalizeScenarioInput(rawInput)
  const city = resolveCityProfile(input)
  const signalBundle = await getCitySignals(city)
  const weather = {
    temperatureC: round(signalBundle.weather.temperatureC + input.temperatureDeltaC),
    humidityPct: round(signalBundle.weather.humidityPct + input.humidityDeltaPct),
    aqi: round(signalBundle.weather.aqi + input.gridStressPct * 0.18),
  }

  const neighborhoods = signalBundle.neighborhoods
    .map((neighborhood) => scoreNeighborhood(neighborhood, weather, input))
    .sort((left, right) => right.adjustedScore - left.adjustedScore)

  if (neighborhoods.length === 0) {
    return {
      city,
      input,
      weather,
      neighborhoods: [],
      sources: {
        weather: signalBundle.weatherSource,
        neighborhoods: signalBundle.neighborhoodSource,
      },
      summary: {
        baselineRisk: 0,
        interventionRisk: 0,
        highRiskNeighborhoods: 0,
        estimatedErVisits: 0,
        preventedErVisits: 0,
        priorityZones: [],
      },
      generatedAt: new Date().toISOString(),
    }
  }

  const baselineRisk =
    neighborhoods.reduce((sum, neighborhood) => sum + neighborhood.baselineScore, 0) /
    neighborhoods.length

  const interventionRisk =
    neighborhoods.reduce((sum, neighborhood) => sum + neighborhood.adjustedScore, 0) /
    neighborhoods.length

  const estimatedErVisits = neighborhoods.reduce(
    (sum, neighborhood) => sum + neighborhood.predictedErVisits,
    0,
  )

  const preventedErVisits = neighborhoods.reduce(
    (sum, neighborhood) => sum + neighborhood.preventedErVisits,
    0,
  )

  return {
    city,
    input,
    weather,
    neighborhoods,
    sources: {
      weather: signalBundle.weatherSource,
      neighborhoods: signalBundle.neighborhoodSource,
    },
    summary: {
      baselineRisk: round(baselineRisk),
      interventionRisk: round(interventionRisk),
      highRiskNeighborhoods: neighborhoods.filter(
        (neighborhood) =>
          neighborhood.riskLevel === 'Extreme' || neighborhood.riskLevel === 'High',
      ).length,
      estimatedErVisits: round(estimatedErVisits),
      preventedErVisits: round(preventedErVisits),
      priorityZones: neighborhoods.slice(0, 3).map((neighborhood) => neighborhood.name),
    },
    generatedAt: new Date().toISOString(),
  }
}
