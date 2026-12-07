import { createServerClient } from '@supabase/ssr'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { getSupabaseEnv } from './config'

export async function getSupabaseServerClient(): Promise<SupabaseClient | null> {
  const { url, anonKey, isConfigured } = getSupabaseEnv()
  if (!isConfigured) return null

  const cookieStore = await cookies()
  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // Called from a Server Component where cookies cannot be mutated.
        }
      },
    },
  })
}

export async function getSupabaseWriteClient(): Promise<{ client: SupabaseClient | null; isServiceRole: boolean }> {
  const { url, isConfigured } = getSupabaseEnv()
  if (!isConfigured) return { client: null, isServiceRole: false }

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (serviceKey && serviceKey !== 'your-service-role-key' && serviceKey.length > 20) {
    return {
      client: createClient(url, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
      isServiceRole: true,
    }
  }

  // Fallback to authenticated user SSR client so RLS sees auth.uid()
  const ssr = await getSupabaseServerClient()
  return { client: ssr, isServiceRole: false }
}
