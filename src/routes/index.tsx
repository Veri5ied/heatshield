import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import {
  AlertTriangle,
  Gauge,
  HeartPulse,
  MapPinned,
  ShieldPlus,
  Sparkles,
} from 'lucide-react'

import {
  DEFAULT_SCENARIO_INPUT,
  SEED_CITY_OPTIONS,
  toCustomCityId,
} from '@/lib/heat/data'
import { generateActionPlan } from '@/lib/heat/planner'
import { normalizeScenarioInput, simulateScenario } from '@/lib/heat/scoring'
import type {
  ActionPlanResponse,
  CitySearchResult,
  CityId,
  RiskLevel,
  ScenarioInput,
  ScenarioOutput,
} from '@/lib/heat/types'

const cityOptions = SEED_CITY_OPTIONS

const runScenario = createServerFn({ method: 'POST' })
  .inputValidator((input: ScenarioInput) => normalizeScenarioInput(input))
  .handler(async ({ data }) => simulateScenario(data))

const searchCities = createServerFn({ method: 'POST' })
  .inputValidator((input: { query: string }) => ({
    query: input.query.trim().slice(0, 80),
  }))
  .handler(async ({ data }) => {
    if (data.query.length < 2) return [] as CitySearchResult[]

    try {
      const response = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(data.query)}&count=8&language=en&format=json`,
      )
      if (!response.ok) return [] as CitySearchResult[]

      const payload = (await response.json()) as {
        results?: Array<{
          name?: string
          country?: string
          admin1?: string
          latitude?: number
          longitude?: number
        }>
      }

      return (payload.results ?? [])
        .filter(
          (item) =>
            typeof item.name === 'string' &&
            typeof item.country === 'string' &&
            typeof item.latitude === 'number' &&
            typeof item.longitude === 'number',
        )
        .map((item) => {
          const cityName =
            item.admin1 && item.admin1 !== item.name
              ? `${item.name}, ${item.admin1}`
              : (item.name as string)

          return {
            id: toCustomCityId(cityName, item.latitude as number, item.longitude as number),
            name: cityName,
            country: item.country as string,
            lat: item.latitude as number,
            lon: item.longitude as number,
          }
        })
        .slice(0, 8)
    } catch {
      return [] as CitySearchResult[]
    }
  })

type PlaybookInput = {
  scenarioInput: ScenarioInput
  volunteerTeams: number
  maxBudgetUsd: number
  communicationChannels: string[]
}

const generatePlaybook = createServerFn({ method: 'POST' })
  .inputValidator((input: PlaybookInput) => ({
    scenarioInput: normalizeScenarioInput(input.scenarioInput),
    volunteerTeams: Math.max(1, Math.min(40, Math.round(input.volunteerTeams))),
    maxBudgetUsd: Math.max(10000, Math.min(2000000, Math.round(input.maxBudgetUsd))),
    communicationChannels: Array.isArray(input.communicationChannels)
      ? input.communicationChannels
          .filter((channel) => typeof channel === 'string' && channel.trim().length > 0)
          .slice(0, 6)
      : ['SMS', 'Community Radio', 'Social Media'],
  }))
  .handler(async ({ data }) => {
    const scenario = await simulateScenario(data.scenarioInput)
    return generateActionPlan({
      scenario,
      constraints: {
        volunteerTeams: data.volunteerTeams,
        maxBudgetUsd: data.maxBudgetUsd,
        communicationChannels: data.communicationChannels,
      },
    })
  })

export const Route = createFileRoute('/')({
  loader: () => runScenario({ data: DEFAULT_SCENARIO_INPUT }),
  component: HeatShieldPage,
})

function HeatShieldPage() {
  const initialScenario = Route.useLoaderData()
  const [scenarioInput, setScenarioInput] = useState<ScenarioInput>(initialScenario.input)
  const [scenario, setScenario] = useState<ScenarioOutput>(initialScenario)
  const [selectedZoneId, setSelectedZoneId] = useState<string>(
    initialScenario.neighborhoods[0]?.id ?? '',
  )
  const [isRunningScenario, setIsRunningScenario] = useState(false)
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false)
  const [isSearchingCities, setIsSearchingCities] = useState(false)
  const [cityQuery, setCityQuery] = useState('')
  const [cityResults, setCityResults] = useState<CitySearchResult[]>([])
  const [volunteerTeams, setVolunteerTeams] = useState(14)
  const [maxBudgetUsd, setMaxBudgetUsd] = useState(240000)
  const [plan, setPlan] = useState<ActionPlanResponse | null>(null)

  const selectedNeighborhood = useMemo(
    () =>
      scenario.neighborhoods.find((neighborhood) => neighborhood.id === selectedZoneId) ??
      scenario.neighborhoods[0] ??
      null,
    [scenario.neighborhoods, selectedZoneId],
  )

  const applyScenario = async () => {
    setIsRunningScenario(true)
    try {
      const next = await runScenario({ data: scenarioInput })
      setScenario(next)
      setSelectedZoneId(next.neighborhoods[0]?.id ?? '')
      setPlan(null)
    } finally {
      setIsRunningScenario(false)
    }
  }

  const generatePlan = async () => {
    setIsGeneratingPlan(true)
    try {
      const nextPlan = await generatePlaybook({
        data: {
          scenarioInput: scenario.input,
          volunteerTeams,
          maxBudgetUsd,
          communicationChannels: ['SMS', 'Community Radio', 'WhatsApp', 'Social Media'],
        },
      })
      setPlan(nextPlan)
    } finally {
      setIsGeneratingPlan(false)
    }
  }

  const runCitySearch = async () => {
    setIsSearchingCities(true)
    try {
      const results = await searchCities({ data: { query: cityQuery } })
      setCityResults(results)
    } finally {
      setIsSearchingCities(false)
    }
  }

  const hasCustomCity = scenarioInput.cityId.startsWith('custom-')
  const planMarkdown =
    plan?.playbook ??
    'Click **Generate AI Playbook** to create a full 72-hour operations brief for this scenario.'

  return (
    <main className="heat-page">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <section className="glass-panel reveal-animation mb-8 overflow-hidden p-6 sm:p-8">
          <div className="pointer-events-none absolute -left-24 top-[-120px] h-56 w-56 rounded-full bg-[var(--accent-warm)]/20 blur-3xl" />
          <div className="pointer-events-none absolute -right-24 bottom-[-120px] h-56 w-56 rounded-full bg-[var(--accent-cool)]/25 blur-3xl" />

          <div className="relative grid gap-6 lg:grid-cols-[1.3fr,1fr] lg:items-end">
            <div>
              <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                <ShieldPlus className="h-3.5 w-3.5 text-[var(--accent-warm)]" />
                Frostbyte 2026 | Live Ops Demo
              </p>
              <h1 className="font-display text-4xl leading-tight text-[var(--text)] sm:text-5xl">
                HeatShield AI
              </h1>
              <p className="mt-3 max-w-2xl text-base text-[var(--muted)] sm:text-lg">
                HeatShield is a real-time heat emergency platform that combines live weather,
                open map intelligence, and AI operations planning to protect the neighborhoods
                at highest risk.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <MetricCard
                icon={<Gauge className="h-4 w-4" />}
                label="Intervention Risk"
                value={`${scenario.summary.interventionRisk}`}
                suffix="/100"
              />
              <MetricCard
                icon={<AlertTriangle className="h-4 w-4" />}
                label="High-Risk Zones"
                value={`${scenario.summary.highRiskNeighborhoods}`}
              />
              <MetricCard
                icon={<HeartPulse className="h-4 w-4" />}
                label="ER Visits (72h)"
                value={`${scenario.summary.estimatedErVisits}`}
              />
              <MetricCard
                icon={<Sparkles className="h-4 w-4" />}
                label="Prevented Cases"
                value={`${scenario.summary.preventedErVisits}`}
              />
            </div>
          </div>
        </section>

        <section className="mb-8 grid gap-6 xl:grid-cols-[1fr,1.65fr]">
          <div className="glass-panel reveal-animation p-6">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-display text-2xl text-[var(--text)]">Scenario Controls</h2>
              <span className="text-xs uppercase tracking-[0.12em] text-[var(--muted)]">
                City model
              </span>
            </div>

            <label className="mb-4 block text-sm text-[var(--muted)]">
              City
              <select
                className="mt-2 w-full rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-2 text-[var(--text)] outline-none transition focus:border-[var(--accent-cool)]"
                value={scenarioInput.cityId}
                onChange={(event) => {
                  const next = event.target.value as CityId
                  setScenarioInput((current) => ({
                    ...current,
                    cityId: next,
                    cityName: next.startsWith('custom-') ? current.cityName : undefined,
                    country: next.startsWith('custom-') ? current.country : undefined,
                    customLat: next.startsWith('custom-') ? current.customLat : undefined,
                    customLon: next.startsWith('custom-') ? current.customLon : undefined,
                  }))
                }}
              >
                {cityOptions.map((city) => (
                  <option key={city.id} value={city.id}>
                    {city.name}, {city.country}
                  </option>
                ))}
                {hasCustomCity ? (
                  <option value={scenarioInput.cityId}>
                    {scenarioInput.cityName || 'Custom city'},{' '}
                    {scenarioInput.country || 'Unknown'} (Custom)
                  </option>
                ) : null}
              </select>
            </label>

            <div className="mb-4 rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] p-3">
              <p className="text-xs uppercase tracking-[0.1em] text-[var(--muted)]">
                Add any city
              </p>
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  className="w-full rounded-lg border border-[var(--line)] bg-transparent px-3 py-2 text-sm text-[var(--text)] outline-none transition focus:border-[var(--accent-cool)]"
                  placeholder="Search city (e.g. Lagos, Berlin, Sao Paulo)"
                  value={cityQuery}
                  onChange={(event) => setCityQuery(event.target.value)}
                />
                <button
                  type="button"
                  className="rounded-lg bg-[var(--accent-cool)] px-3 py-2 text-sm font-semibold text-[#071a29] transition hover:brightness-95 disabled:opacity-65"
                  onClick={runCitySearch}
                  disabled={isSearchingCities || cityQuery.trim().length < 2}
                >
                  {isSearchingCities ? '...' : 'Find'}
                </button>
              </div>
              {cityResults.length > 0 ? (
                <ul className="mt-2 space-y-1">
                  {cityResults.slice(0, 5).map((cityResult) => (
                    <li key={cityResult.id}>
                      <button
                        type="button"
                        className="w-full rounded-lg border border-[var(--line)] px-2 py-1.5 text-left text-xs text-[var(--text)] transition hover:bg-black/20"
                        onClick={() =>
                          setScenarioInput((current) => ({
                            ...current,
                            cityId: cityResult.id,
                            cityName: cityResult.name,
                            country: cityResult.country,
                            customLat: cityResult.lat,
                            customLon: cityResult.lon,
                          }))
                        }
                      >
                        {cityResult.name}, {cityResult.country}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <RangeControl
              label="Temperature anomaly"
              hint="Additional daytime heat above city baseline"
              min={0}
              max={12}
              step={0.5}
              unit="C"
              value={scenarioInput.temperatureDeltaC}
              onChange={(value) =>
                setScenarioInput((current) => ({ ...current, temperatureDeltaC: value }))
              }
            />
            <RangeControl
              label="Humidity shift"
              hint="Humidity amplification relative to baseline"
              min={-10}
              max={30}
              step={1}
              unit="%"
              value={scenarioInput.humidityDeltaPct}
              onChange={(value) =>
                setScenarioInput((current) => ({ ...current, humidityDeltaPct: value }))
              }
            />
            <RangeControl
              label="Grid stress"
              hint="Power instability and outage probability"
              min={0}
              max={100}
              step={1}
              unit="%"
              value={scenarioInput.gridStressPct}
              onChange={(value) =>
                setScenarioInput((current) => ({ ...current, gridStressPct: value }))
              }
            />
            <RangeControl
              label="Extra cooling centers"
              hint="Temporary heat shelters to deploy"
              min={0}
              max={6}
              step={1}
              value={scenarioInput.extraCoolingCenters}
              onChange={(value) =>
                setScenarioInput((current) => ({
                  ...current,
                  extraCoolingCenters: Math.round(value),
                }))
              }
            />
            <RangeControl
              label="Outreach coverage"
              hint="Vulnerable households reached with alerts"
              min={0}
              max={100}
              step={5}
              unit="%"
              value={scenarioInput.outreachCoveragePct}
              onChange={(value) =>
                setScenarioInput((current) => ({ ...current, outreachCoveragePct: value }))
              }
            />
            <RangeControl
              label="Mobile clinics"
              hint="Rapid-response clinical teams"
              min={0}
              max={6}
              step={1}
              value={scenarioInput.mobileClinics}
              onChange={(value) =>
                setScenarioInput((current) => ({ ...current, mobileClinics: Math.round(value) }))
              }
            />

            <button
              type="button"
              className="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-[var(--accent-warm)] px-4 py-3 font-semibold text-[#1f1910] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-70"
              onClick={applyScenario}
              disabled={isRunningScenario}
            >
              {isRunningScenario ? 'Running scenario...' : 'Run Heat Simulation'}
            </button>
          </div>

          <div className="glass-panel reveal-animation p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl text-[var(--text)]">Neighborhood Risk Map</h2>
                <p className="text-sm text-[var(--muted)]">
                  {scenario.city.name} modeled at {scenario.weather.temperatureC} C,{' '}
                  {scenario.weather.humidityPct}% humidity, AQI {scenario.weather.aqi}
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-1 text-xs text-[var(--muted)]">
                  <MapPinned className="h-3.5 w-3.5" />
                  {scenario.city.summary}
                </span>
                <span className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-1 text-xs text-[var(--muted)]">
                  Data: weather {sourceLabel(scenario.sources.weather)}, neighborhoods{' '}
                  {sourceLabel(scenario.sources.neighborhoods)}
                </span>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-[1.2fr,1fr]">
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-soft)] p-3">
                <svg
                  viewBox="0 0 100 100"
                  className="h-[320px] w-full rounded-xl bg-[radial-gradient(circle_at_top_left,_rgba(250,184,76,0.14),_rgba(8,19,32,0.8)_40%,_rgba(8,19,32,0.95)_100%)]"
                  aria-label="Heat risk neighborhood map"
                >
                  <defs>
                    <pattern id="grid-pattern" width="10" height="10" patternUnits="userSpaceOnUse">
                      <path d="M10 0H0V10" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="0.35" />
                    </pattern>
                  </defs>
                  <rect x="0" y="0" width="100" height="100" fill="url(#grid-pattern)" />
                  {scenario.neighborhoods.map((zone) => {
                    const isSelected = selectedNeighborhood?.id === zone.id
                    return (
                      <g
                        key={zone.id}
                        onClick={() => setSelectedZoneId(zone.id)}
                        className="cursor-pointer"
                      >
                        <circle
                          cx={zone.position.x}
                          cy={zone.position.y}
                          r={isSelected ? 4.4 : 3.5}
                          fill={scoreToColor(zone.adjustedScore)}
                          stroke={isSelected ? '#ffffff' : 'rgba(255,255,255,0.25)'}
                          strokeWidth={isSelected ? 0.8 : 0.4}
                        />
                        <text
                          x={zone.position.x}
                          y={zone.position.y - 5.5}
                          textAnchor="middle"
                          fill="rgba(233,241,249,0.95)"
                          style={{ fontSize: '2.8px', letterSpacing: '0.03em' }}
                        >
                          {zone.name}
                        </text>
                      </g>
                    )
                  })}
                </svg>
              </div>

              <div>
                <h3 className="mb-3 text-sm uppercase tracking-[0.12em] text-[var(--muted)]">
                  Risk ranking
                </h3>
                <ul className="space-y-2">
                  {scenario.neighborhoods.map((zone, index) => (
                    <li key={zone.id}>
                      <button
                        type="button"
                        className={`w-full rounded-xl border px-3 py-2 text-left transition ${
                          selectedNeighborhood?.id === zone.id
                            ? 'border-[var(--accent-cool)] bg-[var(--surface-soft)]'
                            : 'border-[var(--line)] bg-transparent hover:bg-[var(--surface-soft)]'
                        }`}
                        onClick={() => setSelectedZoneId(zone.id)}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm text-[var(--text)]">
                            {index + 1}. {zone.name}
                          </span>
                          <span className={`risk-badge ${riskLevelClass(zone.riskLevel)}`}>
                            {zone.adjustedScore}
                          </span>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {selectedNeighborhood ? (
              <div className="mt-5 rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display text-xl text-[var(--text)]">
                    {selectedNeighborhood.name}
                  </h3>
                  <span className={`risk-badge ${riskLevelClass(selectedNeighborhood.riskLevel)}`}>
                    {selectedNeighborhood.riskLevel}
                  </span>
                </div>
                <div className="mt-3 grid gap-3 text-sm sm:grid-cols-4">
                  <DataPoint label="Population" value={selectedNeighborhood.population.toLocaleString()} />
                  <DataPoint label="Vulnerability" value={`${selectedNeighborhood.vulnerability}`} />
                  <DataPoint label="Risk drop" value={`-${selectedNeighborhood.riskDelta}`} />
                  <DataPoint
                    label="Predicted ER visits"
                    value={`${selectedNeighborhood.predictedErVisits}`}
                  />
                </div>
                <p className="mt-3 text-sm text-[var(--muted)]">
                  Main drivers: {selectedNeighborhood.drivers.join(', ')}
                </p>
              </div>
            ) : null}
          </div>
        </section>

        <section className="grid gap-6 xl:grid-cols-[1fr,1.6fr]">
          <div className="glass-panel reveal-animation p-6">
            <h2 className="font-display text-2xl text-[var(--text)]">AI Response Playbook</h2>
            <p className="mt-2 text-sm text-[var(--muted)]">
              Generate a city operations brief for the current scenario using Gemini on the
              server, with a deterministic local fallback if the model is unavailable.
            </p>

            <label className="mt-5 block text-sm text-[var(--muted)]">
              Volunteer teams
              <input
                type="number"
                min={1}
                max={40}
                className="mt-2 w-full rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-2 text-[var(--text)] outline-none transition focus:border-[var(--accent-cool)]"
                value={volunteerTeams}
                onChange={(event) =>
                  setVolunteerTeams(Math.max(1, Math.min(40, Number(event.target.value) || 1)))
                }
              />
            </label>

            <label className="mt-4 block text-sm text-[var(--muted)]">
              Response budget (USD)
              <input
                type="number"
                min={10000}
                max={2000000}
                step={10000}
                className="mt-2 w-full rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-2 text-[var(--text)] outline-none transition focus:border-[var(--accent-cool)]"
                value={maxBudgetUsd}
                onChange={(event) =>
                  setMaxBudgetUsd(
                    Math.max(10000, Math.min(2000000, Number(event.target.value) || 10000)),
                  )
                }
              />
            </label>

            <button
              type="button"
              className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-[var(--accent-cool)] px-4 py-3 font-semibold text-[#071a29] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-70"
              onClick={generatePlan}
              disabled={isGeneratingPlan}
            >
              {isGeneratingPlan ? 'Generating playbook...' : 'Generate AI Playbook'}
            </button>

            <div className="mt-5 rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] p-4">
              <h3 className="mb-2 text-sm uppercase tracking-[0.12em] text-[var(--muted)]">
                Tactical checklist
              </h3>
              <ul className="space-y-2 text-sm text-[var(--text)]">
                {(plan?.checklist ?? [
                  'Run a scenario and generate a playbook to populate tactical actions.',
                ]).map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="mt-1 h-2 w-2 rounded-full bg-[var(--accent-warm)]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="glass-panel reveal-animation p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-display text-2xl text-[var(--text)]">Generated Plan</h2>
              <span className="rounded-full border border-[var(--line)] px-3 py-1 text-xs uppercase tracking-[0.12em] text-[var(--muted)]">
                {plan ? `Source: ${plan.source}${plan.model ? ` (${plan.model})` : ''}` : 'No plan yet'}
              </span>
            </div>

            <article className="min-h-[380px] rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] p-4">
              <div className="markdown-content">
                <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                  {planMarkdown}
                </ReactMarkdown>
              </div>
            </article>

            {plan?.note ? <p className="mt-3 text-sm text-[var(--muted)]">{plan.note}</p> : null}
          </div>
        </section>
      </div>
    </main>
  )
}

type MetricCardProps = {
  icon: React.ReactNode
  label: string
  value: string
  suffix?: string
}

function MetricCard({ icon, label, value, suffix }: MetricCardProps) {
  return (
    <article className="rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] p-3">
      <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-black/20 px-2 py-1 text-[var(--accent-cool)]">
        {icon}
      </div>
      <p className="text-xs uppercase tracking-[0.12em] text-[var(--muted)]">{label}</p>
      <p className="font-display text-3xl leading-none text-[var(--text)]">
        {value}
        {suffix ? <span className="text-sm text-[var(--muted)]">{suffix}</span> : null}
      </p>
    </article>
  )
}

type DataPointProps = {
  label: string
  value: string
}

function DataPoint({ label, value }: DataPointProps) {
  return (
    <div className="rounded-lg border border-[var(--line)] bg-black/10 p-2">
      <p className="text-xs uppercase tracking-[0.1em] text-[var(--muted)]">{label}</p>
      <p className="text-sm text-[var(--text)]">{value}</p>
    </div>
  )
}

type RangeControlProps = {
  label: string
  hint: string
  min: number
  max: number
  step: number
  value: number
  onChange: (value: number) => void
  unit?: string
}

function RangeControl({
  label,
  hint,
  min,
  max,
  step,
  value,
  onChange,
  unit,
}: RangeControlProps) {
  return (
    <label className="mb-4 block">
      <div className="mb-1 flex items-center justify-between gap-3">
        <span className="text-sm text-[var(--text)]">{label}</span>
        <span className="text-sm text-[var(--accent-cool)]">
          {value}
          {unit ? ` ${unit}` : ''}
        </span>
      </div>
      <p className="mb-2 text-xs text-[var(--muted)]">{hint}</p>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[var(--line)] accent-[var(--accent-warm)]"
      />
    </label>
  )
}

function scoreToColor(score: number) {
  if (score >= 75) return '#f97316'
  if (score >= 60) return '#f59e0b'
  if (score >= 40) return '#eab308'
  return '#22d3ee'
}

function riskLevelClass(level: RiskLevel) {
  if (level === 'Extreme') return 'risk-extreme'
  if (level === 'High') return 'risk-high'
  if (level === 'Elevated') return 'risk-elevated'
  return 'risk-guarded'
}

function sourceLabel(source: 'live-open-meteo' | 'live-openstreetmap' | 'fallback-local') {
  if (source === 'live-open-meteo') return 'live-open-meteo'
  if (source === 'live-openstreetmap') return 'live-openstreetmap'
  return 'local-fallback'
}
