export function SidebarSkeleton() {
  return (
    <div className="space-y-2 px-1 py-1" aria-hidden="true">
      {[0, 1, 2, 3].map((row) => (
        <div
          key={row}
          className="px-3 py-2.5 rounded-lg bg-[var(--clavion-surface)] space-y-1.5 animate-pulse"
        >
          <div className="h-3.5 w-3/4 rounded bg-[var(--clavion-border)]" />
          <div className="h-2.5 w-1/2 rounded bg-[var(--clavion-surface-subtle)]" />
        </div>
      ))}
    </div>
  );
}

export function ThreadSkeleton() {
  return (
    <div className="max-w-[740px] mx-auto px-4 py-10 space-y-8 animate-pulse" aria-hidden="true">
      <div className="flex justify-end">
        <div className="h-12 w-2/3 rounded-2xl bg-[var(--clavion-surface-subtle)]" />
      </div>
      <div className="flex gap-4 items-start">
        <div className="w-7 h-7 rounded-lg bg-[var(--clavion-surface-subtle)] shrink-0" />
        <div className="flex-1 space-y-3">
          <div className="h-3 w-40 rounded bg-[var(--clavion-surface-subtle)]" />
          <div className="h-4 w-full rounded bg-[var(--clavion-surface-subtle)]" />
          <div className="h-4 w-5/6 rounded bg-[var(--clavion-surface-subtle)]" />
          <div className="h-4 w-2/3 rounded bg-[var(--clavion-surface-subtle)]" />
        </div>
      </div>
    </div>
  );
}
