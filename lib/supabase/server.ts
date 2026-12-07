import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { getSupabaseEnv } from './config'

export async function getSupabaseServerClient() {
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

export function getSupabaseAdminClient() {
  const { url, anonKey, isConfigured } = getSupabaseEnv()
  if (!isConfigured) return null
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  const key = serviceKey && serviceKey !== 'your-service-role-key' ? serviceKey : anonKey
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
