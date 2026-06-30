import type { RewardEvent, Snapshot } from "@/lib/use-game"

const KIND_STYLES: Record<RewardEvent["kind"], string> = {
  great: "text-[oklch(0.8_0.18_145)]",
  good: "text-[oklch(0.75_0.15_145)]",
  bad: "text-[oklch(0.7_0.2_27)]",
  neutral: "text-muted-foreground",
}

export function RewardLog({ snapshot }: { snapshot: Snapshot }) {
  const { events } = snapshot
  return (
    <div className="flex max-h-64 flex-col gap-1 overflow-y-auto pr-1">
      {events.length === 0 && (
        <p className="py-6 text-center text-xs text-muted-foreground">
          Inicie o jogo para ver as recompensas da IA aparecerem aqui.
        </p>
      )}
      {events.map((e) => (
        <div
          key={e.id}
          className="flex items-center justify-between rounded-md border border-border bg-background/40 px-2.5 py-1.5 text-xs"
        >
          <span className="flex items-center gap-2 truncate">
            <span className="shrink-0 rounded bg-muted px-1 py-0.5 text-[10px] tabular-nums text-muted-foreground">
              ep {e.ep}
            </span>
            <span className="truncate text-foreground/90">{e.label}</span>
          </span>
          <span className={`shrink-0 font-mono font-semibold tabular-nums ${KIND_STYLES[e.kind]}`}>
            {e.value > 0 ? "+" : ""}
            {e.value}
          </span>
        </div>
      ))}
    </div>
  )
}
