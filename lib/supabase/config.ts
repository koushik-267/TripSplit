export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || ''
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || ''

  const hasValidUrl =
    Boolean(url) &&
    url.startsWith('https://') &&
    !url.includes('YOUR_PROJECT_ID')
  const hasValidAnon =
    Boolean(anonKey) &&
    anonKey !== 'your-public-anon-key' &&
    anonKey.length > 20

  return {
    url,
    anonKey,
    isConfigured: hasValidUrl && hasValidAnon,
  }
}
