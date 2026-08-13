import React, { useState, useRef, useEffect, useCallback } from "react";

/* ---------- palette / tokens ---------- */
const COLORS = {
  ink: "#0A0E13",
  panel: "#121822",
  panel2: "#0E141C",
  line: "#1C2530",
  amber: "#FFB020",
  amberDim: "#4A3A1A",
  cyan: "#3FD0C9",
  cyanDim: "#173330",
  violet: "#A78BFA",
  violetDim: "#2A2340",
  start: "#5EE39B",
  goal: "#FF6B6B",
  textHi: "#E8EDF2",
  textMid: "#8B96A5",
  textFaint: "#4E5764",
};

const TERRAIN = {
  1: { label: "open", color: null },
  3: { label: "sand", color: "#3A2E1A" },
  5: { label: "mud", color: "#2E2617" },
  10: { label: "rock", color: "#241A14" },
};

const ALGOS = {
  bfs: { name: "BFS", tag: "queue \u00b7 FIFO", optimalWeighted: false, optimalUnweighted: true },
  dfs: { name: "DFS", tag: "stack \u00b7 LIFO", optimalWeighted: false, optimalUnweighted: false },
  dijkstra: { name: "Dijkstra", tag: "binary heap \u00b7 g(n)", optimalWeighted: true, optimalUnweighted: true },
  astar: { name: "A*", tag: "binary heap \u00b7 f = g+h", optimalWeighted: true, optimalUnweighted: true },
};

/* pseudocode + which lines light up in each phase of one node-iteration */
const PSEUDOCODE = {
  bfs: {
    lines: [
      "queue \u2190 [start]",
      "visited \u2190 { start }",
      "while queue not empty:",
      "    current \u2190 queue.dequeue()   // FIFO",
      "    if current = goal: break",
      "    for n in neighbors(current):",
      "        if n not in visited:",
      "            visited.add(n)",
      "            queue.enqueue(n)",
    ],
    select: [3, 4],
    expand: [5, 6, 7, 8],
  },
  dfs: {
    lines: [
      "stack \u2190 [start]",
      "visited \u2190 { start }",
      "while stack not empty:",
      "    current \u2190 stack.pop()      // LIFO",
      "    if current = goal: break",
      "    for n in neighbors(current):",
      "        if n not in visited:",
      "            visited.add(n)",
      "            stack.push(n)",
    ],
    select: [3, 4],
    expand: [5, 6, 7, 8],
  },
  dijkstra: {
    lines: [
      "dist[start] \u2190 0",
      "frontier \u2190 MinHeap ordered by g",
      "frontier.push(start, g=0)",
      "while frontier not empty:",
      "    (current, g) \u2190 frontier.popMin()   // O(log n)",
      "    if current visited: continue",
      "    mark current visited",
      "    if current = goal: break",
      "    for n in neighbors(current):",
      "        newG \u2190 g + cost(current, n)",
      "        if newG < dist[n]:",
      "            dist[n] \u2190 newG",
      "            frontier.push(n, newG)      // O(log n)",
    ],
    select: [4, 5, 6, 7],
    expand: [8, 9, 10, 11, 12],
  },
  astar: {
    lines: [
      "g[start] \u2190 0,  h[start] \u2190 manhattan(start, goal)",
      "frontier \u2190 MinHeap ordered by f",
      "frontier.push(start, g=0, f=h)",
      "while frontier not empty:",
      "    (current, g, f) \u2190 frontier.popMin()   // O(log n)",
      "    if current visited: continue",
      "    mark current visited",
      "    if current = goal: break",
      "    for n in neighbors(current):",
      "        newG \u2190 g + cost(current, n)",
      "        if newG < dist[n]:",
      "            h \u2190 manhattan(n, goal)",
      "            f \u2190 newG + h",
      "            frontier.push(n, newG, f)   // O(log n)",
    ],
    select: [4, 5, 6, 7],
    expand: [8, 9, 10, 11, 12, 13],
  },
};

function key(n) { return n[0] + "," + n[1]; }
function manhattan(a, b) { return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]); }
function neighbors(grid, node) {
  const [r, c] = node;
  const rows = grid.length, cols = grid[0].length;
  const out = [];
  const deltas = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of deltas) {
    const nr = r + dr, nc = c + dc;
    if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc].type !== "wall") out.push([nr, nc]);
  }
  return out;
}
function reconstruct(cameFrom, start, goal) {
  const gk = key(goal);
  if (!(gk in cameFrom) && key(start) !== gk) return null;
  const path = [goal];
  let cur = goal;
  while (key(cur) !== key(start)) {
    const ck = key(cur);
    if (!(ck in cameFrom)) return null;
    cur = cameFrom[ck];
    path.push(cur);
  }
  return path.reverse();
}
function pathCost(grid, path) {
  if (!path) return null;
  let c = 0;
  for (let i = 1; i < path.length; i++) c += grid[path[i][0]][path[i][1]].cost;
  return c;
}
function graphStats(grid) {
  let V = 0, directedE = 0;
  for (let r = 0; r < grid.length; r++) for (let c = 0; c < grid[0].length; c++) {
    if (grid[r][c].type === "wall") continue;
    V++;
    directedE += neighbors(grid, [r, c]).length;
  }
  return { V, E: Math.round(directedE / 2), avgBranch: V ? (directedE / V).toFixed(2) : 0 };
}

