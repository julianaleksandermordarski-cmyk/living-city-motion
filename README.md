# Living City Motion

A lightweight JavaScript adapter for smoothing authoritative agent positions in simulations and 3D worlds using [YUKA](https://github.com/Mugen87/yuka).

Extracted from the ongoing Living City simulation project, this standalone library separates rendering from simulation state. It is an initial public release of an existing component, not a complete city simulator.

## Features

- Smooth motion between authoritative position snapshots without writing back to the simulation.
- Follow previously supplied route waypoints rather than inventing navigation.
- Gate interpolation against building footprints; snap to the authoritative destination when no safe interpolation is available.
- Preserve agent identity and handle arrivals, removals, indoor positions and large jumps.
- Bound frame time and expose diagnostic counters.
- Renderer-agnostic ESM API with a pinned YUKA dependency.

## Quick start

Requirements: Node.js 20+ and npm.

```sh
git clone https://github.com/julianaleksandermordarski-cmyk/living-city-motion.git
cd living-city-motion
npm ci
npm test
npm run demo
```

```js
import { createYukaVisualMotion } from './src/yuka-visual-motion.js';

const motion = createYukaVisualMotion();
motion.setResidents([{id: 'agent-1', position: {x: 0, y: 0, z: 0}}]);
motion.setResidents([{id: 'agent-1', position: {x: 3, y: 0, z: 0}, moving: true}]);
motion.tick(0.04);
console.log(motion.position('agent-1'));
```

## API

| Method | Purpose |
| --- | --- |
| `setResidents(residents, options?)` | Accept a full authoritative snapshot; returns display records. |
| `setBuildings(buildings)` | Update obstacle footprints. |
| `tick(seconds)` | Advance visual motion by bounded elapsed seconds. |
| `position(id)` | Return a copy of the visual position or null. |
| `diagnostics()` | Inspect counters and current visual offset. |

See [API notes](docs/API.md) for coordinate conventions and limitations.

## Status and maintenance

The source and 14 regression tests originate in the private Living City development project, with production configuration and data excluded. The initial public version is intended for developers exploring authoritative simulations, agent visualization and network snapshot interpolation. External adoption and usage metrics have not yet been established. Contributions, reproducible bug reports and test cases are welcome.

## License

MIT. The dependency YUKA is independently licensed under MIT.
