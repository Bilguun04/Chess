# Chess Analyzer — Agent Instructions

## 1. Project Overview

Build a free, lightweight, web-based chess game analyzer that provides an alternative to Chess.com's Game Review feature.

The application allows users to submit a completed Chess.com game URL, analyze the game using Stockfish, and receive a comprehensive game review without creating an account or paying for a subscription.

### Core Value Proposition

Paste your chess game. Get unlimited free game reviews. No account required.

### Project Objectives

- Provide free and unlimited chess game analysis.
- Minimize infrastructure and operational costs.
- Perform chess engine computations entirely on the client side.
- Deliver a responsive, intuitive, and modern user experience.
- Maintain a clean, modular, testable, and maintainable codebase.
- Avoid unnecessary architectural complexity.

## 2. MVP Scope

### Required Features

- Chess.com game URL input.
- Retrieval of completed chess games.
- PGN input as a fallback.
- PGN parsing and validation.
- Interactive chessboard.
- Move history and navigation.
- Stockfish-powered position evaluation.
- Best move recommendations.
- Move classification.
- Player accuracy calculation.
- Brilliant move detection.
- Evaluation bar.
- Game evaluation graph.
- Game review summary.
- Analysis progress indicator.
- Responsive desktop and mobile layouts.
- Meaningful loading and error states.

### Explicitly Out of Scope

Do not implement any of the following unless explicitly requested:

- User registration.
- Authentication or authorization.
- Databases.
- Persistent server-side game history.
- User profiles.
- AI coaching or LLM integration.
- Payment processing.
- Subscription systems.
- Multiplayer functionality.
- Social features.
- Microservices.
- Docker or Kubernetes.
- Redis.
- Background server-side analysis.
- Premium features.
- Advertisement integration.

Do not introduce infrastructure merely to anticipate hypothetical future requirements.

## 3. Technology Stack

### Frontend

- React
- Vite
- TypeScript
- Tailwind CSS
- react-chessboard
- chess.js
- Recharts

### Backend

- Cloudflare Workers
- Hono
- TypeScript

### Chess Engine

- Stockfish compiled to WebAssembly.
- Browser Web Workers for background engine computation.
- Universal Chess Interface (UCI) for engine communication.

### Testing and Quality Assurance

- Vitest
- React Testing Library
- Playwright
- ESLint
- Prettier
- TypeScript strict mode

### Deployment

- Cloudflare Workers with static assets.
- Wrangler CLI.
- GitHub Actions for continuous integration.

Prefer a single repository and a single deployment.

Do not introduce additional frameworks, dependencies, or external services without a clear technical justification.

## 4. System Architecture

The application consists of three logical layers.

### Presentation Layer

Responsible for:

- Game URL input.
- PGN input.
- Chessboard rendering.
- Move navigation.
- Analysis progress.
- Move classifications.
- Player accuracy scores.
- Evaluation graphs.
- Game summaries.
- Error presentation.

### Client-Side Analysis Layer

Responsible for:

- PGN parsing.
- Chess position generation.
- Stockfish lifecycle management.
- UCI communication.
- Position evaluation.
- Principal variation extraction.
- Move classification.
- Brilliant move detection.
- Accuracy calculation.

This layer must execute on the user's device.

CPU-intensive engine operations must run inside a browser Web Worker to prevent blocking the main UI thread.

### Serverless API Layer

Responsible for:

- Validating game import requests.
- Retrieving publicly available completed games.
- Normalizing external game data.
- Handling upstream API failures.
- Returning PGN and game metadata.

The Cloudflare Worker must not execute Stockfish or perform computationally expensive chess analysis.

The backend should remain stateless.

## 5. Repository Structure

Use the following structure as an initial architectural guideline. Adapt it only when there is a clear technical reason.