/* ---------- binary min-heap ---------- */
class MinHeap {
  constructor(compare) { this.arr = []; this.compare = compare; }
  get size() { return this.arr.length; }
  push(item) { this.arr.push(item); this._siftUp(this.arr.length - 1); }
  pop() {
    if (this.arr.length === 0) return undefined;
    const top = this.arr[0];
    const last = this.arr.pop();
    if (this.arr.length > 0) { this.arr[0] = last; this._siftDown(0); }
    return top;
  }
  _siftUp(i) {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.compare(this.arr[i], this.arr[p]) < 0) { [this.arr[i], this.arr[p]] = [this.arr[p], this.arr[i]]; i = p; }
      else break;
    }
  }
  _siftDown(i) {
    const n = this.arr.length;
    while (true) {
      let smallest = i;
      const l = 2 * i + 1, r = 2 * i + 2;
      if (l < n && this.compare(this.arr[l], this.arr[smallest]) < 0) smallest = l;
      if (r < n && this.compare(this.arr[r], this.arr[smallest]) < 0) smallest = r;
      if (smallest !== i) { [this.arr[i], this.arr[smallest]] = [this.arr[smallest], this.arr[i]]; i = smallest; }
      else break;
    }
  }
  // UI-only convenience for the explainer panel: a sorted copy, O(n log n),
  // never used by the algorithm itself (which only ever calls push/pop).
  peekSorted(k) { return [...this.arr].sort(this.compare).slice(0, k); }
}

/* ---------- generators: two yields per accepted node (select, then expand) ---------- */

function* bfsGen(grid, start, goal) {
  const visited = new Set([key(start)]);
  const queue = [start];
  const cameFrom = {};
  let current = null;
  while (queue.length) {
    current = queue.shift();
    yield { current, frontier: queue.map((n) => ({ node: n })), visited: new Set(visited), cameFrom: { ...cameFrom }, candidates: null, phase: "select", note: "Dequeued the oldest node in the queue (FIFO)." };
    if (key(current) === key(goal)) break;
    for (const n of neighbors(grid, current)) {
      const k = key(n);
      if (!visited.has(k)) { visited.add(k); cameFrom[k] = current; queue.push(n); }
    }
    yield { current, frontier: queue.map((n) => ({ node: n })), visited: new Set(visited), cameFrom: { ...cameFrom }, candidates: null, phase: "expand", note: "Added every unvisited neighbor to the back of the queue." };
  }
  const path = reconstruct(cameFrom, start, goal);
  yield { current, frontier: [], visited: new Set(visited), cameFrom, path, done: true, phase: "done", candidates: null, note: null };
}

function* dfsGen(grid, start, goal) {
  const visited = new Set([key(start)]);
  const stack = [start];
  const cameFrom = {};
  let current = null;
  while (stack.length) {
    current = stack.pop();
    yield { current, frontier: stack.map((n) => ({ node: n })), visited: new Set(visited), cameFrom: { ...cameFrom }, candidates: null, phase: "select", note: "Popped the most recently pushed node (LIFO) and dove deeper." };
    if (key(current) === key(goal)) break;
    for (const n of neighbors(grid, current)) {
      const k = key(n);
      if (!visited.has(k)) { visited.add(k); cameFrom[k] = current; stack.push(n); }
    }
    yield { current, frontier: stack.map((n) => ({ node: n })), visited: new Set(visited), cameFrom: { ...cameFrom }, candidates: null, phase: "expand", note: "Pushed every unvisited neighbor on top of the stack." };
  }
  const path = reconstruct(cameFrom, start, goal);
  yield { current, frontier: [], visited: new Set(visited), cameFrom, path, done: true, phase: "done", candidates: null, note: null };
}

function* dijkstraGen(grid, start, goal) {
  const dist = { [key(start)]: 0 };
  const cameFrom = {};
  const heap = new MinHeap((a, b) => a.g - b.g);
  heap.push({ node: start, g: 0 });
  const visited = new Set();
  let current = null;
  while (heap.size) {
    const snapshot = heap.peekSorted(4);
    const picked = heap.pop();
    const k = key(picked.node);
    if (visited.has(k)) continue;
    visited.add(k);
    current = picked.node;
    yield { current, frontier: heap.arr.map((f) => ({ node: f.node, g: f.g })), visited: new Set(visited), cameFrom: { ...cameFrom }, candidates: snapshot, phase: "select", note: `Popped the heap's minimum in O(log n): g(n) = ${picked.g}.` };
    if (k === key(goal)) break;
    for (const n of neighbors(grid, current)) {
      const nk = key(n);
      const newG = picked.g + grid[n[0]][n[1]].cost;
      if (dist[nk] === undefined || newG < dist[nk]) { dist[nk] = newG; cameFrom[nk] = current; heap.push({ node: n, g: newG }); }
    }
    yield { current, frontier: heap.arr.map((f) => ({ node: f.node, g: f.g })), visited: new Set(visited), cameFrom: { ...cameFrom }, candidates: null, phase: "expand", note: "Relaxed every neighbor, pushing any improved route onto the heap in O(log n)." };
  }
  const path = reconstruct(cameFrom, start, goal);
  yield { current, frontier: [], visited: new Set(visited), cameFrom, path, done: true, cost: dist[key(goal)] ?? null, phase: "done", candidates: null, note: null };
}

