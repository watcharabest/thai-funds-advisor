export default function DashboardLoading() {
  return (
    <div className="min-h-screen bg-[#09090B]">
      <div className="h-[65px] border-b border-zinc-800/80 bg-[#0B0D11]/85" />
      <main className="mx-auto w-full max-w-7xl px-5 py-6 pb-24 sm:px-6 sm:pb-8">
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-[72px] animate-pulse rounded-xl border border-zinc-800 bg-[#111215]"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-8">
            <div className="h-72 animate-pulse rounded-xl border border-zinc-800 bg-[#111215]" />
            <div className="h-72 animate-pulse rounded-xl border border-zinc-800 bg-[#111215]" />
          </div>
          <div className="space-y-4 xl:col-span-4">
            <div className="h-44 animate-pulse rounded-xl border border-zinc-800 bg-[#111215]" />
            <div className="h-48 animate-pulse rounded-xl border border-zinc-800 bg-[#111215]" />
          </div>
        </div>
      </main>
    </div>
  );
}
