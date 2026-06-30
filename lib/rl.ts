// Q-Learning para o Gato (inimigo controlado por IA)
// Estado conjunto: posição do Gato + posição do Rato em uma grade GRID x GRID.

export const GRID = 8

export type Action = 0 | 1 | 2 | 3 // Cima, Baixo, Esquerda, Direita
export const ACTIONS: Action[] = [0, 1, 2, 3]
export const ACTION_LABELS = ["Cima", "Baixo", "Esquerda", "Direita"] as const

// deltas em [dx, dy]
export const DELTAS: Record<Action, [number, number]> = {
  0: [0, -1],
  1: [0, 1],
  2: [-1, 0],
  3: [1, 0],
}

export type Pos = { x: number; y: number }

export function clampCell(v: number) {
  return Math.max(0, Math.min(GRID - 1, v))
}

export function euclid(a: Pos, b: Pos) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/**
 * Agente de Q-Learning tabular.
 * A tabela Q tem dimensão (GRID^4) estados x 4 ações.
 */
export class QAgent {
  q: Float32Array
  alpha = 0.25 // taxa de aprendizado
  gamma = 0.9 // desconto de recompensa futura
  epsilon = 1 // exploração inicial: 100% aleatório
  epsilonMin = 0.05
  decay = 0.992
  episodes = 0
  totalSteps = 0

  // Espaço de estados pela posição RELATIVA (dx, dy) entre gato e rato.
  // dx, dy variam de -(GRID-1) a (GRID-1) -> SPAN valores cada.
  static SPAN = 2 * GRID - 1
  static STATES = QAgent.SPAN * QAgent.SPAN

  constructor() {
    this.q = new Float32Array(QAgent.STATES * 4)
  }

  // Estado = relação espacial gato->rato (generaliza por todo o tabuleiro,
  // inclusive nos cantos, então a captura aprendida vale em qualquer célula).
  encode(cat: Pos, mouse: Pos) {
    const dx = cat.x - mouse.x + (GRID - 1)
    const dy = cat.y - mouse.y + (GRID - 1)
    return dx * QAgent.SPAN + dy
  }

  private base(state: number) {
    return state * 4
  }

  qValues(state: number): [number, number, number, number] {
    const b = this.base(state)
    return [this.q[b], this.q[b + 1], this.q[b + 2], this.q[b + 3]]
  }

  bestValue(state: number) {
    const v = this.qValues(state)
    return Math.max(v[0], v[1], v[2], v[3])
  }

  argMax(state: number): Action {
    const v = this.qValues(state)
    let best: Action = 0
    let bestVal = v[0]
    for (let a = 1 as Action; a < 4; a++) {
      if (v[a] > bestVal) {
        bestVal = v[a]
        best = a as Action
      }
    }
    return best
  }

  chooseAction(state: number, greedy = false): Action {
    if (!greedy && Math.random() < this.epsilon) {
      return ACTIONS[Math.floor(Math.random() * 4)]
    }
    return this.argMax(state)
  }

  update(state: number, action: Action, reward: number, nextState: number, terminal = false) {
    const b = this.base(state) + action
    // em estado terminal (captura) não há recompensa futura para descontar
    const target = terminal ? reward : reward + this.gamma * this.bestValue(nextState)
    this.q[b] += this.alpha * (target - this.q[b])
    this.totalSteps++
  }

  endEpisode() {
    this.episodes++
    this.epsilon = Math.max(this.epsilonMin, this.epsilon * this.decay)
  }

  reset() {
    this.q = new Float32Array(QAgent.STATES * 4)
    this.epsilon = 1
    this.episodes = 0
    this.totalSteps = 0
  }

  /**
   * Mapa de valor de estado para visualização: para cada célula onde o Gato
   * poderia estar (dado a posição atual do Rato), retorna o melhor valor Q.
   */
  valueMap(mouse: Pos): number[] {
    const map: number[] = new Array(GRID * GRID)
    for (let x = 0; x < GRID; x++) {
      for (let y = 0; y < GRID; y++) {
        const s = this.encode({ x, y }, mouse)
        map[y * GRID + x] = this.bestValue(s)
      }
    }
    return map
  }
}
