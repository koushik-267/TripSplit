export type GeocodePlace = {
  name: string
  state: string
  coordinates: [number, number]
}

const KNOWN_PLACES: Record<string, GeocodePlace> = {
  delhi: { name: 'New Delhi', state: 'Delhi, India', coordinates: [77.209, 28.6139] },
  'new delhi': { name: 'New Delhi', state: 'Delhi, India', coordinates: [77.209, 28.6139] },
  jaipur: { name: 'Jaipur', state: 'Rajasthan, India', coordinates: [75.7873, 26.9124] },
  ajmer: { name: 'Ajmer', state: 'Rajasthan, India', coordinates: [74.6399, 26.4499] },
  pushkar: { name: 'Pushkar', state: 'Rajasthan, India', coordinates: [74.5511, 26.4899] },
  udaipur: { name: 'Udaipur', state: 'Rajasthan, India', coordinates: [73.7125, 24.5854] },
  jodhpur: { name: 'Jodhpur', state: 'Rajasthan, India', coordinates: [73.0243, 26.2389] },
  jaisalmer: { name: 'Jaisalmer', state: 'Rajasthan, India', coordinates: [70.9083, 26.9157] },
  visakhapatnam: { name: 'Visakhapatnam', state: 'Andhra Pradesh, India', coordinates: [83.2185, 17.6868] },
  vizag: { name: 'Visakhapatnam', state: 'Andhra Pradesh, India', coordinates: [83.2185, 17.6868] },
  vijayawada: { name: 'Vijayawada', state: 'Andhra Pradesh, India', coordinates: [80.648, 16.5062] },
  tirupati: { name: 'Tirupati', state: 'Andhra Pradesh, India', coordinates: [79.4192, 13.6288] },
  araku: { name: 'Araku Valley', state: 'Andhra Pradesh, India', coordinates: [82.8775, 18.3273] },
  mumbai: { name: 'Mumbai', state: 'Maharashtra, India', coordinates: [72.8777, 19.076] },
  pune: { name: 'Pune', state: 'Maharashtra, India', coordinates: [73.8567, 18.5204] },
  goa: { name: 'Panaji, Goa', state: 'Goa, India', coordinates: [73.8278, 15.4909] },
  bengaluru: { name: 'Bengaluru', state: 'Karnataka, India', coordinates: [77.5946, 12.9716] },
  bangalore: { name: 'Bengaluru', state: 'Karnataka, India', coordinates: [77.5946, 12.9716] },
  mysuru: { name: 'Mysuru', state: 'Karnataka, India', coordinates: [76.6394, 12.2958] },
  coorg: { name: 'Madikeri, Coorg', state: 'Karnataka, India', coordinates: [75.7382, 12.4244] },
  hyderabad: { name: 'Hyderabad', state: 'Telangana, India', coordinates: [78.4867, 17.385] },
  chennai: { name: 'Chennai', state: 'Tamil Nadu, India', coordinates: [80.2707, 13.0827] },
  ooty: { name: 'Ooty', state: 'Tamil Nadu, India', coordinates: [76.695, 11.4102] },
  pondicherry: { name: 'Puducherry', state: 'Puducherry, India', coordinates: [79.8083, 11.9416] },
  kochi: { name: 'Kochi', state: 'Kerala, India', coordinates: [76.2673, 9.9312] },
  munnar: { name: 'Munnar', state: 'Kerala, India', coordinates: [77.0595, 10.0889] },
  alleppey: { name: 'Alappuzha', state: 'Kerala, India', coordinates: [76.3388, 9.4981] },
  kolkata: { name: 'Kolkata', state: 'West Bengal, India', coordinates: [88.3639, 22.5726] },
  darjeeling: { name: 'Darjeeling', state: 'West Bengal, India', coordinates: [88.2627, 27.041] },
  gangtok: { name: 'Gangtok', state: 'Sikkim, India', coordinates: [88.6138, 27.3314] },
  patna: { name: 'Patna', state: 'Bihar, India', coordinates: [85.1376, 25.5941] },
  varanasi: { name: 'Varanasi', state: 'Uttar Pradesh, India', coordinates: [82.9739, 25.3176] },
  agra: { name: 'Agra', state: 'Uttar Pradesh, India', coordinates: [78.0081, 27.1767] },
  rishikesh: { name: 'Rishikesh', state: 'Uttarakhand, India', coordinates: [78.2676, 30.0869] },
  nainital: { name: 'Nainital', state: 'Uttarakhand, India', coordinates: [79.4636, 29.3803] },
  shimla: { name: 'Shimla', state: 'Himachal Pradesh, India', coordinates: [77.1734, 31.1048] },
  manali: { name: 'Manali', state: 'Himachal Pradesh, India', coordinates: [77.1892, 32.2432] },
  leh: { name: 'Leh', state: 'Ladakh, India', coordinates: [77.5771, 34.1526] },
  srinagar: { name: 'Srinagar', state: 'Jammu & Kashmir, India', coordinates: [74.7973, 34.0837] },
  amritsar: { name: 'Amritsar', state: 'Punjab, India', coordinates: [74.8723, 31.634] },
  ahmedabad: { name: 'Ahmedabad', state: 'Gujarat, India', coordinates: [72.5714, 23.0225] },
  london: { name: 'London', state: 'United Kingdom', coordinates: [-0.1276, 51.5072] },
  paris: { name: 'Paris', state: 'France', coordinates: [2.3522, 48.8566] },
  tokyo: { name: 'Tokyo', state: 'Japan', coordinates: [139.6917, 35.6895] },
  singapore: { name: 'Singapore', state: 'Singapore', coordinates: [103.8198, 1.3521] },
  dubai: { name: 'Dubai', state: 'UAE', coordinates: [55.2708, 25.2048] },
  bangkok: { name: 'Bangkok', state: 'Thailand', coordinates: [100.5018, 13.7563] },
  newyork: { name: 'New York', state: 'USA', coordinates: [-74.006, 40.7128] },
  'new york': { name: 'New York', state: 'USA', coordinates: [-74.006, 40.7128] },
}

