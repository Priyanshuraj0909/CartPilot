# CartPilot — mentor presentation and viva guide

Use this as the current presentation reference alongside [DEMO_SCRIPT.md](DEMO_SCRIPT.md).
The repository's `VIVA_QA.md` contains an older quick-reference summary; use the
current account, buyer-commerce, Phase 18 and verification details in this guide.

## 1. Project in one sentence

**CartPilot is an e-commerce decision-support platform that helps merchants understand
catalog, inventory, pricing and sales signals, coordinates specialist recommendations,
and keeps the merchant in control of any action. It also includes a buyer storefront
with guarded shopping-cart and test-checkout workflows.**

## 2. Presentation opening (30–45 seconds)

> “Online merchants make related decisions in separate places. A discount may increase
> demand for a product that is already low in stock, while a price change can conflict
> with a promotion. CartPilot brings those signals together. Four deterministic
> specialists analyze pricing, replenishment, promotions and product listings. A Master
> Orchestrator combines their results into an explainable priority plan. The system
> validates actions and requires human approval and a separate confirmation. This demo
> uses synthetic data; it does not claim live Shopify changes or measured revenue lift.”

If asked about the buyer side, add:

> “CartPilot also has a storefront where shoppers can discover products and create
> server-priced carts. Approval and checkout are separate steps; checkout is simulated
> or restricted to payment-provider test mode.”

## 3. Problem, objective and contribution

### Problem

Pricing, inventory, promotions and listing quality affect one another. Tools that show
only one kind of metric can miss conflicts—for example, promoting an item with limited
available stock. Merchants also need to understand why a recommendation was made and
what will happen before an action is executed.

### Objective

Build a working, explainable system that:

1. Reads merchant-scoped product, inventory and sales information.
2. Calculates shared signals such as sales velocity and available stock.
3. Runs small, independently testable specialists.
4. Coordinates their results for a merchant-selected goal.
5. Shows reasons, uncertainty, risk, conflicts, blocked work and dependencies.
6. Validates eligible actions, asks for human approval, then requires a separate
   confirmed execution step.
7. Records guarded outcomes for later review.

### Contribution

The main contribution is the **coordination and safety workflow**: specialist results
are combined into one priority queue while conflicting or unsafe recommendations remain
visible. The project favors understandable, tested business rules over unsupported
claims that an AI model predicts the future.

## 4. Two product areas

### Merchant workspace

Merchants can manage products, inventory controls, store settings, sales imports,
recommendations, approvals, audit history and buyer-commerce policies. The analysis
pages are advisory; analysis by itself does not modify a product.

### Buyer commerce

The buyer experience supports product discovery, conversational cart drafts, edits,
substitutions and upsells. The server calculates prices and checks inventory, merchant
policies and budget. A draft needs review; approval and checkout confirmation are
separate. Optional provider integrations use explicit test-mode workflows.

These are connected capabilities with different users and safety boundaries: merchant
decision support protects store operations; buyer commerce protects cart and payment
workflows.

## 5. Architecture walkthrough

```mermaid
flowchart LR
    Merchant[Merchant] --> UI[React and TypeScript workspace]
    Shopper[Shopper] --> Storefront[Buyer storefront]
    UI --> API[FastAPI typed API]
    Storefront --> API
    API --> Auth[Account identity and merchant scope]
    API --> DB[(PostgreSQL / SQLAlchemy)]
    Shopify[Optional read-only Shopify sync] --> DB
    DB --> Signals[Merchant-scoped sales and inventory signals]
    Signals --> Specialists[Pricing / Restock / Promotion / Listing]
    Specialists --> Orchestrator[Master Orchestrator]
    Orchestrator --> Plan[Explainable advisory plan]
    Plan --> Policy[Application policy checks]
    Policy --> Approval[Merchant approval]
    Approval --> Confirm[Separate confirmation and fresh-state validation]
    Confirm --> Execute[Local update or simulation]
    Execute --> Audit[(Action and audit history)]
    Storefront --> Cart[Server-priced cart draft]
    Cart --> Checkout[Approval + simulation or test payment]
```

### Request path

1. The browser calls the versioned FastAPI API through the frontend API client.
2. The API validates request data with Pydantic and checks the account/store scope.
3. Async SQLAlchemy reads current records from PostgreSQL (SQLite is used for isolated
   tests and prepared demos).
4. Service functions calculate signals and run deterministic specialist rules.
5. Typed results return to React for display.
6. Separate action endpoints manage policy validation, approval, execution and audit.

### Technology and why it is used

