import PublisherSidebar from '@/components/PublisherSidebar'
import KeepSignedIn from '@/components/KeepSignedIn'

export default function PublisherLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen w-full bg-paper-2 text-ink">
      <KeepSignedIn role="publisher" />
      <PublisherSidebar />
      <main className="flex-1 min-w-0 min-h-screen p-4 pt-20 pb-24 lg:pt-8 lg:pb-8 lg:p-8">
        <div className="mx-auto max-w-7xl">
          {children}
        </div>
      </main>
    </div>
  )
}
