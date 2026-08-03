# _planning — Spec & Blueprint

This folder is the single source of truth for **what we are building and why**,
before any code exists. It is deliberately a **brainstorming document**: it makes
assumptions explicit, presents options with a recommendation, and asks the open
questions we need to resolve together.

## How to read it (in order)

### 1. Spec — *what* and *why*
| File | Contents |
|------|----------|
| [`spec/00-overview.md`](spec/00-overview.md) | One-page summary: problem, goals, non-goals, worked example |
| [`spec/01-problem-and-goals.md`](spec/01-problem-and-goals.md) | Problem framing, users, success criteria |
| [`spec/02-url-schema.md`](spec/02-url-schema.md) | The link model + URL schema (the core design tension) |
| [`spec/03-nl-parsing.md`](spec/03-nl-parsing.md) | Turning the sentence into structured fields (deterministic rules parser — the MVP front-end) |
| [`spec/04-server-api-contract.md`](spec/04-server-api-contract.md) | The assumed server's API (we design it) |
| [`spec/05-security-model.md`](spec/05-security-model.md) | Threat model + controls (payments = high stakes) |
| [`spec/06-domain-model.md`](spec/06-domain-model.md) | Money, payee identifiers, the payment-intent state machine |
| [`spec/07-open-questions.md`](spec/07-open-questions.md) | **The brainstorming core — ranked decisions for us to make** |

### 2. Blueprint — *how*
| File | Contents |
|------|----------|
| [`blueprint/architecture.md`](blueprint/architecture.md) | Components, boundaries, request/data flow |
| [`blueprint/tech-stack.md`](blueprint/tech-stack.md) | Language/framework/storage choices + justification |
| [`blueprint/data-model.md`](blueprint/data-model.md) | Concrete entities, fields, states |
| [`blueprint/testing-strategy.md`](blueprint/testing-strategy.md) | How we test parsing (stubbed LLM) and the collect side-effect |
| [`blueprint/delivery-phases.md`](blueprint/delivery-phases.md) | MVP → hardened → production, mapped to issues |

### 3. Decisions — *what we settled*
[`decisions/`](decisions/) — one ADR per resolved open question.

### 4. Research — *where it came from*
[`research/`](research/) — design-exploration outputs (multiple independent
perspectives, adversarially stress-tested) that fed this spec.

## Working agreement

- **Nothing here is final until it becomes an ADR.** The spec presents the
  option space; the ADRs record our choices.
- We resolve `07-open-questions.md` top-down (most decision-shaping first).
- Once the spec is confirmed, the kanban board is loaded and the
  issue → branch → PR → merge flow begins.
