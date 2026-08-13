# Inside the Mind of a Maze Solver

A visual and experimental comparison of BFS, DFS, Dijkstra's Algorithm and A* — built for a
Design and Analysis of Algorithms (DAA) submission.

Watch each algorithm explore a maze node by node, with the pseudocode line lighting up in sync,
see why each one picks its next move, check the complexity claims against real measured data,
and run adversarial mazes built to force each algorithm's actual worst case.

## Run locally

```bash
npm install
npm run dev
```

Then open the local URL Vite prints (usually `http://localhost:5173`).

## Build for production

```bash
npm run build
npm run preview
```

## Deploy to Vercel

**Option A — GitHub (recommended)**
1. Push this folder to a new GitHub repository.
2. Go to [vercel.com/new](https://vercel.com/new) and import that repository.
3. Vercel auto-detects the Vite framework preset — leave the defaults (`npm run build`, output
   directory `dist`) and click **Deploy**.

**Option B — Vercel CLI**
```bash
npm install -g vercel
vercel
```
Follow the prompts; it will detect Vite automatically.

## Project structure

```
├── index.html          entry HTML
├── src/
│   ├── main.jsx         mounts the React app
│   └── MazeLab.jsx       the entire lab: maze generation, BFS/DFS/Dijkstra/A*
│                          as step generators, binary heap, pseudocode tracer,
│                          complexity analysis, adversarial mazes, algorithm battle
├── package.json
└── vite.config.js
```

## What's inside

- **Watch it think** — step through or auto-play BFS, DFS, Dijkstra, and A* on the same maze,
  with the pseudocode panel highlighting exactly which lines are executing.
- **Why did it choose that?** — live g(n)/h(n)/f(n) comparison of the real candidate nodes at
  each decision point.
- **Complexity analysis** — time/space/best/worst case per algorithm, live V/E/branching-factor
  stats for the current maze, and an honest note on what's asymptotically true of this exact
  implementation (it uses a real binary heap, so Dijkstra/A* really are O((V+E) log V) here).
- **Adversarial mazes** — a single-path "snake" maze that forces every algorithm toward O(V+E),
  and a deceptive-heuristic maze that neutralizes A*'s usual advantage over Dijkstra.
- **Empirical growth check** — runs the selected algorithm across four maze sizes and charts
  nodes explored, to check the Big-O claim against real numbers.
- **Algorithm battle** — runs all four on the identical maze and reports nodes explored, path
  length, path cost, execution time, and peak frontier size, all measured live.
