# The AI assistants and the automation

WEB INFO-NET has two assistants and a set of workflows. This note explains
how they are put together, and — more importantly — why they cannot say
something that is not true.

## The rule everything else serves

**The assistant never states a price, a location or an availability that is
not on a real record.**

That rule is not a guideline the model is asked to follow. It is a property of
the system, enforced in code, and it holds whether or not a language model is
installed.

## The shape of an answer

Every answer is built in the same order:

1. **Read.** The customer's sentence is parsed into structured filters — a
   place, a budget, a property type, a number of rooms, a set of amenities.
2. **Search.** The published listings are searched with those filters, using
   the same filter function the ordinary listing search uses.
3. **Compose.** An answer is written from the records that matched.
4. **Polish (optional).** If a language model is configured, it is asked to
   write the same answer in better words.
5. **Check.** Whatever the model wrote is checked against the records. If it
   mentions a price, a room count or a place that the records do not support,
   it is thrown away and step 3's answer stands.

Steps 1 to 3 are pure code with no network call. They are the floor, and the
answer exists before any model is involved.

## Why the answers are made of records and not of words

### The parser never invents a place

Districts come from the platform's own list. Neighbourhoods such as Ntinda do
not — they are whatever the agents typed. So the parser is given the areas and
cities that actually appear on published listings, and it can only match
against one of those.

Filtering on an area no listing uses would return nothing, and a customer
reads "nothing found" as "there is nothing here" rather than "I did not
understand you". Matching only against real values means a place the parser
does not recognise becomes a question back to the customer instead.

### The budget carries its period

A budget is not just an amount. "UGX 800,000 a month" and "UGX 9,600,000 a
year" are the same money, and only the period tells you that. A listing is
compared with the customer's budget on a monthly equivalent, so a yearly
listing a customer can plainly afford is not hidden from them.

A budget with no period is read as a monthly figure on the rent side —
rents are quoted monthly in this market — and as the asking price on the
sale side. The assistant says which reading it used, so a customer can
correct it.

### Words it cannot use are reported, not hidden

Once the parser has taken the place, the budget, the property type, the room
counts and the amenities, whatever is left over is free text. The free-text
search is a literal substring test, so two leftover words would demand a
listing that contains both of them side by side — which is almost never what
the customer meant, and would hide real matches behind an impossible phrase.

So only a single leftover word is used as a filter. Several leftover words are
named back to the customer instead — under the interpretation chips, where the
customer can already check the assistant's reading of their own sentence — so a
sentence is never quietly trimmed to the part the machine could read.

### The check is narrow on purpose

The grounding check looks at four things: money, room counts, place names and
availability. A wider net would flag ordinary numbers like "3 matching listings"
and make the guard useless — a guard that cries wolf is a guard nobody reads.

Availability is checked because a place that is let agreed still looks like a
place that is on the market. A generated answer that calls a let-agreed
listing "available now" is thrown away for the same reason one that quotes the
wrong rent would be.

The customer's own figures may be echoed back. Repeating someone's budget to
them is not inventing anything.

## The turn, in three calls

The turn is deliberately split so that a slow provider cannot hold a database
transaction open.

| Step     | Function                                           | Where it runs                     |
| -------- | -------------------------------------------------- | --------------------------------- |
| Prepare  | `ai:prepareCustomerSearch`, `ai:prepareAgencyTask` | The database                      |
| Generate | `ai:completeModel`                                 | The backend, with the credentials |
| Finish   | `ai:finishTurn`                                    | The database                      |

`finishTurn` re-reads the records before checking the generated text, so the
check is against what is on file _now_ rather than what was on file when the
question was asked.

If the provider is slow, misconfigured or down, the failure is caught and the
composed answer is returned. A broken model costs the platform better
wording, never the facts.

## The providers

The platform does not bind itself to one vendor. Every call goes through one
interface, and the deployment decides which provider is live.

| `AI_PROVIDER`       | What it talks to                                                                                                                        |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `openai-compatible` | Anything that speaks the OpenAI chat completions API: OpenAI, OpenRouter, Groq, Together, MiniMax, or a local Ollama / vLLM / LM Studio |
| `anthropic`         | The Anthropic messages API                                                                                                              |
| `local`             | An OpenAI-compatible server on the same machine                                                                                         |
| _(blank)_           | No model. The answers come from the records                                                                                             |

### Where the key lives

`AI_API_KEY` is read inside the backend action that makes the call. It is:

- never written to the database;
- never returned to a client;
- never accepted as a request argument.

A caller can ask for an answer. It cannot ask for a call somewhere else with
someone else's credentials. That is what makes the assistant safe to expose
to the public, where the customer assistant does not require an account.

