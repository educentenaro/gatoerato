# Explicação técnica — Q-Learning do Gato

Este documento explica como o agente aprende dentro do jogo. Em vez de apontar para outros arquivos, ele mostra trechos de código junto com a interpretação do que cada parte faz.

## 1. Ideia central

O gato é controlado por um agente de Q-Learning tabular. Ele observa a relação espacial entre gato e rato, escolhe uma ação, recebe uma recompensa e atualiza uma tabela de valores.

O ciclo é este:

```ts
estado -> ação -> recompensa -> novo estado -> atualização da Q-table
```

O objetivo do agente é aprender quais movimentos aumentam a chance de capturar o rato.

## 2. Espaço de ações

As ações possíveis são apenas quatro direções:

```ts
export type Action = 0 | 1 | 2 | 3 // Cima, Baixo, Esquerda, Direita

export const DELTAS: Record<Action, [number, number]> = {
	0: [0, -1],
	1: [0, 1],
	2: [-1, 0],
	3: [1, 0],
}
```

O gato não decide por pixels, por imagem ou por rede neural. Ele só escolhe entre esses quatro movimentos.

## 3. Como o estado é codificado

O estado não é a posição absoluta do gato. O agente usa a distância relativa entre gato e rato:

```ts
encode(cat: Pos, mouse: Pos) {
	const dx = cat.x - mouse.x + (GRID - 1)
	const dy = cat.y - mouse.y + (GRID - 1)
	return dx * QAgent.SPAN + dy
}
```

Isso significa:

- se o gato estiver 2 casas à esquerda do rato, isso vira um estado específico;
- se essa mesma relação acontecer em outra parte do tabuleiro, o agente trata como o mesmo tipo de situação.

Na prática, isso reduz o problema e ajuda o aprendizado a generalizar melhor.

## 4. Estrutura da Q-table

A tabela de valores guarda o quanto cada ação parece boa para cada estado:

```ts
q: Float32Array

constructor() {
	this.q = new Float32Array(QAgent.STATES * 4)
}
```

Cada estado tem 4 valores, um por ação. O agente compara esses valores para decidir o que fazer.

## 5. Escolha da ação

A política usada é epsilon-greedy:

```ts
chooseAction(state: number, greedy = false): Action {
	if (!greedy && Math.random() < this.epsilon) {
		return ACTIONS[Math.floor(Math.random() * 4)]
	}
	return this.argMax(state)
}
```

O que isso faz:

- com probabilidade `epsilon`, o agente explora e escolhe aleatoriamente;
- caso contrário, ele explora menos e pega a melhor ação conhecida.

No início:

```ts
epsilon = 1
```

Ou seja: primeiro ele age quase totalmente no escuro. Depois vai aprendendo.

## 6. Como a recompensa é calculada

O jogo calcula recompensas a cada passo. O trecho central é este:

```ts
const distBefore = euclid(cat, mouse)
const distAfter = euclid(newCat, newMouse)

let reward = 0
const approach = Math.max(-10, Math.min(10, (distBefore - distAfter) * 6))
reward += approach
reward -= 1
```

Interpretação:

- se o gato ficou mais perto do rato, ganha recompensa positiva;
- se ficou mais longe, recebe punição;
- todo passo custa `-1`, para evitar comportamento lento ou inútil.

Depois entram regras extras:

```ts
if (cheeseEaten) {
	reward -= 100
}

if (captured) {
	reward += 1000
}
```

Ou seja:

- comer queijo é ruim para o gato;
- capturar o rato é muito bom.

Isso força o agente a preferir movimentos que reduzam a distância e levem à captura.

## 7. Atualização da Q-table

A atualização segue a fórmula clássica do Q-Learning:

```ts
Q(s,a) <- Q(s,a) + alpha * (target - Q(s,a))
```

No código:

```ts
update(state: number, action: Action, reward: number, nextState: number, terminal = false) {
	const b = this.base(state) + action
	const target = terminal ? reward : reward + this.gamma * this.bestValue(nextState)
	this.q[b] += this.alpha * (target - this.q[b])
	this.totalSteps++
}
```

O que está acontecendo aqui:

- `state` é o estado atual;
- `action` é a ação escolhida;
- `reward` é a recompensa imediata;
- `nextState` é o estado depois da ação;
- se for terminal, o futuro não entra no cálculo;
- caso contrário, o agente olha o melhor valor do próximo estado.

