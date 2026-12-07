import { NextResponse } from 'next/server'
import { getSupabaseEnv } from '@/lib/supabase/config'

export async function GET() {
  const { isConfigured } = getSupabaseEnv()
  const hasGemini = Boolean((process.env.GEMINI_API_KEY || process.env.APP_GEMINI_API_KEY)?.trim())
  return NextResponse.json({
    status: 'ok',
    supabaseConfigured: isConfigured,
    geminiConfigured: hasGemini,
    maps: 'openfreemap-free-tier',
    timestamp: new Date().toISOString(),
  })
}
