# Analysis algorithms (Phase 5)

How a game review is built from engine evaluations. These are this project's own heuristics. They are **not** Chess.com's classification or accuracy algorithms, and their scores will differ.

Every threshold lives in `REVIEW_CONFIG` ([src/engine/config.ts](../src/engine/config.ts)). The entry point is `reviewGame(game, evaluation)` ([src/engine/review.ts](../src/engine/review.ts)). It is a pure function: the same game and evaluations always give the same review.

## Pipeline

1. `analyzeGame` (Phase 4) evaluates every position once: the start position, the position after each move, and any terminal position. MultiPV 2 gives the best move and the second-best alternative.
2. Each move's quality is scored from the two positions around it, so no position is analyzed twice.
3. Each move gets a base classification from its centipawn loss. Brilliant and great are checked on top of that.
4. Accuracy is computed per player from win percentages.

## Evaluation normalization ([evaluation.ts](../src/engine/evaluation.ts))

- UCI scores are given from the side to move's point of view. They are converted to White's point of view as either `{cp}` or `{mate, winner, moves}`. Mate scores are never turned into centipawns at this stage.
- For loss and win-percentage maths, scores are clamped to ±`evalCeilingCp` (1000), and a mate counts as ±1000. Without the clamp, "+9 vs +15" would be scored as a 600 cp mistake when both positions are completely winning.
- Positions that end the game are scored without a search (in `analyzeGame`): checkmate is a mate in 0, and stalemate or insufficient material is 0.
- **Win %** = `50 + 50 · (2 / (1 + e^(−0.00368208 · cp)) − 1)`.

## Centipawn loss and base classification ([classification.ts](../src/engine/classification.ts))

- **Best move:** the engine's top move in the position before.
- **Played-move score:** if the played move is one of the MultiPV lines, its score comes from that same search. Otherwise it is the negated score of the position after the move. Using the same search when possible removes most depth-to-depth noise.
- **Loss** = `max(0, best − played)` from the mover's point of view. It is 0 for the best move and never negative.

| Classification | Loss (cp)         |
| -------------- | ----------------- |
| Best           | engine's top move |
| Excellent      | 0–10              |
| Good           | 11–50             |
| Inaccuracy     | 51–100            |
| Mistake        | 101–200           |
| Blunder        | > 200             |

A move is **forced** when it was the only legal move. Forced moves are still classified, but they are never great or brilliant.

## Great moves ([great.ts](../src/engine/great.ts))

A move is great when it is the engine's best move and the **only** good one: the second-best line is at least `great.minWinGap` (20) win-percentage points worse. It must also not be forced, not an escape from check, and not a recapture on the square where the opponent just captured. The search must have reached at least depth `great.minDepth` (10).

Limitation: this needs MultiPV ≥ 2. With a single line, nothing is ever marked great.

## Brilliant moves ([brilliant.ts](../src/engine/brilliant.ts))

A brilliant move is an objectively strong, non-forced, genuine material sacrifice. All of the following must hold:

1. It is not forced and does not escape check.
2. Its loss is at most `brilliant.maxCpLoss` (10).
3. It sacrifices material along a concrete line. That line is either the engine's line, or the reply actually played in the game followed by the engine's best continuation. The second case covers sacrifices the engine would decline but the opponent accepted.
   - The opponent's reply must capture, and the capture must be **new**: it takes the piece that just moved and that piece could not be captured where it stood, or the capture was not legal before the move.
   - After each of the mover's follow-up moves within `horizonPlies` (6), the mover must still be at least `minSacrifice` (2) points down. Pieces count P1 N3 B3 R5 Q9.
4. Afterwards the mover's win % is at least `minWinAfter` (40), and before the move it was at most `maxWinBefore` (90).
5. Both searches reached at least depth `minDepth` (12).

These rules favour precision over recall. Each rule was added to remove a real false positive seen in replays of engine evaluations from real games:

- **Reply must capture:** a piece given up only later in the line, such as Kasparov–Topalov 7. Nge2.
- **Newly legal capture only:** material that was already hanging, such as 26. Qxd4+ and Blackburne–Shilling 3...Nd4.
- **Checkpoint after the mover's own moves:** trades and pending recaptures.
- **In-check exclusion:** king walks out of check.
- **Already-capturable moved piece:** a doomed piece moved and given up anyway, such as 29...Bb7 30. Rxb7.

With these rules, 24. Rxd4 in Kasparov–Topalov (1999) is found. Two other real games produce no brilliant moves.

**Known limitations**

- Fixed material values. Positional sacrifices worth less than 2 points, such as most pawn gambits, are never brilliant.
- The sacrifice must be taken immediately. A sacrifice declined both by the engine and in the game, or taken only after an intermediate move, is missed.
- A sacrifice that works by removing a defender, leaving an already-attacked piece undefended, is missed.
- Material won back within the horizon cancels the sacrifice, however deep the idea.
- Results depend on search depth and on the lite engine build. The Quick preset (depth 12) is the minimum depth for brilliant moves.

## Accuracy ([accuracy.ts](../src/engine/accuracy.ts))

This is an independent TypeScript re-implementation of the method Lichess documents and uses. The constants come from Lichess's MIT-licensed `scalachess` library (`AccuracyPercent`). No Lichess code was copied; lila itself is AGPL.

- **Move accuracy** = `103.1668100711649 · e^(−0.04354415386753951 · drop) − 3.166924740191411 + 1`, clamped to 0–100. Here `drop` is the fall in the mover's win %. A move that does not lower win % scores 100.
- **Game accuracy** = the mean of:
  - a **volatility-weighted** mean of the move accuracies. Each move is weighted by the standard deviation of win % over a sliding window of `clamp(moves / 10, 2, 8)` positions, and the weight is clamped to 0.5–12, so moves in sharp positions count more;
  - the **harmonic** mean of the move accuracies, which punishes single large blunders.
- A player with no moves gets `null` rather than a made-up score. White and Black are treated symmetrically, and this is tested with mirrored evaluations.