## The spending limits

The limits live in the database, in `aiCostControls`, so they can be changed
without a redeployment. The deployment's budget applies to everyone; an agency
may set its own, and where it does the **tighter** of the two wins — an agency
cannot raise its own ceiling above the platform's.

| Limit             | What it stops               |
| ----------------- | --------------------------- |
| `dailyLimitUsd`   | A run of calls that adds up |
| `monthlyLimitUsd` | A slow month                |
| `perCallLimitUsd` | One extravagant call        |
| `maxOutputTokens` | One long answer             |
| `isPaused`        | Everything, at once         |

The budget is checked **before** the call, not reconciled afterwards. A call
that would take the spending past a limit is refused, because by the time the
money has been spent there is nothing to refuse.

Every call — successful or not — writes a row to `aiUsage` with its tokens and
its cost. A cost report that can be edited is not a cost report.

## The human approval gate

The assistant may draft anything. It may not commit anything that moves
money, says something binding, or speaks to a customer.

| Kind               | What it covers                           | What happens on approval                                                       |
| ------------------ | ---------------------------------------- | ------------------------------------------------------------------------------ |
| `financial`        | Prices, discounts, commissions, renewals | A price change is applied to the listing; anything else is handed to the owner |
| `legal`            | Lease terms, agreements                  | Recorded and handed over. **The platform does not write into a contract**      |
| `customer-message` | Replies, reminders, drafts               | Cleared for the agent to send. The platform does not send it                   |
| `listing-change`   | A listing's own fields                   | Applied                                                                        |

The difference is deliberate. A price is a field on a record and it can be
changed back. A sent message cannot be unsent, and words put into a contract
bind two parties — so neither happens without a person.

Permissions: `ai:use` to ask, `ai:approve` to decide, `ai:configure` to
change the provider and the limits, `automation:manage` to build workflows.

## The workflows

Seven triggers, each of which reads the agency's own records:

| Trigger                | It fires when                      | It does                                    |
| ---------------------- | ---------------------------------- | ------------------------------------------ |
| `new-enquiry`          | An enquiry arrives                 | Tells the agent, drafts a reply            |
| `viewing-reminder`     | A viewing is coming up             | Reminds the agent                          |
| `payment-confirmation` | A payment is taken but unmatched   | Raises a request to confirm it             |
| `rent-reminder`        | Rent falls due                     | Drafts a reminder                          |
| `lease-expiry`         | A lease runs out                   | Raises a request. The lease is not changed |
| `follow-up`            | A viewing has not been followed up | Tells the agent, drafts a follow-up        |
| `subscription-renewal` | A plan is about to renew           | Reminds the agency                         |

Nothing reaches a customer on its own. Every workflow that would speak to
one drafts the message and puts it in the approval queue. The "wait for a
person" switch can be turned off, but only for the actions the platform can
take back — never for the ones it cannot.

Every run is recorded, including the ones that did nothing. A workflow that
quietly stopped running is the kind of thing nobody notices until a customer
complains.

## Where the code lives

| Piece                            | Path                                                |
| -------------------------------- | --------------------------------------------------- |
| The intent parser                | `packages/business-logic/src/ai/searchIntent.ts`    |
| The grounding check              | `packages/business-logic/src/ai/grounding.ts`       |
| The composed answers             | `packages/business-logic/src/ai/assistant.ts`       |
| The provider interface and costs | `packages/business-logic/src/ai/provider.ts`        |
| The questions about figures      | `packages/business-logic/src/ai/analyticsIntent.ts` |
| The backend turns                | `convex/ai/assistant.ts`                            |
| The providers and the limits     | `convex/ai/provider.ts`                             |
| The approval queue               | `convex/ai/approvals.ts`                            |
| The workflows                    | `convex/automation.ts`                              |
| The customer screen              | `apps/web/src/app/assistant/page.tsx`               |
| The agency console               | `apps/web/src/app/dashboard/ai/page.tsx`            |
| The approval queue screen        | `apps/web/src/app/dashboard/approvals/page.tsx`     |
| The automation screen            | `apps/web/src/app/dashboard/automation/page.tsx`    |

## The tests

`convex/test/aiAssistant.test.ts` runs the rules against records shaped like
the ones the platform holds. `convex/test/aiBackend.test.ts` drives the real
Convex functions against the in-memory database.

The tests worth reading are the ones that check a figure against the record it
came from — that the answer quotes the price the listing asks, that an
invented price is refused and the composed answer stands, that approving a
price change applies it and rejecting it does not, and that a lease which is
running out raises a request rather than changing the lease.