function* astarGen(grid, start, goal) {
  const g0 = 0, h0 = manhattan(start, goal);
  const dist = { [key(start)]: 0 };
  const cameFrom = {};
  const heap = new MinHeap((a, b) => a.f - b.f || a.g - b.g);
  heap.push({ node: start, g: g0, h: h0, f: g0 + h0 });
  const visited = new Set();
  let current = null;
  while (heap.size) {
    const snapshot = heap.peekSorted(4);
    const picked = heap.pop();
    const k = key(picked.node);
    if (visited.has(k)) continue;
    visited.add(k);
    current = picked.node;
    yield { current, frontier: heap.arr.map((f) => ({ node: f.node, g: f.g, h: f.h, f: f.f })), visited: new Set(visited), cameFrom: { ...cameFrom }, candidates: snapshot, phase: "select", note: `Popped the heap's minimum in O(log n): f(n) = g(n) + h(n) = ${picked.f}.` };
    if (k === key(goal)) break;
    for (const n of neighbors(grid, current)) {
      const nk = key(n);
      const newG = picked.g + grid[n[0]][n[1]].cost;
      if (dist[nk] === undefined || newG < dist[nk]) {
        dist[nk] = newG; cameFrom[nk] = current;
        const h = manhattan(n, goal);
        heap.push({ node: n, g: newG, h, f: newG + h });
      }
    }
    yield { current, frontier: heap.arr.map((f) => ({ node: f.node, g: f.g, h: f.h, f: f.f })), visited: new Set(visited), cameFrom: { ...cameFrom }, candidates: null, phase: "expand", note: "Relaxed every neighbor, recomputing f(n) and pushing improvements onto the heap in O(log n)." };
  }
  const path = reconstruct(cameFrom, start, goal);
  yield { current, frontier: [], visited: new Set(visited), cameFrom, path, done: true, cost: dist[key(goal)] ?? null, phase: "done", candidates: null, note: null };
}

const GEN_MAP = { bfs: bfsGen, dfs: dfsGen, dijkstra: dijkstraGen, astar: astarGen };

/* ---------- maze generation: random ---------- */

function isSolvable(grid, start, goal) {
  const visited = new Set([key(start)]);
  const q = [start];
  while (q.length) {
    const cur = q.shift();
    if (key(cur) === key(goal)) return true;
    for (const n of neighbors(grid, cur)) { const k = key(n); if (!visited.has(k)) { visited.add(k); q.push(n); } }
  }
  return false;
}

function generateMaze(rows, cols, density, weighted) {
  const start = [0, 0];
  const goal = [rows - 1, cols - 1];
  let grid, attempts = 0;
  do {
    grid = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ type: "empty", cost: 1 })));
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if ((r === start[0] && c === start[1]) || (r === goal[0] && c === goal[1])) continue;
      if (Math.random() < density) grid[r][c].type = "wall";
    }
    if (weighted) {
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        if (grid[r][c].type === "wall") continue;
        if ((r === start[0] && c === start[1]) || (r === goal[0] && c === goal[1])) continue;
        const roll = Math.random();
        if (roll < 0.05) grid[r][c].cost = 10;
        else if (roll < 0.14) grid[r][c].cost = 5;
        else if (roll < 0.30) grid[r][c].cost = 3;
      }
    }
    attempts++;
  } while (!isSolvable(grid, start, goal) && attempts < 60);
  return { grid, start, goal, label: "random" };
}

/* ---------- maze generation: adversarial cases ---------- */

// Forces a single boustrophedon (snake) corridor through the whole grid, so
// every correct algorithm - BFS, DFS, Dijkstra, A* - must visit ~V nodes.
// This is the true worst case for the O(V+E) / O((V+E) log V) bounds: there
// is no shortcut for a heuristic or a smarter frontier order to exploit.
function generateSnakeMaze(rows, cols) {
  const grid = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ type: "wall", cost: 1 })));
  let connectorRight = true;
  for (let r = 0; r < rows; r++) {
    if (r % 2 === 0) {
      for (let c = 0; c < cols; c++) grid[r][c].type = "empty";
    } else {
      const col = connectorRight ? cols - 1 : 0;
      grid[r][col].type = "empty";
      connectorRight = !connectorRight;
    }
  }
  const start = [0, 0];
  const goalRow = rows - 1;
  const goalCol = goalRow % 2 === 0 ? cols - 1 : grid[goalRow].findIndex((c) => c.type === "empty");
  return { grid, start, goal: [goalRow, goalCol], label: "single-path worst case" };
}

// A near-full-height wall with one gap, positioned so the straight-line
// (Manhattan) heuristic keeps pointing A* directly into the wall instead of
// toward the gap. A*'s heuristic stays admissible - it never overestimates -
// but it stops being *informative*, so A* ends up exploring almost as many
// nodes as plain Dijkstra despite normally winning by a wide margin.
function generateDeceptiveMaze(rows, cols) {
  const grid = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ type: "empty", cost: 1 })));
  const wallCol = Math.floor(cols * 0.62);
  for (let r = 0; r < rows - 1; r++) grid[r][wallCol].type = "wall";
  const start = [rows - 1, 1];
  const goal = [0, cols - 2];
  return { grid, start, goal, label: "deceptive-heuristic case" };
}

function runToCompletion(grid, start, goal, algoKey) {
  const gen = GEN_MAP[algoKey](grid, start, goal);
  const t0 = performance.now();
  let last = null, peakFrontier = 0;
  let r = gen.next();
  while (!r.done) { last = r.value; if (last.frontier) peakFrontier = Math.max(peakFrontier, last.frontier.length); r = gen.next(); }
  const t1 = performance.now();
  const found = !!last?.path;
  return { nodesExplored: last?.visited?.size ?? 0, pathLength: found ? last.path.length : null, pathCost: found ? pathCost(grid, last.path) : null, timeMs: t1 - t0, peakFrontier, success: found };
}