```text
chess-analyzer/
├── src/
│   ├── components/
│   │   ├── chess/
│   │   │   ├── ChessBoard.tsx
│   │   │   ├── EvaluationBar.tsx
│   │   │   ├── MoveHistory.tsx
│   │   │   └── MoveNavigation.tsx
│   │   ├── analysis/
│   │   │   ├── AccuracyScore.tsx
│   │   │   ├── EvaluationGraph.tsx
│   │   │   ├── GameSummary.tsx
│   │   │   ├── MoveClassification.tsx
│   │   │   └── AnalysisProgress.tsx
│   │   └── common/
│   ├── pages/
│   │   ├── Home.tsx
│   │   └── Analysis.tsx
│   ├── engine/
│   │   ├── stockfish.ts
│   │   ├── stockfish.worker.ts
│   │   ├── uci.ts
│   │   ├── evaluation.ts
│   │   ├── classification.ts
│   │   ├── accuracy.ts
│   │   ├── brilliant.ts
│   │   └── analyzer.ts
│   ├── hooks/
│   │   ├── useChessGame.ts
│   │   └── useAnalysis.ts
│   ├── services/
│   │   └── game.service.ts
│   ├── types/
│   │   ├── chess.ts
│   │   └── analysis.ts
│   ├── utils/
│   ├── App.tsx
│   └── main.tsx
├── worker/
│   ├── index.ts
│   ├── routes/
│   │   └── games.ts
│   ├── services/
│   │   └── chesscom.ts
│   └── validation.ts
├── public/
│   └── stockfish/
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── fixtures/
│   └── e2e/
├── .github/
│   └── workflows/
├── CLAUDE.md
├── README.md
├── package.json
├── tsconfig.json
├── vite.config.ts
└── wrangler.jsonc
```

Do not create empty modules or directories solely to match this structure. Introduce them as functionality is implemented.

## 6. Game Import Requirements

The primary user input should be a Chess.com game URL.

Example:

```text
https://www.chess.com/game/live/189560631320
```

The backend should expose:

```http
POST /api/import
```

Example request:

```json
{
  "url": "https://www.chess.com/game/live/189560631320"
}
```

Example successful response:

```json
{
  "gameId": "189560631320",
  "source": "chess.com",
  "white": {
    "username": "Player1",
    "rating": 1500
  },
  "black": {
    "username": "Player2",
    "rating": 1520
  },
  "result": "1-0",
  "pgn": "1. e4 e5 2. Nf3 Nc6 ..."
}
```

These values are illustrative, not actual game data.

### Important API Constraint

Chess.com's documented public API primarily exposes player-based game archives rather than direct game-ID retrieval.

Before implementing the importer:

1. Review the current official Chess.com API documentation.
2. Determine whether reliable URL-only game retrieval is supported.
3. Verify applicable API terms and usage restrictions.
4. Document the chosen retrieval strategy.
5. Test the strategy against real completed public games.

Do not invent API endpoints.

Do not silently depend on undocumented or unstable endpoints.

If URL-only importing is not reliably supported, implement a graceful fallback using PGN input or additional player and game-date information.

### Security Requirements

- Accept only explicitly supported URL formats.
- Validate protocol, hostname, path, and game identifier.
- Never fetch arbitrary user-provided URLs.
- Prevent server-side request forgery.
- Construct upstream requests using trusted API origins.
- Reject malformed requests.
- Implement upstream request timeouts.
- Handle rate limits and unavailable games gracefully.
- Apply reasonable request-size limits.
- Analyze only completed games.
- Do not implement live-game assistance.

## 7. Stockfish Integration

Stockfish must run locally inside the user's browser using WebAssembly.

Use the UCI protocol to communicate with the engine.

Example commands:

```text
uci
isready
ucinewgame
position startpos moves e2e4 e7e5
go depth 16
stop
quit
```

The engine integration must:

- Initialize asynchronously.
- Wait for engine readiness.
- Support configurable analysis depth.
- Parse UCI evaluation responses.
- Extract centipawn scores.
- Extract mate scores.
- Extract best moves.
- Extract principal variations.
- Report analysis progress.
- Support cancellation.
- Prevent overlapping analysis requests.
- Release engine resources when no longer needed.
- Handle engine initialization and execution failures.

Use a single-threaded WASM build as the initial baseline for compatibility.

Only introduce multithreaded Stockfish after verifying browser compatibility and cross-origin isolation requirements.

### Analysis Configuration

Suggested initial configuration:

- Quick analysis: depth 12.
- Standard analysis: depth 16.
- Deep analysis: depth 20.

These values are starting points and should be benchmarked on desktop and mobile devices.

Do not guarantee that analysis will finish within a fixed time.

## 8. Chess Analysis Pipeline

The analysis process should follow this sequence:

