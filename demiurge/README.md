# DEMIURGE

A pixel-art god simulator for the browser. React + TypeScript for the interface, a plain TypeScript engine on Canvas 2D.
Phases 1 (foundation and living nature), 2 (civilizations), 3 (kingdoms, diplomacy and war), 4 (characters, culture and history) and 5 (living planet) are complete; later phases are listed in [docs/ROADMAP.md](docs/ROADMAP.md).

```bash
npm install
npm run dev      # development server
npm run check    # types, unit tests, static audit
npm run build    # static build in dist/, works from any path
```

## Controls

| Input | Action |
|---|---|
| Wheel, `+` `-` · right or middle drag, `W A S D`, arrows · `Home` | zoom under the pointer · move · whole world |
| `Space` · `1` … `5` | pause · speed 1× 2× 5× 10× 25× |
| `Q` `E` · `Z X C V B N R T Y U H J K` | power category · power in the open category |
| `[` `]` · `Shift [` `Shift ]` · `\` | brush size · strength · shape |
| `I` · `G` · `Del` · `F` | Inspect · Divine Hand · Eraser · follow the selected animal |
| `,` `.` · `O` · `L` · `P` | fly from settlement to settlement · to the latest news · all kingdoms · the Chronicle |
| `M` · `F3` · `~` · `?` · `Esc` | map mode · performance · Dev Console · all controls · close or cancel |

Useful in the Dev Console: `help`, `ff 100` (a hundred years in a minute), `ecotest`, `civtest`, `wartest`, `wartest 3 80 sea`, `histtest`, `yeartest`, `forcetest`, `spawn wolf 10`, `gallery`.

[Design](docs/DESIGN.md) · [Architecture](docs/ARCHITECTURE.md) · [Roadmap](docs/ROADMAP.md)
