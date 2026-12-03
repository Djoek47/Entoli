# Token economics

Internal. Numbers and the reasoning behind them.

## The model

- **One subscription: $299 / month → 120,000 tokens**, granted on `invoice.paid` (`ENTOLI_PRICE_CENTS`, `ENTOLI_TOKENS_PER_PERIOD`; Stripe price `entoli_l2_monthly`). Layer 1, 2 or 3 is a choice per app, at the same price: deeper layers simply spend more tokens (an interview turn costs 1×, 2× or 3×; AI answers on Layers 2 and 3). **Teams** (we do it for you): from $2,500 once, then the subscription. Packs: **10,000 tokens for $25** (`ENTOLI_PACK_CENTS`, `ENTOLI_TOKENS_PER_PACK`). Unused tokens never expire.
- **Value of a token** = price / tokens per period = $299 / 120,000 = **$0.00249**. Packs sell tokens at $0.0025: never cheaper than the subscription.
- **Price of an action, in tokens** = ⌈ what it costs us × margin ÷ value of a token ⌉, with a margin of **2.5×** (`ENTOLI_MARGIN`). A test fails if any action would sell below cost × margin.
- What costs us nothing (looking around, editing by hand, the deterministic layer proposal, typing to a bar on the device) costs **0 tokens** and leaves no ledger row.

## Current prices

| Action | Our cost (estimate) | Tokens | Charged |
|---|---|---|---|
| Read the code (static) | $0.003 | 4 | $0.010 |
| Read the code, with the model review | $0.60 | 603 | $1.50 |
| Interview turn (×2 on Layer 2, ×3 on Layer 3) | $0.02 | 21 | $0.05 |
| Live voice, per started minute | $0.05 | 51 | $0.13 |
| Start a sandbox (up to 30 min) | $0.06 | 61 | $0.15 |
| Prepare one changed file | $0.08 | 81 | $0.20 |
| Draft a skill from a description | $0.06 | 61 | $0.15 |
| Voice command understood by the AI | $0.01 | 11 | $0.03 |
| A spoken line in a natural voice (members, OpenAI) | $0.004 | 5 | $0.012 |
| Layer proposal | $0 | 0 | free |

**What 120,000 tokens buy** (any mix): about 5,700 interview turns, or 2,350 minutes of live voice, or 1,960 sandboxes, or 199 full model reviews. A typical first app (one model review, 30 interview turns, 3 sandboxes, 10 prepared files, 30 minutes of voice) uses about 3,760 tokens, so a month covers about 32 apps like it.

## Where the cost estimates come from

They are estimates from provider list prices and typical sizes. **Re-check them when provider prices change** and update `ENTOLI_COST_ASSUMPTIONS` (JSON, USD per action), e.g. `{"liveVoiceMinute": 0.08}`; the token prices follow automatically. To pin one price regardless of cost: `ENTOLI_COSTS='{"interviewTurn": 15}'`.

- Model calls: input + output tokens at the configured model's list price. A model review reads up to `ANALYSIS_MAX_INPUT_TOKENS` and writes up to `ANALYSIS_MAX_OUTPUT_TOKENS`: the largest single cost.
- Live voice: the realtime provider's audio-in and audio-out minutes. Entoli's sessions mostly listen and speak short confirmations.
- Sandboxes: VM time, bounded by the 30-minute session cap.

## Watching it

- Every grant and spend is a row in `credit_ledger` (the account's History in Billing; all accounts in Admin).
- Real model spend per app is metered separately (`usage.cost_micros`, from the provider's reported tokens): compare it with tokens charged to check the estimates.
- Admins are never charged and can give tokens to testers (`/dashboard/admin`).
