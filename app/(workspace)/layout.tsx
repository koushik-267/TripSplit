import { Suspense } from 'react'
import WorkspaceShell from '@/components/WorkspaceShell'

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <WorkspaceShell>{children}</WorkspaceShell>
    </Suspense>
  )
}