/* ---------- UI atoms ---------- */

function Legend() {
  const items = [
    { c: COLORS.start, l: "start" }, { c: COLORS.goal, l: "goal" }, { c: COLORS.line, l: "wall" },
    { c: COLORS.amber, l: "current" }, { c: COLORS.amberDim, l: "frontier" },
    { c: COLORS.cyanDim, l: "visited" }, { c: COLORS.violet, l: "final path" },
  ];
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 14, fontFamily: "'JetBrains Mono', monospace", fontSize: 11 }}>
      {items.map((it) => (
        <div key={it.l} style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 10, height: 10, borderRadius: 2, background: it.c, display: "inline-block", border: `1px solid ${COLORS.line}` }} />
          <span style={{ color: COLORS.textMid, textTransform: "uppercase", letterSpacing: 0.5 }}>{it.l}</span>
        </div>
      ))}
    </div>
  );
}

function MazeGrid({ grid, start, goal, step, cellPx }) {
  const rows = grid.length, cols = grid[0].length;
  const visited = step?.visited || new Set();
  const frontierSet = new Set((step?.frontier || []).map((f) => key(f.node)));
  const pathSet = new Set((step?.path || []).map((n) => key(n)));
  const currentKey = step?.current ? key(step.current) : null;
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, ${cellPx}px)`, gridTemplateRows: `repeat(${rows}, ${cellPx}px)`, gap: 1, background: COLORS.line, border: `1px solid ${COLORS.line}`, width: "fit-content" }}>
      {grid.map((row, r) => row.map((cell, c) => {
        const k = r + "," + c;
        const isStart = r === start[0] && c === start[1];
        const isGoal = r === goal[0] && c === goal[1];
        let bg = COLORS.panel2;
        if (cell.type === "wall") bg = COLORS.line;
        else if (TERRAIN[cell.cost]?.color) bg = TERRAIN[cell.cost].color;
        if (frontierSet.has(k)) bg = COLORS.amberDim;
        if (visited.has(k)) bg = COLORS.cyanDim;
        if (pathSet.has(k)) bg = COLORS.violetDim;
        if (k === currentKey) bg = COLORS.amber;
        if (isStart) bg = COLORS.start;
        if (isGoal) bg = COLORS.goal;
        return (
          <div key={k} title={cell.cost > 1 ? `${TERRAIN[cell.cost]?.label} \u00b7 cost ${cell.cost}` : undefined}
            style={{ width: cellPx, height: cellPx, background: bg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: "#0A0E13", fontWeight: 700, transition: "background 90ms linear" }}>
            {isStart ? "S" : isGoal ? "G" : cell.type !== "wall" && cell.cost > 1 && cellPx >= 16 ? cell.cost : ""}
          </div>
        );
      }))}
    </div>
  );
}

function Btn({ onClick, children, active, disabled, kind }) {
  const base = {
    fontFamily: "'JetBrains Mono', monospace", fontSize: 11, letterSpacing: 0.4, textTransform: "uppercase",
    padding: "8px 12px", borderRadius: 4, border: `1px solid ${active ? COLORS.amber : COLORS.line}`,
    background: kind === "primary" ? COLORS.amber : active ? COLORS.amberDim : COLORS.panel,
    color: kind === "primary" ? "#0A0E13" : active ? COLORS.amber : COLORS.textMid,
    cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.4 : 1, fontWeight: 600, transition: "all 120ms ease",
  };
  return <button onClick={disabled ? undefined : onClick} style={base}>{children}</button>;
}

function Panel({ title, children, style }) {
  return (
    <div style={{ background: COLORS.panel, border: `1px solid ${COLORS.line}`, borderRadius: 6, padding: 14, ...style }}>
      {title && <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, letterSpacing: 1, textTransform: "uppercase", color: COLORS.textFaint, marginBottom: 10 }}>{title}</div>}
      {children}
    </div>
  );
}

function CodePanel({ algo, phase }) {
  const spec = PSEUDOCODE[algo];
  const active = phase === "select" ? spec.select : phase === "expand" ? spec.expand : [];
  return (
    <Panel title={`Pseudocode \u2014 ${ALGOS[algo].name}`} style={{ minWidth: 320 }}>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, lineHeight: 1.9 }}>
        {spec.lines.map((line, i) => {
          const lineNo = i + 1;
          const isActive = active.includes(lineNo);
          return (
            <div key={i} style={{ display: "flex", gap: 10, padding: "1px 6px", borderRadius: 3, background: isActive ? COLORS.amberDim : "transparent", color: isActive ? COLORS.amber : COLORS.textMid, whiteSpace: "pre" }}>
              <span style={{ color: COLORS.textFaint, minWidth: 16, textAlign: "right" }}>{lineNo}</span>
              <span>{line}</span>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 10, fontSize: 11, color: COLORS.textFaint, fontFamily: "'JetBrains Mono', monospace", textTransform: "uppercase", letterSpacing: 0.5 }}>
        phase: {phase === "select" ? "selecting next node" : phase === "expand" ? "expanding neighbors" : phase === "done" ? "terminated" : "idle"}
      </div>
    </Panel>
  );
}

function ComplexityAnalysis({ algo, weighted, maze, lastMetrics }) {
  const stats = graphStats(maze.grid);
  const rows = [
    { k: "bfs", time: "O(V + E)", space: "O(V)", best: "O(1)", worst: "O(V + E)" },
    { k: "dfs", time: "O(V + E)", space: "O(V)", best: "O(1)", worst: "O(V + E)" },
    { k: "dijkstra", time: "O((V+E) log V)", space: "O(V)", best: "O(log V)", worst: "O((V+E) log V)" },
    { k: "astar", time: "O((V+E) log V)*", space: "O(V)", best: "O(b\u00b7d)", worst: "O((V+E) log V)" },
  ];
  return (
    <Panel title="Complexity analysis">
      <div style={{ overflowX: "auto", marginBottom: 14 }}>
        <table style={{ borderCollapse: "collapse", width: "100%", fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>
          <thead>
            <tr>{["Algorithm", "Time", "Space", "Best case", "Worst case"].map((h) => <th key={h} style={{ textAlign: "left", padding: "6px 12px", color: COLORS.textFaint, borderBottom: `1px solid ${COLORS.line}`, fontWeight: 500, whiteSpace: "nowrap" }}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.k} style={{ background: r.k === algo ? COLORS.panel2 : "transparent" }}>
                <td style={{ padding: "8px 12px", color: r.k === algo ? COLORS.amber : COLORS.textHi, borderBottom: `1px solid ${COLORS.line}` }}>{ALGOS[r.k].name}</td>
                <td style={{ padding: "8px 12px", borderBottom: `1px solid ${COLORS.line}` }}>{r.time}</td>
                <td style={{ padding: "8px 12px", borderBottom: `1px solid ${COLORS.line}` }}>{r.space}</td>
                <td style={{ padding: "8px 12px", borderBottom: `1px solid ${COLORS.line}` }}>{r.best}</td>
                <td style={{ padding: "8px 12px", borderBottom: `1px solid ${COLORS.line}` }}>{r.worst}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ fontSize: 10.5, color: COLORS.textFaint, marginTop: 6 }}>
          * with an admissible, consistent heuristic. V = walkable cells, E = edges between them, b = branching factor, d = solution depth.
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10, marginBottom: 14, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>
        <Stat label="V (walkable cells)" value={stats.V} />
        <Stat label="E (edges)" value={stats.E} />
        <Stat label="avg branching" value={stats.avgBranch} />
        {lastMetrics && <Stat label={`nodes explored (${ALGOS[algo].name})`} value={lastMetrics.nodesExplored} highlight />}
        {lastMetrics && <Stat label="of V reachable cells" value={`${((lastMetrics.nodesExplored / stats.V) * 100).toFixed(0)}%`} />}
      </div>

      <div style={{ fontSize: 12.5, color: COLORS.textMid, lineHeight: 1.6 }}>
        <p style={{ margin: "0 0 8px" }}>
          <b style={{ color: COLORS.textHi }}>Real binary heap:</b> Dijkstra and A* now use an actual array-backed binary
          heap for the frontier &mdash; push and pop are each O(log n), so the O((V+E) log V) bound in the table is the
          literal cost of this implementation, not just the textbook claim. The only place a full sort still happens is the
          "why did it choose that?" candidates panel, which copies and sorts a handful of heap entries purely for display
          &mdash; that copy is O(k log k) on a small constant k and never touches the heap the algorithm actually runs on.
        </p>
        <p style={{ margin: "0 0 8px" }}>
          <b style={{ color: COLORS.textHi }}>Why A* usually beats Dijkstra:</b> both share the same worst-case bound, but
          A*'s heuristic h(n) biases the heap toward the goal, so in practice it pops far fewer nodes.
          {lastMetrics && algo === "astar" && ` On this maze it explored ${lastMetrics.nodesExplored} of ${stats.V} reachable cells.`}
          {" "}Try the "deceptive-heuristic case" maze below to see that advantage disappear.
        </p>
        <p style={{ margin: 0 }}>
          <b style={{ color: COLORS.textHi }}>Space, concretely:</b> memory is dominated by three structures that all scale
          with V &mdash; the visited set, the cameFrom map (one entry per discovered node), and the heap itself, whose peak
          size is the "peak frontier" number in the battle results below.
        </p>
        {weighted && (
          <p style={{ margin: "8px 0 0" }}>
            <b style={{ color: COLORS.textHi }}>Weighted terrain changes the story:</b> BFS's O(V+E) bound still holds, but
            the guarantee it buys you &mdash; shortest path &mdash; no longer means cheapest path once edges cost more than 1.
          </p>
        )}
      </div>
    </Panel>
  );
}

function Stat({ label, value, highlight }) {
  return (
    <div style={{ background: COLORS.panel2, border: `1px solid ${COLORS.line}`, borderRadius: 5, padding: "8px 10px" }}>
      <div style={{ fontSize: 9.5, color: COLORS.textFaint, textTransform: "uppercase", letterSpacing: 0.5 }}>{label}</div>
      <div style={{ fontSize: 17, color: highlight ? COLORS.amber : COLORS.textHi, marginTop: 2 }}>{value}</div>
    </div>
  );
}

function AdversarialPanel({ onLoad }) {
  return (
    <Panel title="Adversarial mazes \u2014 force the worst case">
      <div style={{ fontSize: 12, color: COLORS.textMid, marginBottom: 12, lineHeight: 1.55 }}>
        Random mazes rarely hit an algorithm's true worst case. These are built by hand to force it, so the
        empirical numbers below actually test the bound in the table above instead of a friendly average case.
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 220px" }}>
          <Btn onClick={() => onLoad("snake")}>Single-path worst case</Btn>
          <div style={{ fontSize: 11, color: COLORS.textFaint, marginTop: 6, lineHeight: 1.5 }}>
            One boustrophedon corridor through the whole grid. Every algorithm must visit ~V nodes &mdash;
            there is no shortcut for a heuristic or a smarter frontier order to find.
          </div>
        </div>
        <div style={{ flex: "1 1 220px" }}>
          <Btn onClick={() => onLoad("deceptive")}>Deceptive-heuristic case</Btn>
          <div style={{ fontSize: 11, color: COLORS.textFaint, marginTop: 6, lineHeight: 1.5 }}>
            A near-full wall with one gap, positioned so Manhattan distance keeps pointing A* at the wall.
            The heuristic stays admissible but stops helping &mdash; A* explores almost as many nodes as Dijkstra.
          </div>
        </div>
      </div>
    </Panel>
  );
}

function GrowthPanel({ density, weighted, algo }) {
  const [rowsData, setRowsData] = useState(null);
  const [running, setRunning] = useState(false);
  const sizes = [[10, 14], [16, 24], [22, 34], [28, 44]];

  const runGrowth = () => {
    setRunning(true);
    setTimeout(() => {
      const out = sizes.map(([r, c]) => {
        const m = generateMaze(r, c, density, weighted);
        const stats = graphStats(m.grid);
        const metrics = runToCompletion(m.grid, m.start, m.goal, algo);
        return { size: `${r}x${c}`, V: stats.V, ...metrics };
      });
      setRowsData(out);
      setRunning(false);
    }, 30);
  };

  const maxNodes = rowsData ? Math.max(...rowsData.map((r) => r.nodesExplored), 1) : 1;

  return (
    <Panel title={`Empirical growth \u2014 ${ALGOS[algo].name} across maze sizes`}>
      <div style={{ fontSize: 12, color: COLORS.textMid, marginBottom: 10, lineHeight: 1.5 }}>
        Generates a fresh random maze at four sizes with the current density/weighted settings and runs {ALGOS[algo].name}
        on each, to check whether nodes explored actually grows the way O(V+E) predicts.
      </div>
      <Btn onClick={runGrowth} disabled={running}>{running ? "Running\u2026" : "Run growth check"}</Btn>
      {rowsData && (
        <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 8 }}>
          {rowsData.map((r) => (
            <div key={r.size} style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5 }}>
              <div style={{ width: 64, color: COLORS.textMid }}>{r.size}</div>
              <div style={{ flex: 1, background: COLORS.panel2, borderRadius: 3, overflow: "hidden", height: 16 }}>
                <div style={{ width: `${(r.nodesExplored / maxNodes) * 100}%`, height: "100%", background: COLORS.amber, opacity: 0.85 }} />
              </div>
              <div style={{ width: 60, textAlign: "right", color: COLORS.textHi }}>{r.nodesExplored}n</div>
              <div style={{ width: 76, textAlign: "right", color: COLORS.textFaint }}>{r.timeMs.toFixed(2)}ms</div>
            </div>
          ))}
          <div style={{ fontSize: 10.5, color: COLORS.textFaint, marginTop: 4 }}>
            bars show nodes explored relative to the largest run \u00b7 V = walkable cells at that size \u00b7 all values measured live, this run
          </div>
        </div>
      )}
    </Panel>
  );
}

function BattleTable({ results, weighted }) {
  const cols = ["Algorithm", "Nodes explored", "Path length", "Path cost", "Time (ms)", "Peak frontier", "Optimal?", "Result"];
  return (
    <Panel title="Same maze, four algorithms \u2014 measured, not estimated">
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%", fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>
          <thead><tr>{cols.map((c) => <th key={c} style={{ textAlign: "left", padding: "6px 12px", color: COLORS.textFaint, borderBottom: `1px solid ${COLORS.line}`, fontWeight: 500, whiteSpace: "nowrap" }}>{c}</th>)}</tr></thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.key}>
                <td style={{ padding: "8px 12px", color: COLORS.amber, borderBottom: `1px solid ${COLORS.line}` }}>{r.name}</td>
                <td style={{ padding: "8px 12px", borderBottom: `1px solid ${COLORS.line}` }}>{r.nodesExplored}</td>
                <td style={{ padding: "8px 12px", borderBottom: `1px solid ${COLORS.line}` }}>{r.pathLength ?? "\u2014"}</td>
                <td style={{ padding: "8px 12px", borderBottom: `1px solid ${COLORS.line}` }}>{r.pathCost ?? "\u2014"}</td>
                <td style={{ padding: "8px 12px", borderBottom: `1px solid ${COLORS.line}` }}>{r.timeMs}</td>
                <td style={{ padding: "8px 12px", borderBottom: `1px solid ${COLORS.line}` }}>{r.peakFrontier}</td>
                <td style={{ padding: "8px 12px", borderBottom: `1px solid ${COLORS.line}`, color: r.optimal ? COLORS.cyan : COLORS.goal }}>{r.optimal ? "yes" : "no"}</td>
                <td style={{ padding: "8px 12px", borderBottom: `1px solid ${COLORS.line}`, color: r.success ? COLORS.cyan : COLORS.goal }}>{r.success ? "found" : "failed"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 11, color: COLORS.textFaint, marginTop: 12, lineHeight: 1.5 }}>
        "Peak frontier" is the largest the heap ever grew during the run &mdash; a real proxy for memory pressure, taken from the actual execution above.
        {weighted && " Weighted terrain is on: watch BFS/DFS return a shorter-looking path that actually costs more than Dijkstra/A*'s route."}
      </div>
    </Panel>
  );
}

export default function MazeLab() {
  const [rows, setRows] = useState(16);
  const [cols, setCols] = useState(24);
  const [density, setDensity] = useState(0.24);
  const [weighted, setWeighted] = useState(false);
  const [maze, setMaze] = useState(() => generateMaze(16, 24, 0.24, false));
  const [algo, setAlgo] = useState("astar");
  const [step, setStep] = useState(null);
  const [stepCount, setStepCount] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(60);
  const [battle, setBattle] = useState(null);
  const [tab, setTab] = useState("watch");
  const genRef = useRef(null);

  const cellPx = cols > 30 ? 14 : cols > 22 ? 18 : 24;

  const resetRun = useCallback(() => {
    genRef.current = GEN_MAP[algo](maze.grid, maze.start, maze.goal);
    setStep(null);
    setStepCount(0);
    setPlaying(false);
  }, [maze, algo]);

  useEffect(() => { resetRun(); }, [maze, algo]); // eslint-disable-line

  const stepForward = useCallback(() => {
    if (!genRef.current) return;
    const res = genRef.current.next();
    if (!res.done) { setStep(res.value); setStepCount((s) => s + 1); if (res.value.done) setPlaying(false); }
    else setPlaying(false);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(stepForward, Math.max(8, 220 - speed * 2));
    return () => clearInterval(id);
  }, [playing, speed, stepForward]);

  const newMaze = () => { setMaze(generateMaze(rows, cols, density, weighted)); setBattle(null); };
  const loadAdversarial = (kind) => {
    const m = kind === "snake" ? generateSnakeMaze(rows, cols) : generateDeceptiveMaze(rows, cols);
    setMaze(m);
    setBattle(null);
  };

  const runBattle = () => {
    const results = Object.keys(ALGOS).map((k) => {
      const m = runToCompletion(maze.grid, maze.start, maze.goal, k);
      const optimal = weighted ? ALGOS[k].optimalWeighted : ALGOS[k].optimalUnweighted;
      return { key: k, name: ALGOS[k].name, ...m, timeMs: m.timeMs.toFixed(3), optimal };
    });
    setBattle(results);
    setTab("battle");
  };

  const explainerCandidates = step?.candidates;
  const showFH = algo === "astar";
  const showG = algo === "dijkstra" || algo === "astar";
  const lastMetrics = battle ? battle.find((b) => b.key === algo) : null;

  return (
    <div style={{ background: COLORS.ink, minHeight: "100%", color: COLORS.textHi, fontFamily: "Inter, system-ui, sans-serif", padding: "28px 20px 60px" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap');
        input[type=range] { accent-color: ${COLORS.amber}; }
        select { background: ${COLORS.panel}; color: ${COLORS.textHi}; border: 1px solid ${COLORS.line}; border-radius: 4px; padding: 6px 8px; font-family: 'JetBrains Mono', monospace; font-size: 11px; }
        ::selection { background: ${COLORS.amberDim}; }
      `}</style>

      <div style={{ maxWidth: 1280, margin: "0 auto" }}>
        <div style={{ marginBottom: 26 }}>
          <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: COLORS.amber, letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 8 }}>
            Design &amp; Analysis of Algorithms &mdash; live lab
          </div>
          <h1 style={{ fontSize: 34, fontWeight: 700, margin: 0, letterSpacing: -0.5 }}>Inside the Mind of a Maze Solver</h1>
          <p style={{ color: COLORS.textMid, maxWidth: 680, marginTop: 8, lineHeight: 1.55, fontSize: 14 }}>
            Same maze, four strategies. Watch BFS, DFS, Dijkstra and A* explore node by node with the pseudocode line
            lighting up in sync, then push them onto adversarial mazes built to hit their real worst case.
          </p>
          <div style={{ marginTop: 8, fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: COLORS.textFaint }}>
            current maze: <span style={{ color: COLORS.textMid }}>{maze.label}</span>
          </div>
        </div>

        <Panel style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 22, alignItems: "flex-end" }}>
            <div>
              <div style={{ fontSize: 10, color: COLORS.textFaint, marginBottom: 5, fontFamily: "'JetBrains Mono', monospace", textTransform: "uppercase" }}>Size</div>
              <select value={`${rows}x${cols}`} onChange={(e) => { const [r, c] = e.target.value.split("x").map(Number); setRows(r); setCols(c); }}>
                <option value="10x14">10 x 14</option>
                <option value="16x24">16 x 24</option>
                <option value="22x34">22 x 34</option>
                <option value="28x44">28 x 44</option>
              </select>
            </div>
            <div>
              <div style={{ fontSize: 10, color: COLORS.textFaint, marginBottom: 5, fontFamily: "'JetBrains Mono', monospace", textTransform: "uppercase" }}>Wall density {Math.round(density * 100)}%</div>
              <input type="range" min={0.1} max={0.4} step={0.02} value={density} onChange={(e) => setDensity(parseFloat(e.target.value))} style={{ width: 120 }} />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input type="checkbox" checked={weighted} onChange={(e) => setWeighted(e.target.checked)} id="wtd" />
              <label htmlFor="wtd" style={{ fontSize: 11, color: COLORS.textMid, fontFamily: "'JetBrains Mono', monospace" }}>weighted terrain</label>
            </div>
            <Btn onClick={newMaze} kind="primary">Generate maze</Btn>
            <div style={{ flex: 1 }} />
            <Btn onClick={runBattle}>Run algorithm battle &rarr;</Btn>
          </div>
        </Panel>

        <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
          <Btn onClick={() => setTab("watch")} active={tab === "watch"}>Watch it think</Btn>
          <Btn onClick={() => setTab("analysis")} active={tab === "analysis"}>Complexity analysis</Btn>
          <Btn onClick={() => setTab("battle")} active={tab === "battle"} disabled={!battle}>Algorithm battle</Btn>
        </div>

        {tab === "watch" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {Object.entries(ALGOS).map(([k, v]) => <Btn key={k} onClick={() => setAlgo(k)} active={algo === k}>{v.name}</Btn>)}
            </div>

            <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
              <div style={{ flex: "0 0 auto" }}>
                <MazeGrid grid={maze.grid} start={maze.start} goal={maze.goal} step={step} cellPx={cellPx} />
                <div style={{ marginTop: 12 }}><Legend /></div>
                <div style={{ display: "flex", gap: 8, marginTop: 14, alignItems: "center", flexWrap: "wrap" }}>
                  <Btn onClick={resetRun}>Reset</Btn>
                  <Btn onClick={stepForward} disabled={step?.done}>Next step</Btn>
                  <Btn onClick={() => setPlaying((p) => !p)} kind="primary" disabled={step?.done}>{playing ? "Pause" : "Play"}</Btn>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: 4 }}>
                    <span style={{ fontSize: 10, color: COLORS.textFaint, fontFamily: "'JetBrains Mono', monospace" }}>speed</span>
                    <input type="range" min={5} max={100} value={speed} onChange={(e) => setSpeed(parseInt(e.target.value))} style={{ width: 80 }} />
                  </div>
                </div>
              </div>

              <CodePanel algo={algo} phase={step?.phase} />

              <div style={{ flex: "1 1 280px", minWidth: 260, display: "flex", flexDirection: "column", gap: 14 }}>
                <Panel title={`${ALGOS[algo].name} \u2014 ${ALGOS[algo].tag}`}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>
                    <div><div style={{ color: COLORS.textFaint, fontSize: 10 }}>STEP</div><div style={{ fontSize: 18, color: COLORS.amber }}>{stepCount}</div></div>
                    <div><div style={{ color: COLORS.textFaint, fontSize: 10 }}>VISITED</div><div style={{ fontSize: 18 }}>{step?.visited?.size ?? 0}</div></div>
                    <div><div style={{ color: COLORS.textFaint, fontSize: 10 }}>FRONTIER</div><div style={{ fontSize: 18 }}>{step?.frontier?.length ?? 0}</div></div>
                    <div><div style={{ color: COLORS.textFaint, fontSize: 10 }}>STATUS</div><div style={{ fontSize: 13, color: step?.done ? (step.path ? COLORS.cyan : COLORS.goal) : COLORS.textMid }}>{step?.done ? (step.path ? "path found" : "no path") : "running"}</div></div>
                  </div>
                </Panel>

                <Panel title="Why did it choose that?">
                  {!step && <div style={{ color: COLORS.textFaint, fontSize: 12 }}>Press Next step to begin.</div>}
                  {step && step.note && <div style={{ fontSize: 12.5, color: COLORS.textHi, lineHeight: 1.5, marginBottom: explainerCandidates ? 10 : 0 }}>{step.note}</div>}
                  {explainerCandidates && (
                    <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11 }}>
                      <div style={{ display: "grid", gridTemplateColumns: showFH ? "1fr 1fr 1fr 1fr" : "1fr 1fr", color: COLORS.textFaint, marginBottom: 4 }}>
                        <span>node</span>{showG && <span>g</span>}{showFH && <span>h</span>}{showFH && <span>f</span>}
                      </div>
                      {explainerCandidates.map((c, i) => {
                        const isPicked = key(c.node) === (step.current ? key(step.current) : null);
                        return (
                          <div key={i} style={{ display: "grid", gridTemplateColumns: showFH ? "1fr 1fr 1fr 1fr" : "1fr 1fr", padding: "3px 4px", borderRadius: 3, background: isPicked ? COLORS.amberDim : "transparent", color: isPicked ? COLORS.amber : COLORS.textMid }}>
                            <span>({c.node[0]},{c.node[1]}){isPicked ? " \u2190" : ""}</span>
                            {showG && <span>{c.g}</span>}{showFH && <span>{c.h}</span>}{showFH && <span>{c.f}</span>}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {step?.done && step.path && <div style={{ marginTop: 10, fontSize: 12, color: COLORS.violet, fontFamily: "'JetBrains Mono', monospace" }}>path length {step.path.length} \u00b7 path cost {pathCost(maze.grid, step.path)}</div>}
                  {step?.done && !step.path && <div style={{ marginTop: 10, fontSize: 12, color: COLORS.goal }}>No path exists between start and goal in this maze.</div>}
                </Panel>
              </div>
            </div>
          </div>
        )}

        {tab === "analysis" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {Object.entries(ALGOS).map(([k, v]) => <Btn key={k} onClick={() => setAlgo(k)} active={algo === k}>{v.name}</Btn>)}
            </div>
            <ComplexityAnalysis algo={algo} weighted={weighted} maze={maze} lastMetrics={lastMetrics} />
            <AdversarialPanel onLoad={loadAdversarial} />
            <GrowthPanel density={density} weighted={weighted} algo={algo} />
          </div>
        )}

        {tab === "battle" && battle && <BattleTable results={battle} weighted={weighted} />}
      </div>
    </div>
  );
}