1. Import or receive PGN.
2. Validate and parse the game.
3. Reconstruct all chess positions.
4. Evaluate the initial position.
5. Evaluate each subsequent position.
6. Identify the engine's recommended moves.
7. Compare actual moves against recommended moves.
8. Normalize evaluation scores.
9. Classify each move.
10. Detect brilliant and great moves.
11. Calculate player accuracy.
12. Generate the game summary.
13. Render the results.

Reuse existing position evaluations where possible instead of unnecessarily analyzing the same position multiple times.

Support cancellation and incremental progress updates throughout the pipeline.

## 9. Move Classification

Support the following classifications:

| Classification | Symbol |
|---|---|
| Brilliant | !! |
| Great | ! |
| Best | ★ |
| Excellent | ✓ |
| Good | ✓ |
| Inaccuracy | ?! |
| Mistake | ? |
| Blunder | ?? |

### Initial Classification Algorithm

Use centipawn loss as an initial baseline.

| Classification | Centipawn Loss |
|---|---|
| Best | Engine's recommended move |
| Excellent | 0–10 |
| Good | 11–50 |
| Inaccuracy | 51–100 |
| Mistake | 101–200 |
| Blunder | Greater than 200 |

These thresholds are provisional and must not be represented as Chess.com's actual classification algorithm.

### Evaluation Requirements

- Normalize all evaluations to a consistent perspective.
- Calculate move quality from the moving player's perspective.
- Handle White and Black symmetrically.
- Handle mate scores separately from centipawn scores.
- Handle terminal positions correctly.
- Account for engine evaluation instability.
- Avoid negative centipawn loss caused by search noise.
- Do not treat every non-best move as a mistake.
- Keep classification thresholds configurable.

After establishing a working baseline, investigate expected-score or winning-probability-based classification to improve consistency across different positions.

## 10. Brilliant Move Detection

Stockfish does not directly classify moves as brilliant.

Implement brilliant move detection as a separate heuristic module.

A candidate brilliant move should generally satisfy the following:

- The move is objectively strong.
- The move is among the engine's best choices.
- The move involves a meaningful material sacrifice or exceptional tactical resource.
- The sacrifice is supported by engine analysis.
- The move maintains or improves the player's expected outcome.
- The move is not merely an obvious recapture.
- The move is not simply a forced response.
- The classification is supported by sufficient engine search depth.

Do not classify a move as brilliant solely because it sacrifices material.

Use principal variations and material changes to investigate whether a sacrifice is genuine and tactically justified.

Prioritize precision over frequency. It is preferable to miss a potential brilliant move than to repeatedly label ordinary moves as brilliant.

Document all heuristics and known limitations.

Implement great move detection separately, potentially using the difference between the best move and available alternatives.

## 11. Accuracy Calculation

Calculate an accuracy score for each player between 0 and 100.

The algorithm should:

- Evaluate each move relative to the best available alternative.
- Penalize significant deterioration in position quality.
- Distinguish minor inaccuracies from major mistakes.
- Handle forced moves and terminal positions.
- Treat both players consistently.
- Produce deterministic results for identical analysis inputs.
- Handle empty or incomplete games gracefully.

Prefer an established and documented expected-score-based approach over an arbitrary average centipawn loss conversion.

If adapting an existing open-source accuracy formula, verify its license and provide appropriate attribution.

Do not claim that the resulting score is identical to Chess.com's proprietary accuracy score.

## 12. Data Models

Define strongly typed interfaces for:

- ImportedGame
- Player
- ChessMove
- ChessPosition
- EngineEvaluation
- PrincipalVariation
- MoveClassification
- MoveAnalysis
- PlayerAccuracy
- GameAnalysis
- AnalysisProgress

Represent centipawn and mate evaluations using distinct types or a discriminated union.

Avoid using `any`.

Keep chess analysis data independent of React components and Cloudflare-specific runtime types.

## 13. User Interface Requirements

### Landing Page

Include:

- Application name.
- Short description.
- Chess.com game URL input.
- Analyze button.
- PGN fallback.
- Clear validation messages.
- A statement that analysis is free and does not require registration.

### Analysis Page

Include:

- White and Black player information.
- Player accuracy scores.
- Interactive chessboard.
- Evaluation bar.
- Move history.
- Move classifications.
- Best move recommendations.
- Evaluation graph.
- Game summary.
- Analysis progress and cancellation controls.

