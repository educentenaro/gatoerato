import { GRID } from "@/lib/rl"
import type { Snapshot } from "@/lib/use-game"

function cellColor(v: number, maxAbs: number) {
  if (maxAbs < 1e-6) return "oklch(0.22 0 0)"
  const t = Math.max(-1, Math.min(1, v / maxAbs))
  if (t >= 0) {
    // verde brilhante para valor alto (bom)
    return `oklch(${0.22 + t * 0.45} ${t * 0.22} 145)`
  }
  // vermelho profundo para punição
  const a = -t
  return `oklch(${0.22 + a * 0.35} ${a * 0.22} 27)`
}

export function ValueMap({ snapshot }: { snapshot: Snapshot }) {
  const { valueMap, cat, mouse } = snapshot
  const maxAbs = valueMap.reduce((m, v) => Math.max(m, Math.abs(v)), 0)

  return (
    <div>
      <div
        className="grid overflow-hidden rounded-lg border border-border"
        style={{
          gridTemplateColumns: `repeat(${GRID}, 1fr)`,
          aspectRatio: "1 / 1",
        }}
      >
        {Array.from({ length: GRID * GRID }).map((_, i) => {
          const x = i % GRID
          const y = Math.floor(i / GRID)
          const v = valueMap[y * GRID + x]
          const isCat = cat.x === x && cat.y === y
          const isMouse = mouse.x === x && mouse.y === y
          return (
            <div
              key={i}
              className="relative flex items-center justify-center"
              style={{ backgroundColor: cellColor(v, maxAbs), outline: "0.5px solid var(--border)" }}
              title={v.toFixed(1)}
            >
              {isMouse && (
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: "var(--mouse)", boxShadow: "0 0 6px var(--mouse)" }}
                />
              )}
              {isCat && (
                <span
                  className="absolute inset-1 rounded-sm ring-2"
                  style={{ borderColor: "var(--cat)", boxShadow: "inset 0 0 0 2px var(--cat)" }}
                />
              )}
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <span className="inline-block size-2 rounded-sm" style={{ backgroundColor: "oklch(0.6 0.22 27)" }} />
          Evita (punição)
        </span>
        <span className="flex items-center gap-1">
          Valoriza (recompensa)
          <span className="inline-block size-2 rounded-sm" style={{ backgroundColor: "oklch(0.65 0.22 145)" }} />
        </span>
      </div>
    </div>
  )
}
