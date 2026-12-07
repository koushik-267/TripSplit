import type { Metadata } from 'next'
import { WorkspaceProvider } from '@/components/WorkspaceProvider'
import './globals.css'

export const metadata: Metadata = {
  title: 'TripSplit — Plan Together, Settle Simply',
  description:
    'Collaborative group trip planner with multi-stop routes, free interactive maps, Gemini stop ideas, and deterministic expense settlement.',
}

const themeBootScript = `
try {
  var saved = localStorage.getItem('tripsplit-theme');
  var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
} catch (e) {}
`

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body>
        <WorkspaceProvider>{children}</WorkspaceProvider>
      </body>
    </html>
  )
}