### Design Principles

- Minimal and modern.
- Responsive on desktop and mobile.
- Accessible keyboard navigation.
- Clear visual hierarchy.
- Consistent spacing and typography.
- Move classifications distinguishable by text and symbols, not color alone.
- No unnecessary animations.
- No unnecessary dashboard features.

Create an original visual identity rather than copying Chess.com's interface or assets.

## 14. Testing Strategy

Follow test-driven development where practical.

Use the Red-Green-Refactor workflow:

1. Write a failing test.
2. Implement the minimum required functionality.
3. Verify that the test passes.
4. Refactor without changing behavior.

### Unit Tests

Prioritize:

- PGN parsing.
- Game URL validation.
- Game identifier extraction.
- UCI response parsing.
- Evaluation normalization.
- Centipawn loss calculation.
- Move classification.
- Brilliant move detection.
- Accuracy calculation.
- Mate score handling.
- Terminal position handling.

### Integration Tests

Cover:

- Cloudflare Worker endpoints.
- External API response normalization.
- Invalid game requests.
- Missing games.
- Upstream rate limits.
- Upstream API failures.
- Stockfish communication.
- Analysis pipeline execution.
- Cancellation and cleanup.

Mock external API requests in automated tests.

### Chess Fixtures

Maintain a collection of PGN and FEN fixtures covering:

- Standard games.
- Checkmate.
- Stalemate.
- Promotions.
- Castling.
- En passant.
- Forced moves.
- Winning and losing positions.
- Obvious blunders.
- Sound sacrifices.
- Unsound sacrifices.
- Potential brilliant moves.

Do not rely exclusively on live Stockfish execution for unit tests. Use deterministic mocked engine evaluations for algorithmic tests.

### End-to-End Tests

Cover the complete user journey:

- Submit a game URL or PGN.
- Import the game.
- Display the chessboard.
- Start analysis.
- Display analysis progress.
- Complete analysis.
- Display accuracy scores.
- Navigate moves.
- Inspect classifications.
- Handle import failures.

## 15. Code Quality Standards

- Enable TypeScript strict mode.
- Prefer pure functions for chess analysis algorithms.
- Separate business logic from presentation.
- Keep React components focused on rendering and interaction.
- Avoid unnecessary abstractions.
- Avoid duplicated logic.
- Use descriptive names.
- Prefer composition over inheritance.
- Handle errors explicitly.
- Avoid hardcoded configuration values.
- Avoid global mutable state.
- Keep functions small and focused.
- Document non-obvious chess heuristics.
- Do not suppress compiler or linter errors without justification.
- Do not remove existing tests merely to make the test suite pass.

Use established libraries for chess rules, legal move generation, and PGN parsing instead of implementing them from scratch.

## 16. Cloudflare Deployment

Deploy the application using Cloudflare Workers with static assets.

Use a single origin for frontend and API requests where practical.

Suggested deployment:

```text
chess.bilguuntegshbayar.com
```

Example API endpoint:

```text
https://chess.bilguuntegshbayar.com/api/import
```

Requirements:

- Configure Wrangler.
- Support local development.
- Serve production frontend assets.
- Route API requests to Hono.
- Support client-side navigation.
- Configure appropriate WASM asset handling.
- Verify required browser security headers.
- Avoid exposing secrets to the frontend.
- Minimize Worker invocations and resource consumption.
- Do not provision D1, KV, R2, or other Cloudflare resources without approval.

Do not deploy to production or modify DNS without explicit user authorization.

## 17. Continuous Integration

Configure GitHub Actions to run:

- Dependency installation.
- Linting.
- Formatting checks.
- Type checking.
- Unit tests.
- Integration tests.
- Production build.

Use reproducible dependency installation and commit the package lockfile.

All required checks must pass before a feature is considered complete.

Do not configure automatic production deployment until explicitly requested.

## 18. Development Roadmap

### Phase 1 — Technical Feasibility

- Investigate Chess.com game import.
- Verify Stockfish WASM compatibility.
- Verify Cloudflare deployment compatibility.
- Review relevant licenses and API restrictions.
- Document unresolved technical constraints.

### Phase 2 — Project Foundation