| Layer | Technology | Role |
| --- | --- | --- |
| Frontend | React, TypeScript, Vite | Dashboard, storefront and typed UI contracts |
| API | Python 3.12+, FastAPI, Pydantic | Async HTTP endpoints and validated schemas |
| Persistence | SQLAlchemy, PostgreSQL, Alembic | Relational data, transactions and versioned migrations |
| Isolated verification | SQLite, pytest, Vitest | Fast repeatable backend/frontend tests and demo fixture |
| Styling | Tailwind CSS and project CSS | Responsive workspace and storefront UI |
| Optional services | Redis diagnostics, Shopify read sync, AI/payment test providers | Optional integrations; core merchant rules still run without model providers |

## 6. Merchant specialists

All four specialist algorithms are deterministic. “Agent” here means a bounded,
independently testable decision module; it does not mean an autonomous LLM with database
access. Each module returns structured data and does not approve or execute its own
recommendation.

### Shared signals

- **Sales velocity:** eligible units sold divided by the configured observation window
  (default 14 days); cancelled and out-of-window orders are excluded.
- **Available stock:** `max(0, physical − reserved − unavailable)`.
- **Coverage:** `available stock ÷ sales velocity`; zero velocity has no finite estimate.
- Unknown inventory or cost is treated as missing information, not as a safe value.

### Pricing Agent

Looks at price, cost, inventory, sales velocity, order history and price history. It may
recommend holding, increasing or decreasing price. The usual movement is 5%, bounded by
configured caps (default maximum 10%) and a cost-based floor. Incomplete information
causes a hold or safe failure. It proposes a review; the product price changes only
after the separate guarded action workflow.

### Restock Agent

Estimates whether available stock could run out during configured lead time and returns
a bounded suggested quantity:

```text
lead-time demand = velocity × lead-time days
safety stock     = ceil(velocity × safety-stock days)
quantity         = min(cap, max(0, ceil(demand + safety stock + buffer − available)))
```

Lead time and safety days are configured assumptions. This module does not submit a
purchase order or receive stock.

### Promotion Agent

Compares sales in the newer and older halves of the lookback window, then checks excess
coverage, weak/declining demand, stockout risk, discount limits and retained gross
margin. The final rounded promotional price is checked again against the margin floor.
It proposes a promotion candidate; campaign execution remains simulated.

### Listing Agent

Checks title/description quality, duplication, category alignment and whether expected
attributes are mentioned. Its quality score weights title (25%), description (35%),
attributes (25%) and category alignment (15%). It can suggest grounded copy from
provided facts and requests verification where facts are missing. It does not invent
features or predict search ranking/conversion.

## 7. Master Orchestrator

The Master Orchestrator is the coordinator, not a fifth specialist and not a model
network. It:

1. Loads fresh, scoped context for the selected merchant and goal.
2. Selects relevant specialists (Balanced Growth can request all four).
3. Collects typed results and makes partial failures visible.
4. Applies inventory-safety overrides.
5. Identifies conflicts, synergies and dependencies.
6. Scores and sorts a bounded queue; blocked or omitted actions remain visible.

Example conflict: a base-price decrease conflicts with a temporary promotion. Example
safety override: promoting a product with constrained stock is blocked/deferred.
Priority means business urgency; risk means uncertainty/safety exposure. They are not
the same score. The queue is advisory and cannot approve or execute work.

## 8. Guarded actions and data safety

The action workflow has distinct states and deliberate human gates:

```text
proposal → validation → awaiting approval → merchant decision
         → separate execution confirmation → fresh-state check
         → local change or simulation → persistent audit record
```

- A recommendation is not an action.
- Approval is not execution.
- Execution rechecks merchant scope, current source values, policies and action state.
- Duplicate workflow identities, atomic claims, transaction/savepoint handling and
  rollback protect execution.
- Local price/listing actions can change CartPilot's own database after the gates.
- Restock and promotion actions are recorded simulations.
- No action in this project writes back to Shopify.

## 9. Buyer/storefront functions

This area is an extension; keep the live presentation focused on the merchant demo if
time is short.

- **Discovery:** deterministic category/lexical ranking with stock, budget and merchant
  policy gates. Optional structured intent/semantic providers can be configured; local
  fallback works when providers are unavailable.
- **Carts:** server-priced drafts, quantity/line/budget validation and short-lived
  shopper capabilities. Editing/substituting a cart produces a fresh draft and resets
  its approval.
- **Recommendation boost:** featured products have a documented, transparent 1.35×
  ranking boost, after hard inventory/policy gates.
- **Conversation:** bounded saved shopping sessions can add/remove/revise products and
  suggest alternatives/upsells; chat cannot authorize payment.
- **Checkout:** offline simulation or Razorpay test mode only. Test payments stay
  separate from merchant sales. No real charges, fulfillment or stock reservation are
  claimed.
