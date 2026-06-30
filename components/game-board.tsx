import { GRID } from "@/lib/rl"
import type { Snapshot } from "@/lib/use-game"

function pct(v: number) {
  return `${((v + 0.5) / GRID) * 100}%`
}

export function GameBoard({ snapshot }: { snapshot: Snapshot }) {
  const { cat, mouse, cheeses, trail } = snapshot

  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-border bg-card shadow-[0_0_40px_-12px_var(--neon)]">
      {/* grade */}
      <div
        className="absolute inset-0 grid"
        style={{
          gridTemplateColumns: `repeat(${GRID}, 1fr)`,
          gridTemplateRows: `repeat(${GRID}, 1fr)`,
        }}
        aria-hidden="true"
      >
        {Array.from({ length: GRID * GRID }).map((_, i) => {
          const cx = i % GRID
          const cy = Math.floor(i / GRID)
          const dark = (cx + cy) % 2 === 0
          return (
            <div
              key={i}
              className={dark ? "bg-background/40" : "bg-background/10"}
              style={{ borderRight: "1px solid var(--border)", borderBottom: "1px solid var(--border)" }}
            />
          )
        })}
      </div>

      {/* trilha do gato */}
      {trail.map((p, i) => (
        <span
          key={`t-${i}`}
          className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            left: pct(p.x),
            top: pct(p.y),
            backgroundColor: "var(--cat)",
            opacity: ((i + 1) / trail.length) * 0.4,
          }}
          aria-hidden="true"
        />
      ))}

      {/* queijos */}
      {cheeses.map((c, i) => (
        <span
          key={`c-${i}`}
          className="absolute size-[7%] -translate-x-1/2 -translate-y-1/2 rounded-full ring-2"
          style={{
            left: pct(c.x),
            top: pct(c.y),
            backgroundColor: "var(--cheese)",
            boxShadow: "0 0 10px -1px var(--cheese)",
          }}
          role="img"
          aria-label="queijo"
        />
      ))}

      {/* rato */}
      <img
        src="/rato.jpg"
        alt="rato (você)"
        className="absolute size-[10%] -translate-x-1/2 -translate-y-1/2 rounded-md border-2 object-cover transition-all duration-200 ease-out"
        style={{
          left: pct(mouse.x),
          top: pct(mouse.y),
          borderColor: "var(--mouse)",
          boxShadow: "0 0 16px -2px var(--mouse)",
        }}
      />

      {/* gato */}
      <img
        src="/gato.jpg"
        alt="gato (IA)"
        className="absolute size-[10%] -translate-x-1/2 -translate-y-1/2 rounded-md border-2 object-cover transition-all duration-150 ease-out"
        style={{
          left: pct(cat.x),
          top: pct(cat.y),
          borderColor: "var(--cat)",
          boxShadow: "0 0 18px -1px var(--cat)",
        }}
      />
    </div>
  )
}
