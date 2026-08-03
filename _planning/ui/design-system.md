# UI — Design System (Nomod-inspired)

A blue-dominant, gradient-forward fintech theme: clean, minimal, bold headings,
rounded cards, soft shadows, a fast/trustworthy mood. Tokens are CSS variables so
light/dark and future rebrands are a data change. **Inspired by Nomod's aesthetic; not
its brand assets.**

## Color tokens

### Brand (both themes)
| token | value | use |
|---|---|---|
| `--brand-600` | `#2F6BFF` | primary blue |
| `--brand-500` | `#3B74FF` | primary hover/lighter |
| `--brand-700` | `#1E4FD8` | primary pressed |
| `--accent-violet` | `#7A5CFF` | gradient end / accents |
| `--gradient-brand` | `linear-gradient(135deg,#3B74FF 0%,#7A5CFF 100%)` | hero + primary CTA |
| `--success` | `#16B364` | succeeded / paid |
| `--warning` | `#F5A524` | pending / low-confidence |
| `--danger` | `#E5484D` | error / revoke |

### Light theme (`:root`)
`--bg #F6F8FF` · `--surface #FFFFFF` · `--surface-2 #F1F4FD` · `--border #E4E9F5`
· `--text #0E1730` · `--text-muted #5B6785`

### Dark theme (`:root[data-theme="dark"]`, and `@media (prefers-color-scheme: dark)`)
`--bg #0A0F20` · `--surface #121A30` · `--surface-2 #0F1730` · `--border #232C47`
· `--text #EAF0FF` · `--text-muted #9AA6C7` (brand + semantic colors unchanged)

## Shape, elevation, type, motion
- **Radius:** `sm 8` · `md 12` (inputs/buttons) · `lg 16` (cards) · `xl 24` (sheets) · `pill 999`.
- **Shadow:** `sm 0 1px 2px rgba(16,23,48,.06)` · `md 0 8px 24px rgba(47,107,255,.10)`
  · `glow 0 8px 30px rgba(59,116,255,.35)` (primary CTA).
- **Type:** Inter (fallback `system-ui`). Display 40/700 · H1 32/700 · H2 24/650 ·
  Body 16/450 · Small 14 · XS 12. Tabular-nums for amounts.
- **Spacing:** 4px base scale (4,8,12,16,24,32,48,64).
- **Motion:** 150–200ms ease-out; respect `prefers-reduced-motion`.

## Components (the kit)
- **Button** — `primary` (gradient + glow), `secondary` (surface + border), `ghost`,
  `danger`; loading + disabled states.
- **Card / Sheet / Modal** — rounded-lg surface, soft shadow; bottom-sheet on mobile.
- **Input / Textarea** — the big NL instruction field is the hero input.
- **AmountDisplay** — formats minor units from the API (tabular-nums); never computes.
- **StatusBadge** — `created/link_opened` (neutral) · `collecting/pending` (warning) ·
  `succeeded` (success) · `failed/expired/canceled` (danger/muted).
- **FlagChip** — low-confidence/force-confirm flags (defaulted currency, large amount,
  unverified alias) with a tooltip; visually urges review.
- **CopyField** — token/link/management-token with copy + "shown once" warning.
- **QRCode**, **ShareButton** (WhatsApp/native share), **ThemeToggle**, **Stepper**
  (payer flow), **Skeleton**, **EmptyState**, **Toast**.

## Accessibility (WCAG 2.1 AA)
Contrast ≥ 4.5:1 for text (validate the gradient-on-white CTA text — use white text on
the darker gradient stop). Full keyboard nav + visible focus rings (brand). Status is not
color-only (icon + label). Respect reduced-motion. Touch targets ≥ 44px.