- **Recovery/refunds/returns:** guarded recovery drafts and test/simulated cancellation,
  reconciliation, full/partial refunds and separate return review. These flows require
  explicit confirmation and use idempotency/reconciliation protections.
- **Commerce Studio:** merchant-reviewed compatibility and growth rules, ranking
  comparison, observed co-purchase associations and test activity. Association is not
  causal revenue lift or an A/B test.
- **Optional AI/model features:** structured Gemini/OpenAI failover, explicitly started
  64-dimensional Item2Vec training and optional semantic indexing. These are separate
  from the deterministic merchant specialists; no automatic retraining is claimed.
- **MCP:** a stdio adapter exposes selected discovery/draft tools; financial actions
  hand off to browser confirmation rather than authorizing themselves.

## 10. Other dashboard functions

- **Main Dashboard:** overview and navigation into store work.
- **Products:** view/edit local catalog; archive retains historical order context.
- **Inventory Controls:** review stock, reorder settings and physical/reserved/available
  quantities.
- **Sales & Insights:** bounded CSV import, recorded-sales summaries and rankings. CSV
  import does not decrement physical inventory.
- **Margin Analysis:** inspect current and historical gross-margin information for a
  small selected set; it does not claim measured uplift.
- **AI Manager:** run a merchant-goal analysis and view coordinated results.
- **Recommendations:** review specialist proposals.
- **Approvals:** approve/reject proposals and perform the separate eligible execution.
- **Action History / Agent Activity:** inspect recorded actions and analysis summaries.
- **Growth Console:** manage buyer-commerce publication, policies, ranking and commerce
  controls.
- **Integrations:** inspect configured integration status and, in development/test,
  perform bounded read-only Shopify imports.
- **Account Settings:** sign out elsewhere in the shell; Danger zone can permanently
  delete the authenticated account and associated merchant data after current-password
  verification and typing `DELETE`. Do not demonstrate by actually deleting your demo
  account.

## 11. Recommended seven-minute demo

Use the isolated **Four-product Demo** and follow [DEMO_SCRIPT.md](DEMO_SCRIPT.md). It
has exact startup commands, screenshots, expected results and fallback options.

### Expected fixture outcomes

| Product | Signal | What to explain |
| --- | --- | --- |
| Wireless Mouse | 12 physical − 4 reserved = 8 available; 5 units/day | Critical restock suggestion: 67 units. Low stock blocks demand stimulation. Price review is 999.00 → 1048.95 (+5%), still high risk because stock is constrained. |
| Bluetooth Speaker | 120 available; declining sales | Margin-safe 10% promotion: 1499.00 → 1349.10. Competing base-price decrease is deferred. |
| Headphones | Weak sales and missing description | Factual listing review comes before inappropriate promotion; missing facts require merchant verification. |
| Keyboard | 20 available; about 0.5 units/day | No urgent action in this fixture. |

Expected order: **Mouse restock → Headphones listing → Speaker promotion → Mouse price
review**.

### Click path and narration

1. **Dashboard / Four-product Demo:** introduce the store and say its data is synthetic.
2. **Products / Wireless Mouse:** show physical, reserved and available stock; calculate
   the 8 available units and explain 5/day demand.
3. **Pricing and Restock analysis:** show the 999.00 → 1048.95 recommendation and
   67-unit restock estimate. State that analysis changed nothing.
4. **Speaker Promotion / Headphones Listing:** show margin/stock safeguards and the
   request to verify missing facts.
5. **AI Manager / Balanced Growth:** run the store plan and show priority, conflicts,
   dependencies and blocked work.
6. **Approvals:** create/review a price action, approve, then use the separate execute
   confirmation. Explain that the change is local to the demo database.
7. **Action History:** show before/after and audit events.
8. **Optional safety proof:** use the documented `scripts/demo_policy_block.py` helper
   to demonstrate a 50% proposal blocked by policy. Say clearly that this is a
   reproducible backend test fixture, not a UI-entered price.
9. **Optional Integrations:** Shopify is mocked/offline in this prepared demo. Do not
   describe the screen as a live Shopify connection.

### Simple narration transitions

- “The specialists analyze; they do not execute.”
- “The orchestrator explains why one item is urgent and another is blocked.”
- “Approval and execution are separate. Current data is checked again at execution.”
- “The price example changes only the isolated CartPilot demo database.”
- “Here the safe outcome is to ask for a verified fact or defer an action.”

## 12. Local demo preparation and fallback

`DEMO_SCRIPT.md` contains exact commands. In short:

