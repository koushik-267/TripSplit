import { NextResponse } from 'next/server'
import type { StopSuggestionResult } from '@/lib/types'

function buildFallback(stop: string, nextStop?: string): StopSuggestionResult {
  const places = [
    `Walk ${stop}'s historic core or main promenade before 9:00 AM to beat crowds`,
    `Visit a signature landmark or viewpoint in ${stop} around golden hour`,
    `Pick up local crafts or sunset coffee near the central market in ${stop}`,
  ]
  const food = [
    `Try a popular regional thali or signature street snack in ${stop}`,
    `Look for a busy neighborhood breakfast café favored by locals`,
  ]
  const travelTip = nextStop
    ? `Leave a 30-minute buffer before departing ${stop} toward ${nextStop} and split group tickets in advance.`
    : `Confirm group luggage & shared checkout times early in ${stop}.`

  return {
    places,
    food,
    travelTip,
    suggestions: [...places.slice(0, 2), ...food.slice(0, 1), travelTip],
    source: 'fallback',
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { stop?: string; nextStop?: string; interests?: string }
    const stop = body.stop?.trim()
    if (!stop) {
      return NextResponse.json({ error: 'A stop name is required.' }, { status: 400 })
    }

    const apiKey = (process.env.GEMINI_API_KEY || process.env.APP_GEMINI_API_KEY)?.trim()
    if (!apiKey || apiKey === 'your-gemini-api-key') {
      return NextResponse.json(buildFallback(stop, body.nextStop))
    }

    const interests = body.interests?.trim() || 'culture, local food, scenic places'
    const prompt = `You are a concise travel assistant for a group trip planner.
For the stop "${stop}"${body.nextStop ? ` (heading next to "${body.nextStop}")` : ''}, with traveler interests: ${interests}.
Return strictly valid JSON with this exact shape:
{
  "places": ["2 short practical places/activities to visit"],
  "food": ["2 short must-try local dishes or food spots"],
  "travelTip": "1 short practical group travel/timing tip"
}
Avoid inventing exact ticket prices or opening hours that change frequently.`

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.6 },
        }),
        signal: controller.signal,
      },
    )
    clearTimeout(timer)

    if (!response.ok) {
      return NextResponse.json(buildFallback(stop, body.nextStop))
    }

    const data = await response.json()
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}'
    const clean = rawText.replace(/```json|```/g, '').trim()
    const parsed = JSON.parse(clean) as { places?: string[]; food?: string[]; travelTip?: string }

    const places = Array.isArray(parsed.places) && parsed.places.length ? parsed.places.slice(0, 3) : buildFallback(stop).places
    const food = Array.isArray(parsed.food) && parsed.food.length ? parsed.food.slice(0, 2) : buildFallback(stop).food
    const travelTip = typeof parsed.travelTip === 'string' && parsed.travelTip.trim() ? parsed.travelTip.trim() : buildFallback(stop, body.nextStop).travelTip

    return NextResponse.json({
      places,
      food,
      travelTip,
      suggestions: [...places, ...food, travelTip],
      source: 'gemini',
    } satisfies StopSuggestionResult)
  } catch {
    return NextResponse.json(buildFallback('your stop'))
  }
}
