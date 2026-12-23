# Same Building — product spec (v0.1, 2026-12-12)

> **Changed 2026-12-23:** the guideline is now Ontario's 2027 figure, 1.9%, because today's notices are for increases that take effect in 2027. The first version used the 2026 figure (2.1%). Source: https://www.ontario.ca/page/residential-rent-increases

> Compare your rent increase with your building — without anyone seeing yours.

## The user and the problem
**Primary user:** a tenant in a Toronto apartment building who just received a rent increase notice (Ontario form N1) and wonders: *"Is everyone here getting this, or just me?"*

Why they can't answer it today:
- Neighbours won't post their rent in a building group chat. Rent is private, and nobody wants to be the one paying more (or less).
- Public rent sites show city-wide **asking** rents for new listings, not what sitting tenants in *this* building are being charged.
- Public address-level registries (e.g. Quebec's Registre des loyers) publish individual rents on a map, which many tenants will not accept.
- A chatbot can't help: the answer exists only as private numbers spread across neighbours.

**Why the answer matters in Ontario (public rules, cite in README):**
- 2027 rent increase guideline: 1.9%, for increases that take effect in 2027 (Ontario government). Units first occupied after Nov 15, 2018 are exempt from the guideline.
- Landlords can apply for an above-guideline increase (AGI) at the Landlord and Tenant Board; tenants in the same building are affected together.
- Knowing "5 of 8 units here got more than 1.9%" is the trigger to check exemptions, compare notices, or talk to a tenant clinic.

## The one magical moment
You enter your rent and increase. It is locked away. Nobody — not your neighbours, not other users — can see it. When the 5th neighbour joins, the building's picture unlocks: median increase band, quartile bands, and how many units are above the guideline.

## Scope (MVP)
1. **Demo building (no sign-in).** Landing page → "Try the demo building" (sample data, clearly labelled). Four simulated neighbours already submitted; the visitor types a rent and increase (or uploads a sample notice) and watches the lock open as the 5th. Uses a read-only backend function; nothing the visitor types is stored.
2. **Real buildings (sign-in).** Create a building → get an invite link → neighbours sign in (email) and submit once. Summary locked until k = 5 submissions.
3. **Notice reader (optional input).** Upload a photo of the N1 notice → Amazon Bedrock (Nova Lite, multimodal) extracts current rent, new rent, effective date → user confirms the numbers → only the confirmed bands are saved. The image is processed in memory in a server route and never stored.
4. **Context line.** Building median vs. Ontario guideline (1.9% for 2027) and a public city-level reference (CMHC Rental Market Report, cited with year).
5. **Withdraw.** A one-time withdrawal code shown once after submitting (stored only as a hash, not linked to the account).

Out of scope: legal advice, landlord accounts, maps of addresses, exact values anywhere.

## Privacy design
Built on new AWS Amplify (Gen 3) backend: managed Postgres + Better Auth + Data API with row-level security.

| Table | Contents | Who can read |
|---|---|---|
| `buildings` | name, city, invite code hash, k (default 5) | members of that building |
| `memberships` | building, user, `has_submitted` (boolean only) | the user's own row |
| `submissions` | building, rent band, increase band, bedrooms, **no user id, no timestamp column** | nobody via the Data API (no select policy) |
| `summaries` | published snapshot per building | members of that building |

- Writes go through one function (`submit_rent`) that checks membership and "not yet submitted", stores **banded** values ($100 rent bands, 1-point increase bands), and flips `has_submitted`. The function lives in a private schema, per the Amplify skill's pattern for "public counts over private rows".
- Summaries are **recomputed only at batch thresholds** (5, 8, 12, 16, …), so a newcomer's value can't be inferred from the change. No minimum or maximum is ever shown; only median band, quartile bands, and the count above the guideline.
- No exact values are stored. The notice photo is never stored.

### Threat model (honest version — goes in README and the article)
| Who | Protected against | Not protected against |
|---|---|---|
| Another tenant | Seeing anyone's rent or increase; inferring a single newcomer (batching, bands, no min/max) | Inference when everyone in a band is known by other means |
| Landlord posing as a tenant | Seeing individual values | Joining via a leaked invite link and seeing the same summary tenants see; submitting fake rows (mitigation: one submission per verified email; flag if submissions exceed declared unit count) |
| App operator (DB admin) | Linking a value to a person through the schema (no user id on submissions) | Correlating by insert order with database logs; reading banded values in bulk. Stated plainly — this is not end-to-end encryption |
| Database leak | Exact rents (only bands stored) | Banded values per building |

## Demo data
Fictional building "88 Cedar Row, Toronto" (fictional address), 4 simulated neighbours. All sample data labelled on screen.

## Success measures shown in the video/article
- Time from opening the link to seeing the unlocked summary in the demo (< 30 s).
- "Before / after": without the app the tenant knows 1 number (their own); with it, the building's median band and how many are above 1.9%.
- Monthly running cost (measured): Amplify Basic plan $0 + Bedrock calls (cents).