1. From `backend`, activate the prepared venv and use a **new disposable SQLite file**.
2. Set test-only environment values, migrate it, and run `python -m tests.release_demo`.
3. In another terminal, build/preview the frontend pointing at the demo API.
4. Open the local preview and select **Four-product Demo**.
5. Rehearse once with the same browser size and screen layout you expect to present.
6. Keep labeled screenshots and the expected JSON/report evidence available offline.

Do not use a valuable/production database for the demo, expose `.env` values, or rely
on Vercel/internet/Shopify for the main walkthrough. The public Vercel deployment is a
separate environment; this guide does not certify that its frontend and backend are
currently healthy or synchronized.

## 13. What is implemented—and what is not

### Implemented and verified locally

- Merchant accounts, server-revocable sessions, sign-out, email recovery, account
  deletion with password and typed confirmation.
- Merchant-scoped product operations, CSV sales import, rules-based analysis and
  orchestration.
- Guarded approval/execution and audit workflows.
- Buyer discovery, draft carts, simulation/test checkout and merchant growth controls.
- Deterministic fallback behavior when optional providers are not configured.
- Test suites: **740 backend passed, 5 skipped; 183 frontend passed**; TypeScript/Vite
  production build passed (1 December 2026).

### Do not claim

- Live Shopify write-back, supplier purchase orders, real restocking or automatic
  physical stock arrival.
- Automatic live price changes, launched discounts or unattended financial actions.
- Real payment charges; payments are simulated or test-mode only.
- Trained demand forecasts, reinforcement learning, automatic model retraining,
  calibrated confidence, proven SEO improvement, measured revenue uplift or causal
  recommendation lift.
- Full public-production readiness. Broader security, ingress, backup, load and
  deployment validation remain separate work.

## 14. Common mentor questions and concise answers

**What is the main technical contribution?**
The coordination layer: separate specialist rules produce structured results, and the
orchestrator resolves overlaps and exposes priority, dependencies, conflicts and blocked
work before guarded human execution.

**Why call them agents if they are not LLMs?**
They are bounded specialist decision modules with independent inputs, rules and typed
outputs. The word describes the architecture; these merchant agents are deterministic.

**Why not use an LLM for price and stock decisions?**
The current project prioritizes deterministic, testable rules and application-level
validation. Optional buyer intent providers do not receive mutation authority. Replacing
the merchant rules with an LLM would require a separate validated design and evidence.

**How do you prevent two agents from making conflicting recommendations?**
The orchestrator compares structured actions, identifies price/promotion conflicts and
inventory-driven demand risks, and defers or blocks work with an explanation.

**What does confidence mean?**
It is a bounded heuristic score based on data availability/volume or content completeness
for that agent. It is not a calibrated probability of correctness.

**Is restocking automatic?**
No. The system estimates a quantity; execution is a simulation. It does not create a
purchase order or guarantee incoming stock.

**Does the app change Shopify?**
No. The implemented Shopify path is read-only and gated to development/test. Local
CartPilot changes are not synchronized back.

**What is the buyer AI?**
Optional structured intent/semantic tooling for search. It has local fallbacks and does
not set authoritative prices or authorize a cart/payment. The four merchant specialists
remain deterministic.

**How is a price action protected?**
Typed payload and merchant scope, policy checks, explicit approval, separate execution
confirmation, fresh-state validation, atomic claim/transaction handling, and audit.

**What if data is incomplete?**
The affected analysis holds, blocks, asks for verification, or marks its result
incomplete. Missing data is not treated as safe evidence.

**How do you test it?**
Backend tests cover formulas, validation, merchant scope, lifecycle, failure and
transaction behavior. Frontend tests cover interaction, visible states and API errors.
SQLite supports isolated tests; it does not prove PostgreSQL locking under production
load.

**What is the biggest limitation?**
The platform is a guarded decision-support MVP, not an autonomous store operator.
Supplier fulfillment, Shopify writes, live payment workflows and broad production
operations validation are outside its current verified boundary.

## 15. Presentation checklist

- [ ] Read this guide and the seven-minute click path once aloud.
- [ ] Rehearse using the Four-product Demo and a fresh disposable database.
- [ ] Confirm browser zoom, screen resolution and font sizes are readable to your mentor.
- [ ] Keep the local demo as the primary path; test the hosted link separately.
- [ ] Keep screenshots and a short architecture diagram available offline.
- [ ] Close tabs/terminals that expose secrets, tokens, personal information or `.env`.
- [ ] Do not click **Permanently delete account** during the presentation.
- [ ] State clearly which data is synthetic, which integration is mocked, and which
      actions are simulations.
- [ ] Answer questions about limitations directly; describe future work as future work.
- [ ] Bring the source archive and complete any institution-specific report/PPT/team
      details requested by your mentor.
