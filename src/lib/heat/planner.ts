import type { ActionPlanRequest, ActionPlanResponse } from './types'

type ChatCompletionResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string
      }>
    }
  }>
}

function normalizeModelName(model: string) {
  return model
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/^models\//, '')
}

function splitModelList(value: string | undefined) {
  if (!value) return []
  return value
    .split(',')
    .map((model) => normalizeModelName(model))
    .filter((model) => model.length > 0)
}

function getCandidateModels() {
  const fromList = splitModelList(process.env.GEMINI_MODELS)

  if (fromList.length > 0) {
    return fromList
  }

  const fromSingle = splitModelList(process.env.GEMINI_MODEL)
  if (fromSingle.length > 0) {
    return fromSingle
  }

  return ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-flash-latest']
}

function renderTemplatePlan(request: ActionPlanRequest): {
  playbook: string
  checklist: string[]
} {
  const { scenario, constraints } = request
  const highRiskZones = scenario.neighborhoods
    .filter((neighborhood) => neighborhood.adjustedScore >= 60)
    .slice(0, 4)

  const channelList = constraints.communicationChannels.join(', ')
  const playbook = [
    `## Situation Snapshot`,
    `- City: ${scenario.city.name}, ${scenario.city.country}`,
    `- Forecast heat load: ${scenario.weather.temperatureC} C / ${scenario.weather.humidityPct}% humidity / AQI ${scenario.weather.aqi}`,
    `- Current intervention risk index: ${scenario.summary.interventionRisk}/100`,
    `- Estimated heat ER visits (72h): ${scenario.summary.estimatedErVisits}`,
    `- Priority zones: ${scenario.summary.priorityZones.join(', ')}`,
    ``,
    `## First 6 Hours`,
    `1. Activate heat command center and assign ${constraints.volunteerTeams} volunteer teams to the top-risk neighborhoods.`,
    `2. Open temporary cooling shelters near ${highRiskZones.map((zone) => zone.name).join(', ')}.`,
    `3. Push multilingual alerts on ${channelList} with nearest cooling-point lookup instructions.`,
    ``,
    `## 6-24 Hours`,
    `1. Deploy ${scenario.input.mobileClinics} mobile clinics for hydration checks and chronic-condition triage.`,
    `2. Prioritize power backup inspections where grid stress exceeds ${scenario.input.gridStressPct}%.`,
    `3. Trigger SMS follow-ups for seniors and households marked as medically vulnerable.`,
    ``,
    `## 24-72 Hours`,
    `1. Shift transport support to neighborhoods with travel-time barriers to hospitals.`,
    `2. Publish zone-level risk updates every 6 hours and recalibrate cooling center load balancing.`,
    `3. Track avoided heat injuries and compare against baseline for funding reports.`,
    ``,
    `## Equity Guardrails`,
    `- Reserve at least 35% of outbound outreach for low-income districts.`,
    `- Keep walk-time to cooling assets below 20 minutes for high-risk residents.`,
    `- Publish open metrics: ER visits, outreach reach, and shelter occupancy.`,
    ``,
    `## Budget Framing`,
    `- Maximum budget provided: USD ${constraints.maxBudgetUsd.toLocaleString()}`,
    `- Suggested split: 45% operations, 30% clinical response, 15% transport, 10% communications.`,
  ].join('\n')

  const checklist = [
    `Open ${scenario.input.extraCoolingCenters + 2} cooling sites in or near ${scenario.summary.priorityZones[0]}`,
    `Assign outreach crews to cover at least ${scenario.input.outreachCoveragePct}% of vulnerable households`,
    `Stand up hourly dashboard updates for heat index, shelter load, and ER pressure`,
    `Publish one clear public advisory every 6 hours across ${channelList}`,
  ]

  return { playbook, checklist }
}

async function requestGeminiPlan(
  request: ActionPlanRequest,
): Promise<{ text: string | null; error: string | null; model: string | null }> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return { text: null, error: 'missing GEMINI_API_KEY', model: null }

  const candidateModels = getCandidateModels()
  const cityDigest = {
    city: `${request.scenario.city.name}, ${request.scenario.city.country}`,
    weather: request.scenario.weather,
    summary: request.scenario.summary,
    topRiskNeighborhoods: request.scenario.neighborhoods.slice(0, 5).map((zone) => ({
      name: zone.name,
      adjustedRisk: zone.adjustedScore,
      vulnerability: zone.vulnerability,
      drivers: zone.drivers,
      population: zone.population,
    })),
    constraints: request.constraints,
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 12000)
  const errors: string[] = []

  try {
    for (const model of candidateModels) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: 'You are an emergency operations planner. Return concise markdown with sections: Situation, Operational Priorities, 72-Hour Timeline, Public Messaging, and Equity Metrics.',
              },
            ],
          },
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 900,
          },
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Generate a municipal heat response playbook for this scenario:\n${JSON.stringify(cityDigest, null, 2)}`,
                },
              ],
            },
          ],
        }),
      },
      )

      if (!response.ok) {
        const errorText = await response.text()
        const compact = errorText.replace(/\s+/g, ' ').slice(0, 240)
        errors.push(
          `${model} => status ${response.status}: ${compact || 'no body'}`,
        )
        continue
      }

      const payload = (await response.json()) as ChatCompletionResponse
      const rawParts = payload.candidates?.[0]?.content?.parts ?? []
      const merged = rawParts
        .map((part) => (typeof part.text === 'string' ? part.text : ''))
        .join('\n')
        .trim()

      if (merged.length > 0) {
        return {
          text: merged,
          error: null,
          model,
        }
      }

      errors.push(`${model} => empty model response`)
    }

    return {
      text: null,
      error:
        errors.length > 0 ? errors.join(' | ') : 'all configured models failed',
      model: null,
    }
  } catch (error) {
    return {
      text: null,
      error: error instanceof Error ? error.message : 'unknown request error',
      model: null,
    }
  } finally {
    clearTimeout(timeout)
  }
}

export async function generateActionPlan(
  request: ActionPlanRequest,
): Promise<ActionPlanResponse> {
  const fallback = renderTemplatePlan(request)
  const aiPlan = await requestGeminiPlan(request)

  if (aiPlan.text) {
    return {
      source: 'gemini',
      model: aiPlan.model ?? undefined,
      generatedAt: new Date().toISOString(),
      playbook: aiPlan.text,
      checklist: fallback.checklist,
    }
  }

  return {
    source: 'template',
    generatedAt: new Date().toISOString(),
    playbook: fallback.playbook,
    checklist: fallback.checklist,
    note: process.env.GEMINI_API_KEY
      ? `Gemini generation failed and fallback was used. Tried: ${getCandidateModels().join(', ')}. Reason: ${aiPlan.error || 'unknown'}`
      : 'Set GEMINI_API_KEY to enable Gemini-generated action plans.',
  }
}
