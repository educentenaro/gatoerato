"use client"

import { useCallback, useEffect } from "react"
import type { Action } from "@/lib/rl"
import { useGame } from "@/lib/use-game"
import { GameBoard } from "./game-board"
import { ValueMap } from "./value-map"
import { RewardLog } from "./reward-log"

const KEY_TO_ACTION: Record<string, Action> = {
  ArrowUp: 0,
  ArrowDown: 1,
  ArrowLeft: 2,
  ArrowRight: 3,
  w: 0,
  s: 1,
  a: 2,
  d: 3,
  W: 0,
  S: 1,
  A: 2,
  D: 3,
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="rounded-lg border border-border bg-background/40 px-3 py-2">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="font-mono text-lg font-semibold tabular-nums" style={accent ? { color: accent } : undefined}>
        {value}
      </p>
    </div>
  )
}

export function CatMouseGame() {
  const { snapshot, start, pause, setMode, resetAll, setInput } = useGame()
  const { status, mode } = snapshot

  const running = status === "running"

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const a = KEY_TO_ACTION[e.key]
      if (a === undefined) return
      e.preventDefault()
      setInput(a)
      if (statusIsNotRunning()) start()
    }
    const statusIsNotRunning = () => status !== "running"
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [setInput, start, status])

  const exploration = Math.round(snapshot.epsilon * 100)

  const onDirButton = useCallback(
    (a: Action) => {
      setInput(a)
      if (status !== "running") start()
    },
    [setInput, start, status],
  )

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 md:py-10">
      <header className="mb-6 flex flex-col gap-1">
        <div className="flex items-center gap-3">
          <span className="inline-block size-3 rounded-full" style={{ backgroundColor: "var(--neon)", boxShadow: "0 0 12px var(--neon)" }} />
          <h1 className="text-balance text-2xl font-bold tracking-tight md:text-3xl">
            Rato e Gato
          </h1>
        </div>
        <p className="max-w-2xl text-pretty text-sm text-muted-foreground">
          Você é o <span style={{ color: "var(--mouse)" }}>Rato</span>. Colete os{" "}
          <span style={{ color: "var(--cheese)" }}>queijos</span> e fuja do{" "}
          <span style={{ color: "var(--cat)" }}>Gato</span> — uma IA que começa 100% aleatória e
          aprende a te caçar por <span className="font-medium text-foreground">Reinforcement Learning</span>.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        {/* Área de jogo */}
        <section className="flex flex-col gap-4">
          <GameBoard snapshot={snapshot} />

          {/* Controles */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={running ? pause : start}
              className="rounded-lg px-4 py-2 text-sm font-semibold transition-colors"
              style={{ backgroundColor: "var(--neon)", color: "var(--background)" }}
            >
              {running ? "Pausar" : "Iniciar"}
            </button>
            <div className="flex overflow-hidden rounded-lg border border-border">
              <button
                onClick={() => setMode("manual")}
                className={`px-3 py-2 text-sm font-medium transition-colors ${mode === "manual" ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-secondary/50"}`}
              >
                Manual
              </button>
              <button
                onClick={() => setMode("turbo")}
                className={`px-3 py-2 text-sm font-medium transition-colors ${mode === "turbo" ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-secondary/50"}`}
              >
                Treino Turbo
              </button>
            </div>
            <button
              onClick={resetAll}
              className="rounded-lg border border-border px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary/50"
            >
              Resetar cérebro
            </button>
          </div>

          {/* Direcional para toque / mobile */}
          <div className="flex flex-col items-center gap-2 lg:hidden">
            <DirButton onClick={() => onDirButton(0)} label="Cima" />
            <div className="flex gap-2">
              <DirButton onClick={() => onDirButton(2)} label="Esq" />
              <DirButton onClick={() => onDirButton(1)} label="Baixo" />
              <DirButton onClick={() => onDirButton(3)} label="Dir" />
            </div>
          </div>

          <p className="text-center text-xs text-muted-foreground lg:text-left">
            {mode === "manual"
              ? "Use as setas ou WASD. O rato segue na última direção pressionada."
              : "No Treino Turbo, um rato automático joga em alta velocidade para o gato aprender rápido."}
          </p>
        </section>

        {/* Painel cérebro do gato */}
        <section className="flex flex-col gap-4 rounded-xl border border-border bg-card/60 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide">Cérebro do Gato</h2>
            <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
              {mode === "turbo" ? "treinando" : "jogo manual"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Episódios" value={String(snapshot.episodes)} accent="var(--neon)" />
            <Stat
              label="Recompensa"
              value={snapshot.episodeReward.toFixed(0)}
              accent={snapshot.episodeReward >= 0 ? "oklch(0.8 0.18 145)" : "var(--cat)"}
            />
            <Stat label="Passos totais" value={snapshot.totalSteps.toLocaleString("pt-BR")} />
            <Stat label="Capturas" value={String(snapshot.captures)} accent="var(--cat)" />
          </div>

          {/* Exploração vs Explotação */}
          <div>
            <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Exploração (aleatório)</span>
              <span className="font-mono tabular-nums">{exploration}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${exploration}%`, backgroundColor: "var(--neon)" }}
              />
            </div>
          </div>

          {/* Q-Table */}
          <div>
            <p className="mb-2 text-xs font-medium text-foreground/80">
              Tabela de Valor (Q-Table) — onde o gato &quot;quer&quot; estar dado o rato atual
            </p>
            <ValueMap snapshot={snapshot} />
          </div>

          {/* Log de recompensas */}
          <div>
            <p className="mb-2 text-xs font-medium text-foreground/80">Recompensas recentes</p>
            <RewardLog snapshot={snapshot} />
          </div>
        </section>
      </div>
    </div>
  )
}

function DirButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className="min-w-16 rounded-lg border border-border bg-background/40 px-4 py-3 text-sm font-medium active:bg-secondary"
    >
      {label}
    </button>
  )
}
