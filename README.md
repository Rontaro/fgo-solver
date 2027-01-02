# FGO 3T Solver

Finds 3-turn farming setups for Fate/Grand Order nodes, with your own servants and a friend support: **https://fgo.rontaro.com**

Pick a quest and a team, or leave slots on "Any" and let the solver choose. It gives the order of skills, targets, Mystic Code and Noble Phantasms, turn by turn, with the damage margin on each wave. The Upgrade tab shows which upgrades would open the most nodes for your roster. The Story tab walks through the main story battle by battle, with no spoilers: what to expect, who to bring from your roster, and a button to look for a win. Everything runs in the browser; no account is needed.

## Example

A level 90+ node, Pirate Hunt - Pride+ Rank, with Morgan at NP1 and a level 100 MLB Kaleidoscope. One Koyanskaya of Light is the friend support.

![The node's three waves and the team](docs/images/node-and-team.png)

The solver's answer. The percentages are the damage margin on each wave: 100% is exactly enough to clear it at the lowest damage roll.

![The 3-turn solution, turn by turn](docs/images/solution.png)

To try it, open the Solver tab and choose "Load an example".

## What it does not do

- A 3T uses NPs only: no face cards, no critical hits. When there is no 3T, "Try in 4 turns" also counts face cards, with chains and critical hits; those results are likely, not certain, because the damage your team takes is not calculated.
- Some servants, skills and CEs are only partly modelled, or not at all. The app marks them.
- Some nodes cannot be a 3T: break bars, for example. Those, and the story quests, can be played as a "long battle": several turns, HP bars that break, the enemies' attacks, face cards, and the supports the quest lends, with your team or one built from your roster. That one is an estimate: cards and attacks count on average.
- Grand servants (JP) count for their +1000 ATK only. Their own board and the two extra CEs, which work in Grand battles and some challenge quests, are not calculated.
- It can miss a 3T that exists. "Any" searches also stop at a time limit.

The [About page](https://fgo.rontaro.com/about) explains the rules of the calculation.

## How it's tested

- **Automated tests** (`npm test`) cover the battle rules, the solver and the app. Some replay whole fights and compare the numbers with Chaldea's Laplace simulator.
- **Teams shared by players.** We replayed 2,000 teams from [Chaldea](https://chaldea.center) that clear their node in three turns in Laplace. Results on 2 January 2027:

| Check | Result |
|---|---|
| Our engine also clears the node | 1,954 of 1,987 teams it could load (98%) |
| Same, leaving out teams that fail and use something we know is not modelled | 1,954 of 1,968 (99%) |
| On 1,940 of the teams our engine clears (all but 14), the solver finds a 3T by itself in 10 seconds | 1,908 (98%) |

So the solver misses some clears that exist. This comparison does not measure the opposite mistake, a 3T shown here that fails in game: if you find one, please report it. The [full report](test/laplace/report.md) lists the causes.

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
| `src/solverui`, `src/roster`, `src/events`, `src/story` | Pages of the app |

## Contributing

Pull requests are welcome, from a fork. For anything large, open an issue first. If you change a battle rule, add a test with the numbers and say where they come from (the game, or Chaldea's Laplace simulator).

## Credits

- Game data and images: [Atlas Academy](https://atlasacademy.io). The data is under ODC-BY 1.0.
- Battle mechanics were cross-checked against [Chaldea](https://chaldea.center)'s Laplace simulator. None of its code is included.

This is a fan-made tool, not affiliated with or endorsed by Aniplex, Lasengle, DELiGHTWORKS or TYPE-MOON. Fate/Grand Order and its assets belong to their owners.

The [MIT license](LICENSE) covers the source code only, not the game data, names or images.
