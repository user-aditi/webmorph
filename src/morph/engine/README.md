# WebMorph engine

The domain-free core of CampusMorph. It turns a request into an ordered, explained layout of components that a
domain already renders. It knows nothing about students, records, databases or models, and imports nothing from
outside this folder (checked by `tests/engine-domain.test.ts`).

```
npm run engine:demo   # composes a payments operations console and the student portal with this same code
```

## What a domain supplies

| Input | Type | Example (payments operations, `tests/fixtures/operations-domain.ts`) |
|---|---|---|
| Objectives with ordered workflows | `EngineCatalog.intents` | investigate failures: failed transactions → root cause → related events → resolution |
| Steps that can appear | `EngineCatalog.steps` | label, width, phone cost, manual controls |
| Words that point at objectives | `Lexicon` | "failed", "declined", "refund" |
| Live urgency per step, 0..1 | `Signals` | refund queue 0.9 |
| What the user pinned, hid or used | `Preferences` | learned weights from `learning.ts` |

## What it returns

`composeWith(catalog, slots, signals?, preferences?, device?, emptySteps?, weights?)` returns a `Layout`: the steps
in order, each with its factors and score (relevance 0.40, workflow 0.20, urgency 0.15, preference 0.20,
device 0.05), size and reason. The same inputs always give the same layout.

## Files

- `types.ts`: the shared types.
- `detect.ts`: rule scoring, typo correction and follow-up detection (`detectWith`).
- `compose.ts`: candidates, dependencies (`after`), score order, saved order, urgent mode, sizes (`composeWith`).
- `learning.ts`: dated preference evidence that fades with a 14-day half-life.
- `counterfactual.ts`: "what would change this layout", by composing again with one cause removed.

## Boundary

Permissions, ownership, calculations, the model prompt and storage stay in the domain's own code. The engine only
orders components the domain has already decided the signed-in user may see. It is not published as a separate
package; this folder is its boundary.