- Initialize React, Vite, and TypeScript.
- Configure Tailwind CSS.
- Initialize Cloudflare Worker and Hono.
- Configure testing and linting.
- Establish the minimal repository structure.

### Phase 3 — Game Import

- Implement URL validation.
- Implement the supported Chess.com retrieval strategy.
- Implement PGN fallback.
- Implement PGN parsing.
- Add game import tests.

### Phase 4 — Chess Engine

- Integrate Stockfish WASM.
- Implement UCI communication.
- Implement position evaluation.
- Implement asynchronous game analysis.
- Implement progress reporting and cancellation.

### Phase 5 — Analysis Algorithms

- Implement evaluation normalization.
- Implement move classification.
- Implement accuracy calculation.
- Implement brilliant move detection.
- Implement great move detection.
- Add deterministic algorithm tests.

### Phase 6 — User Interface

- Implement the landing page.
- Implement the analysis page.
- Integrate the chessboard.
- Implement move navigation.
- Implement evaluation visualization.
- Implement game summaries.
- Implement responsive layouts.

### Phase 7 — Quality Assurance

- Complete integration testing.
- Complete end-to-end testing.
- Benchmark engine performance.
- Test desktop and mobile compatibility.
- Review accessibility.
- Review security and licensing.
- Prepare deployment documentation.

## 19. Agent Operating Instructions

When working on this repository:

1. Inspect the existing repository before making changes.
2. Read this file and the README.
3. Understand existing architectural decisions.
4. Identify the current development phase.
5. Propose a concise implementation plan.
6. Implement functionality incrementally.
7. Write or update relevant tests.
8. Run the appropriate quality checks.
9. Fix failures introduced by your changes.
10. Summarize completed work and remaining issues.

### Agent Restrictions

- Do not expand the project beyond the defined MVP.
- Do not introduce databases or authentication.
- Do not introduce AI services.
- Do not rewrite working functionality unnecessarily.
- Do not perform unrelated refactoring.
- Do not invent external API capabilities.
- Do not assume undocumented library behavior.
- Do not introduce paid dependencies or services without approval.
- Do not create unnecessary configuration files.
- Do not commit secrets.
- Do not execute destructive commands without approval.
- Do not commit, push, deploy, or modify cloud resources without explicit authorization.
- Do not claim that tests passed unless they were executed successfully.
- Do not hide unresolved technical problems.

When multiple implementation approaches exist, prefer the simplest solution that satisfies the current requirements.

If a requirement is technically infeasible, explain the limitation and propose the smallest viable alternative.

### Task Completion Report

After completing each development task, report:

- What was implemented.
- Files created or modified.
- Architectural decisions.
- Tests added or updated.
- Actual test and build results.
- Known limitations.
- Recommended next task.

## 20. Definition of Done

The MVP is complete when:

- A user can submit a supported completed chess game.
- The application successfully imports or parses its PGN.
- Stockfish analyzes the game entirely in the browser.
- Every played move receives an appropriate analysis result.
- White and Black receive accuracy scores.
- Brilliant moves and blunders are identifiable.
- Users can navigate through the game.
- Users can inspect engine recommendations.
- Evaluation graphs and game summaries are displayed.
- The application works on desktop and mobile.
- No registration or database is required.
- No server-side chess computation is required.
- Required automated tests pass.
- The production build succeeds.
- Deployment to Cloudflare is supported.
- Applicable open-source licenses and attribution requirements are satisfied.

## 21. Reference Documentation

Prefer official documentation when making technical decisions.

- Cloudflare Workers: https://developers.cloudflare.com/workers/
- Wrangler: https://developers.cloudflare.com/workers/wrangler/
- Hono: https://hono.dev/
- React: https://react.dev/
- Vite: https://vite.dev/
- Stockfish: https://github.com/official-stockfish/Stockfish
- Stockfish.js: https://github.com/nmrugg/stockfish.js
- chess.js: https://github.com/jhlywa/chess.js
- Chess.com Public API: https://www.chess.com/news/view/published-data-api

Verify current documentation before relying on version-specific APIs or configuration options.

## 22. Guiding Principle

Build the smallest reliable application that provides meaningful, unlimited, free chess game analysis.

Prioritize correctness, performance, maintainability, and user experience over architectural sophistication.
