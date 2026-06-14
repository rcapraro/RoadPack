export default function Loading() {
  return (
    <div className="flex flex-col gap-5">
      <div className="h-12 w-64 animate-pulse rounded-md bg-muted" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-20 animate-pulse rounded-lg bg-muted" />
        ))}
        {/* Wide "increments by status" card rendered below the metric cards. */}
        <div className="col-span-2 h-24 animate-pulse rounded-lg bg-muted md:col-span-3 xl:col-span-6" />
      </div>
      {/* Toolbar: filters + view toggle + action buttons. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="h-9 w-72 animate-pulse rounded-md bg-muted" />
        <div className="flex items-center gap-2">
          <div className="h-9 w-32 animate-pulse rounded-md bg-muted" />
          <div className="h-9 w-24 animate-pulse rounded-md bg-muted" />
          <div className="h-9 w-28 animate-pulse rounded-md bg-muted" />
        </div>
      </div>
      <div className="h-[420px] animate-pulse rounded-lg bg-muted" />
    </div>
  );
}
