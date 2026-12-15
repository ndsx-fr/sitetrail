# 0004. A pipeline of small stages behind interfaces

**Status:** Accepted · 2026-12-15

## Context
The tool will grow: new detectors, an AI discovery mode, new emitters, a hosted runner.
We want to add these without editing working code.

## Decision
`Pipeline` composes stages it receives through its constructor: `Crawler`, `FlowDiscoverer`,
`FlowTracer`, `Scorer` and a list of `Emitter`s. Each is an interface with one job (single
responsibility). Detectors and emitters are registered in lists, so a new rule or output is a
new file plus one line in a registry (open/closed). The CLI is the only composition root.

## Consequences
- Each stage is unit-testable with fakes.
- The hosted product can reuse the pipeline with its own crawler or emitters.
- A little more ceremony than one big function, which we accept.
