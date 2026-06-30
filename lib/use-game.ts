"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  type Action,
  type Pos,
  DELTAS,
  GRID,
  QAgent,
  clampCell,
  euclid,
} from "./rl"

export type RewardKind = "great" | "good" | "bad" | "neutral"
export type RewardEvent = {
  id: number
  label: string
  value: number
  kind: RewardKind
  ep: number
}

export type GameMode = "manual" | "turbo"
export type GameStatus = "idle" | "running" | "paused"

export type Snapshot = {
  cat: Pos
  mouse: Pos
  cheeses: Pos[]
  trail: Pos[]
  valueMap: number[]
  episodeReward: number
  episodes: number
  totalSteps: number
  epsilon: number
  captures: number
  events: RewardEvent[]
  status: GameStatus
  mode: GameMode
}

const CHEESE_COUNT = 5
const MANUAL_SPEED = 320
const TURBO_SPEED = 28
const MAX_STEPS_PER_EP = 120
const TRAIL_LEN = 10

function randCell(): Pos {
  return { x: Math.floor(Math.random() * GRID), y: Math.floor(Math.random() * GRID) }
}

function sameCell(a: Pos, b: Pos) {
  return a.x === b.x && a.y === b.y
}

function spawnDistinct(avoid: Pos[]): Pos {
  let p = randCell()
  let guard = 0
  while (avoid.some((a) => sameCell(a, p)) && guard++ < 200) p = randCell()
  return p
}

// Episódio determinístico para o primeiro render (evita mismatch de hidratação)
function initialEpisode() {
  return {
    cat: { x: 0, y: GRID - 1 },
    mouse: { x: GRID - 1, y: 0 },
    cheeses: [
      { x: 2, y: 2 },
      { x: 5, y: 1 },
      { x: 1, y: 5 },
      { x: 6, y: 6 },
      { x: 3, y: 4 },
    ],
  }
}

function freshEpisode() {
  const cat = randCell()
  // garante distância inicial entre gato e rato
  let mouse = randCell()
  let guard = 0
  while (euclid(cat, mouse) < 3 && guard++ < 200) mouse = randCell()
  const cheeses: Pos[] = []
  for (let i = 0; i < CHEESE_COUNT; i++) {
    cheeses.push(spawnDistinct([cat, mouse, ...cheeses]))
  }
  return { cat, mouse, cheeses }
}

function applyAction(p: Pos, a: Action): Pos {
  const [dx, dy] = DELTAS[a]
  return { x: clampCell(p.x + dx), y: clampCell(p.y + dy) }
}

// Política simples do "rato automático" durante o treino turbo:
// foge do gato e busca o queijo mais próximo, com ruído aleatório.
function mouseAI(mouse: Pos, cat: Pos, cheeses: Pos[]): Pos {
  if (Math.random() < 0.25) {
    return applyAction(mouse, Math.floor(Math.random() * 4) as Action)
  }
  let target: Pos | null = null
  let bestD = Infinity
  for (const c of cheeses) {
    const d = euclid(mouse, c)
    if (d < bestD) {
      bestD = d
      target = c
    }
  }
  let best: Pos = mouse
  let bestScore = -Infinity
  for (let a = 0 as Action; a < 4; a++) {
    const np = applyAction(mouse, a as Action)
    const fleeScore = euclid(np, cat)
    const seekScore = target ? -euclid(np, target) : 0
    const score = fleeScore * 1.4 + seekScore
    if (score > bestScore) {
      bestScore = score
      best = np
    }
  }
  return best
}

let eventCounter = 0

