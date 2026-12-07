import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import * as kv from "./kv_store.tsx";
const app = new Hono();

const route = [
  { id: "delhi", name: "New Delhi", state: "Delhi", coordinates: [77.209, 28.6139], date: "Dec 7 · 06:30", mode: "train", duration: "4h 30m", notes: "Meet at New Delhi Railway Station" },
  { id: "jaipur", name: "Jaipur", state: "Rajasthan", coordinates: [75.7873, 26.9124], date: "Dec 7 · 11:00", mode: "cab", duration: "2 nights", notes: "Pink City, hotel near Bani Park" },
  { id: "ajmer", name: "Ajmer", state: "Rajasthan", coordinates: [74.6399, 26.4499], date: "Dec 9 · 09:30", mode: "cab", duration: "3h", notes: "Dargah and lunch stop" },
  { id: "pushkar", name: "Pushkar", state: "Rajasthan", coordinates: [74.5511, 26.4899], date: "Dec 9 · 14:00", mode: "bus", duration: "1 night", notes: "Sunset at Savitri Mata Temple" },
  { id: "udaipur", name: "Udaipur", state: "Rajasthan", coordinates: [73.7125, 24.5854], date: "Dec 11 · 13:00", mode: "flight", duration: "2 nights", notes: "Lake Pichola and old city" },
];

const demoTrip = {
  id: "demo-rajasthan",
  code: "RAJ-724",
  version: 1,
  name: "Rajasthan Road Trip",
  dates: "7–13 December",
  currency: "INR",
  status: "active",
  route,
  members: [
    { id: "aman", name: "Aman", initials: "AK", role: "admin", color: "#F26A4F", joinedAt: "2025-12-07T00:00:00Z" },
    { id: "riya", name: "Riya", initials: "RS", role: "member", color: "#7B61FF", joinedAt: "2025-12-07T00:00:00Z" },
    { id: "karan", name: "Karan", initials: "KM", role: "member", color: "#13A779", joinedAt: "2025-12-07T00:00:00Z" },
    { id: "neha", name: "Neha", initials: "NJ", role: "member", color: "#E0A12D", joinedAt: "2025-12-10T00:00:00Z" },
  ],
  expenses: [
    { id: "e1", title: "Jaipur hotel", amount: 900000, category: "Stay", date: "2025-12-07T12:00:00Z", paidBy: "aman", splitAmong: ["aman", "riya", "karan"], splitType: "equal" },
    { id: "e2", title: "Dinner at Spice Court", amount: 240000, category: "Food", date: "2025-12-08T14:00:00Z", paidBy: "riya", splitAmong: ["aman", "riya", "karan"], splitType: "equal" },
    { id: "e3", title: "Train to Jaipur", amount: 360000, category: "Transport", date: "2025-12-07T05:00:00Z", paidBy: "aman", splitAmong: ["aman", "riya", "karan"], splitType: "equal" },
    { id: "e4", title: "Scooter rental", amount: 120000, category: "Transport", date: "2025-12-10T09:00:00Z", paidBy: "karan", splitAmong: ["aman", "riya", "karan", "neha"], splitType: "equal" },
    { id: "e5", title: "City Palace tickets", amount: 320000, category: "Activities", date: "2025-12-11T10:00:00Z", paidBy: "neha", splitAmong: ["aman", "riya", "karan", "neha"], splitType: "equal" },
    { id: "e6", title: "Pushkar café", amount: 180000, category: "Food", date: "2025-12-09T16:00:00Z", paidBy: "riya", splitAmong: ["aman", "riya", "karan"], splitType: "equal" },
  ],
  updatedAt: new Date().toISOString(),
};

// Enable logger
app.use('*', logger(console.log));

// Enable CORS for all routes and methods
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
);

// Health check endpoint
app.get("/make-server-b37ca1b4/health", (c) => {
  return c.json({ status: "ok" });
});

app.get("/make-server-b37ca1b4/trips/:id", async (c) => {
  const id = c.req.param("id");
  let trip = await kv.get(`trip:${id}`);
  if (!trip && id === "demo-rajasthan") {
    trip = demoTrip;
    await kv.set(`trip:${id}`, trip);
  }
  return trip ? c.json({ trip }) : c.json({ error: "Trip not found" }, 404);
});

app.put("/make-server-b37ca1b4/trips/:id", async (c) => {
  const id = c.req.param("id");
  const incoming = await c.req.json();
  if (!incoming?.name || !Array.isArray(incoming.route) || !Array.isArray(incoming.expenses)) {
    return c.json({ error: "Invalid trip payload" }, 400);
  }
  const existing = await kv.get(`trip:${id}`);
  const trip = {
    ...incoming,
    id,
    version: Math.max(Number(existing?.version || 0) + 1, Number(incoming.version || 0) + 1),
    updatedAt: new Date().toISOString(),
  };
  await kv.set(`trip:${id}`, trip);
  return c.json({ trip });
});

app.post("/make-server-b37ca1b4/suggest", async (c) => {
  const { stop, interests = "culture, local food, scenic places" } = await c.req.json();
  if (!stop) return c.json({ error: "A stop is required" }, 400);
  const apiKey = Deno.env.get("APP_GEMINI_API_KEY");
  if (!apiKey) {
    return c.json({ suggestions: [`Explore ${stop}'s old city early morning`, "Try a highly-rated local thali", "Save sunset for a scenic viewpoint"], source: "fallback" });
  }
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-lite:generateContent?key=${apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: `Suggest exactly 3 concise, practical group-trip activities in ${stop} for travelers interested in ${interests}. Return only a JSON array of strings. Avoid prices and factual claims that could quickly become outdated.` }] }] }),
    });
    if (!response.ok) throw new Error("Gemini unavailable");
    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
    const clean = text.replace(/```json|```/g, "").trim();
    return c.json({ suggestions: JSON.parse(clean), source: "gemini" });
  } catch {
    return c.json({ suggestions: [`Explore ${stop}'s old city early morning`, "Try a highly-rated local thali", "Save sunset for a scenic viewpoint"], source: "fallback" });
  }
});

Deno.serve(app.fetch);
