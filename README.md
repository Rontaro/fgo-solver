# FGO 3T Solver

Finds 3-turn farming setups for Fate/Grand Order nodes, with your own servants and a friend support: **https://fgo.rontaro.com**

Pick a quest and a team, or leave slots on "Any" and let the solver choose. It gives the order of skills, targets, Mystic Code and Noble Phantasms, turn by turn, with the damage margin on each wave. Everything runs in the browser; no account is needed.

## What it does not do

- It uses NPs only: no face cards, no critical hits.
- Some servants, skills and CEs are only partly modelled, or not at all. The app marks them.
- Some nodes are rejected: break bars, for example.
- It can miss a 3T that exists. "Any" searches also stop at a time limit.

The [About page](https://fgo.rontaro.com/about) explains the rules of the calculation.

## Report a wrong result

[Open an issue](https://github.com/Rontaro/fgo-solver/issues/new/choose) with the team link ("Share" in the Solver tab) and what happened in game.

## Run it locally

You need Node 24.

```bash
npm install
npm run data   # downloads and compacts the game data from Atlas Academy
npm run dev
```

`npm test` runs the tests, `npm run lint` the linter, `npm run build` the production build.

| Folder | Content |
|---|---|
| `src/engine` | Battle rules: damage, NP gain, buffs, waves |
| `src/solver` | Search for the 3T, "Any" slots, upgrade and CE hints |
| `src/data`, `scripts` | Atlas Academy data, turned into the compact format the engine reads |
| `src/solverui`, `src/roster`, `src/events` | Pages of the app |

## Contributing

Pull requests are welcome, from a fork. For anything large, open an issue first. If you change a battle rule, add a test with the numbers and say where they come from (the game, or Chaldea's Laplace simulator).

## Credits

- Game data and images: [Atlas Academy](https://atlasacademy.io). The data is under ODC-BY 1.0.
- Battle mechanics were cross-checked against [Chaldea](https://chaldea.center)'s Laplace simulator. None of its code is included.

This is a fan-made tool, not affiliated with or endorsed by Aniplex, Lasengle, DELiGHTWORKS or TYPE-MOON. Fate/Grand Order and its assets belong to their owners.

The [MIT license](LICENSE) covers the source code only, not the game data, names or images.