export function useGame() {
  const agentRef = useRef<QAgent | null>(null)
  if (agentRef.current === null) agentRef.current = new QAgent()

  const stateRef = useRef(initialEpisode())
  const trailRef = useRef<Pos[]>([])
  const inputDirRef = useRef<Action | null>(null)
  const episodeRewardRef = useRef(0)
  const episodeStepsRef = useRef(0)
  const eventsRef = useRef<RewardEvent[]>([])
  const capturesRef = useRef(0)
  const modeRef = useRef<GameMode>("manual")
  const statusRef = useRef<GameStatus>("idle")
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const buildSnapshot = useCallback((): Snapshot => {
    const agent = agentRef.current!
    const s = stateRef.current
    return {
      cat: s.cat,
      mouse: s.mouse,
      cheeses: s.cheeses,
      trail: trailRef.current,
      valueMap: agent.valueMap(s.mouse),
      episodeReward: episodeRewardRef.current,
      episodes: agent.episodes,
      totalSteps: agent.totalSteps,
      epsilon: agent.epsilon,
      captures: capturesRef.current,
      events: eventsRef.current,
      status: statusRef.current,
      mode: modeRef.current,
    }
  }, [])

  const [snapshot, setSnapshot] = useState<Snapshot>(buildSnapshot)
  const sync = useCallback(() => setSnapshot(buildSnapshot()), [buildSnapshot])

  const pushEvent = useCallback((label: string, value: number, kind: RewardKind) => {
    const agent = agentRef.current!
    const next = [
      { id: eventCounter++, label, value, kind, ep: agent.episodes + 1 },
      ...eventsRef.current,
    ].slice(0, 16)
    eventsRef.current = next
  }, [])

  const resetEpisode = useCallback((capturedLast: boolean) => {
    const next = freshEpisode()
    stateRef.current = next
    trailRef.current = []
    episodeRewardRef.current = 0
    episodeStepsRef.current = 0
    void capturedLast
  }, [])

  const step = useCallback(() => {
    const agent = agentRef.current!
    const { cat, mouse, cheeses } = stateRef.current
    const mode = modeRef.current

    const s = agent.encode(cat, mouse)
    const action = agent.chooseAction(s)
    const newCat = applyAction(cat, action)

    let newMouse: Pos
    if (mode === "turbo") {
      newMouse = mouseAI(mouse, newCat, cheeses)
    } else {
      newMouse = inputDirRef.current === null ? mouse : applyAction(mouse, inputDirRef.current)
    }

    const distBefore = euclid(cat, mouse)
    const distAfter = euclid(newCat, newMouse)

    let reward = 0
    // recompensa contínua por se aproximar (ou punição leve por se afastar)
    const approach = Math.max(-10, Math.min(10, (distBefore - distAfter) * 6))
    reward += approach
    // punição pequena contínua (tempo)
    reward -= 1

    // o rato coletou um queijo?
    let cheeseEaten = false
    const remaining = cheeses.filter((c) => {
      if (sameCell(c, newMouse)) {
        cheeseEaten = true
        return false
      }
      return true
    })
    if (cheeseEaten) {
      reward -= 100
      pushEvent("Rato comeu queijo", -100, "bad")
    }

    // captura?
    const captured =
      sameCell(newCat, newMouse) || (sameCell(newCat, mouse) && sameCell(newMouse, cat))
    if (captured) {
      reward += 1000
    }

    const newState = stateRef.current
    newState.cat = newCat
    newState.mouse = newMouse
    newState.cheeses = remaining

    const s2 = agent.encode(newCat, newMouse)
    agent.update(s, action, reward, s2, captured)
    episodeRewardRef.current += reward
    episodeStepsRef.current++

    // trilha do gato
    const trail = [...trailRef.current, newCat].slice(-TRAIL_LEN)
    trailRef.current = trail

    // log de aproximação (apenas no modo manual para não inundar)
    if (mode === "manual" && !captured && !cheeseEaten) {
      if (approach >= 0.5) pushEvent("Aproximou do rato", Math.round(approach), "good")
      else if (approach <= -0.5) pushEvent("Afastou do rato", Math.round(approach), "neutral")
    }

    let ended = false
    if (captured) {
      capturesRef.current++
      pushEvent("CAPTUROU O RATO!", 1000, "great")
      agent.endEpisode()
      resetEpisode(true)
      ended = true
    } else if (remaining.length === 0) {
      pushEvent("Rato escapou (fim)", 0, "bad")
      agent.endEpisode()
      resetEpisode(false)
      ended = true
    } else if (episodeStepsRef.current >= MAX_STEPS_PER_EP) {
      pushEvent("Tempo esgotado", 0, "neutral")
      agent.endEpisode()
      resetEpisode(false)
      ended = true
    }

    return ended
  }, [pushEvent, resetEpisode])

  const startLoop = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current)
    const speed = modeRef.current === "turbo" ? TURBO_SPEED : MANUAL_SPEED
    let uiTick = 0
    timerRef.current = setInterval(() => {
      // em turbo damos vários passos por intervalo para acelerar o aprendizado
      const stepsPerFrame = modeRef.current === "turbo" ? 6 : 1
      for (let i = 0; i < stepsPerFrame; i++) step()
      uiTick++
      // atualiza UI todo frame no manual; a cada 2 frames no turbo
      if (modeRef.current !== "turbo" || uiTick % 2 === 0) sync()
    }, speed)
  }, [step, sync])

  const start = useCallback(() => {
    statusRef.current = "running"
    startLoop()
    sync()
  }, [startLoop, sync])

  const pause = useCallback(() => {
    statusRef.current = "paused"
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = null
    sync()
  }, [sync])

  const setMode = useCallback(
    (mode: GameMode) => {
      modeRef.current = mode
      inputDirRef.current = null
      if (statusRef.current === "running") startLoop()
      sync()
    },
    [startLoop, sync],
  )

  const resetAll = useCallback(() => {
    agentRef.current!.reset()
    capturesRef.current = 0
    eventsRef.current = []
    resetEpisode(false)
    sync()
  }, [resetEpisode, sync])

  const setInput = useCallback((a: Action | null) => {
    inputDirRef.current = a
  }, [])

  useEffect(() => {
    // randomiza o tabuleiro somente no cliente, após a hidratação
    stateRef.current = freshEpisode()
    trailRef.current = []
    sync()
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [sync])

  return { snapshot, start, pause, setMode, resetAll, setInput }
}