export async function geocodePlace(query: string): Promise<GeocodePlace[]> {
  const clean = query.trim()
  if (!clean) return []
  const key = clean.toLowerCase()

  const exactLocal = KNOWN_PLACES[key]
  const localMatches = Object.entries(KNOWN_PLACES)
    .filter(([k, val]) => k.includes(key) || val.name.toLowerCase().includes(key))
    .map(([, val]) => val)
  const dedupedLocal = Array.from(new Map(localMatches.map((p) => [p.name, p])).values())

  // If we have an exact well-known city match, return it immediately as first result and also query Nominatim if needed
  if (exactLocal) {
    return [exactLocal]
  }

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 4000)
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(clean)}&format=jsonv2&addressdetails=1&limit=6`
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'TripSplit/1.0 (collaborative-trip-planner)',
        Accept: 'application/json',
      },
      signal: controller.signal,
      cache: 'no-store',
    })
    clearTimeout(timer)
    if (res.ok) {
      const items = (await res.json()) as Array<{
        display_name: string
        lon: string
        lat: string
        name?: string
        addresstype?: string
        importance?: number
        address?: { city?: string; town?: string; village?: string; state?: string; country?: string }
      }>
      if (Array.isArray(items) && items.length > 0) {
        // Prioritize cities/towns/administrative places over tiny streets
        const sorted = [...items].sort((a, b) => (b.importance ?? 0) - (a.importance ?? 0))
        const mapped = sorted.map((item) => {
          const shortName =
            item.name ||
            item.address?.city ||
            item.address?.town ||
            item.address?.village ||
            item.display_name.split(',')[0].trim()
          const regionParts = [item.address?.state, item.address?.country].filter(Boolean)
          const state = regionParts.join(', ') || 'Destination'
          return {
            name: shortName,
            state,
            coordinates: [Number(Number(item.lon).toFixed(4)), Number(Number(item.lat).toFixed(4))] as [number, number],
          }
        })
        return Array.from(new Map(mapped.map((p) => [`${p.name}-${p.state}`, p])).values())
      }
    }
  } catch {
    // Graceful fallback below
  }

  if (dedupedLocal.length > 0) return dedupedLocal.slice(0, 5)

  return [
    {
      name: clean,
      state: 'Custom stop',
      coordinates: [77.209, 24.5],
    },
  ]
}