Os parâmetros principais são:

```ts
alpha = 0.25
gamma = 0.9
```

Então:

- `alpha` controla o quanto a nova experiência altera a memória antiga;
- `gamma` controla o peso do futuro.

## 8. Como os episódios terminam

O jogo encerra um episódio quando acontece uma destas situações:

```ts
if (captured) {
	capturesRef.current++
	pushEvent("CAPTUROU O RATO!", 1000, "great")
	agent.endEpisode()
	resetEpisode(true)
} else if (remaining.length === 0) {
	pushEvent("Rato escapou (fim)", 0, "bad")
	agent.endEpisode()
	resetEpisode(false)
} else if (episodeStepsRef.current >= MAX_STEPS_PER_EP) {
	pushEvent("Tempo esgotado", 0, "neutral")
	agent.endEpisode()
	resetEpisode(false)
}
```

Isso significa:

- se o gato captura o rato, o episódio termina;
- se o rato come todos os queijos, o episódio termina;
- se passar do limite de passos, o episódio termina.

Sempre que um episódio termina:

```ts
endEpisode() {
	this.episodes++
	this.epsilon = Math.max(this.epsilonMin, this.epsilon * this.decay)
}
```

Ou seja, a exploração diminui pouco a pouco com o tempo.

## 9. Loop principal do jogo

O loop roda em intervalos:

```ts
const speed = modeRef.current === "turbo" ? TURBO_SPEED : MANUAL_SPEED

timerRef.current = setInterval(() => {
	const stepsPerFrame = modeRef.current === "turbo" ? 6 : 1
	for (let i = 0; i < stepsPerFrame; i++) step()
	uiTick++
	if (modeRef.current !== "turbo" || uiTick % 2 === 0) sync()
}, speed)
```

Existem dois comportamentos:

- modo manual: um passo por vez, com controle do rato pelo usuário;
- modo turbo: vários passos por intervalo, para treinar mais rápido.

O rato automático do turbo usa uma política simples:

```ts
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
```

Em palavras:

- às vezes ele se mexe aleatoriamente;
- normalmente ele tenta fugir do gato;
- ao mesmo tempo, tenta se aproximar do queijo mais próximo.

## 10. Como a interface entra nisso

A interface só dispara ações e mostra o estado atual do aprendizado:

```ts
<button onClick={running ? pause : start}>
	{running ? "Pausar" : "Iniciar"}
</button>

<button onClick={() => setMode("manual")}>Manual</button>
<button onClick={() => setMode("turbo")}>Treino Turbo</button>
<button onClick={resetAll}>Resetar cérebro</button>
```

Também existe o controle por teclado:

```ts
const KEY_TO_ACTION: Record<string, Action> = {
	ArrowUp: 0,
	ArrowDown: 1,
	ArrowLeft: 2,
	ArrowRight: 3,
	w: 0,
	s: 1,
	a: 2,
	d: 3,
}
```

Ou seja: a UI só alimenta o estado do jogo. O aprendizado acontece no hook e no agente.

## 11. Exemplo mental de uma rodada

Imagine este cenário:

```ts
cat = { x: 2, y: 2 }
mouse = { x: 5, y: 5 }
```

O agente:

1. codifica esse estado;
2. escolhe uma ação, por exemplo `direita`;
3. move o gato;
4. mede se aproximou ou se afastou;
5. calcula a recompensa;
6. atualiza a Q-table;
7. se capturar o rato, encerra o episódio.

Depois de muitas rodadas, a tabela passa a favorecer movimentos que encurtam a distância e aumentam a chance de captura.

## 12. O que dá para ajustar

Você pode mexer em vários pontos para observar mudanças no comportamento:

```ts
alpha = 0.25
gamma = 0.9
epsilonMin = 0.05
decay = 0.992
```

Também pode alterar as recompensas:

```ts
reward -= 1
reward -= 100
reward += 1000
```

Ou ainda mudar a representação do estado para incluir mais informação, como posições dos queijos.

## 13. Resumo final

O algoritmo funciona assim:

- observa a relação gato-rato;
- escolhe uma direção;
- recebe recompensa;
- atualiza a tabela de valores;
- repete o processo por muitos episódios.

No começo ele erra bastante. Com o tempo, aprende quais ações tendem a capturar o rato com mais eficiência.
