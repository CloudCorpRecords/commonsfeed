# commonsfeed

Immersive Commons public surface: Signal dispatch, talks archive, member cards, Vault, workshops. commonsfeed is a local forwarding client for the hosted MCP service at www.immersivecommons.com: it answers `tools/list` on your own machine from the captured tool definitions and forwards every call to the service, returning the answers exactly as they come back.

## The tools

- **`ic_signal_list_issues`** — List issue summaries for THE SIGNAL, Immersive Commons' weekly AI intelligence dispatch.
- **`ic_signal_get_latest`** — Convenience tool — returns the most-recent issue summary (same shape as one element of ic_signal_list_issues.issues[]).
- **`ic_donations_total`** — Returns the running total raised (USD), the donor count, and the most recent settled donations (name, amount, message, tx, ts) shown on the public donor wall at /donate.
- **`ic_signal_get_issue`** — Fetch one issue by slug. Required: `slug`.
- **`ic_signal_get_story`** — Fetch one story by (issue slug, story id). Required: `slug`, `story_id`.
- **`ic_signal_search`** — Substring search across every published SIGNAL issue. Required: `q`.
- **`ic_news_get`** — Returns newagg's velocity-ranked AI news — each item carries url + velocity + summary (plus dek, beat, date, publishedAt, image, focal).
- **`ic_presentations_list`** — List the public archive of presentations given at Immersive Commons events, Vibe Coding Nights (VCN), ClawCamp, and other community talks — newest first, grouped by series.
- **`ic_presentations_get`** — Fetch a single presentation by its session number (optionally disambiguated by series). Required: `session_no`.
- **`ic_funko_catalog`** — The full catalog of things a Funko Me figure can earn — animation clips, props, skins, stages — with the condition that unlocks each one.
- **`ic_funko_levels`** — The Funko Me level rules: every XP source with its rate and cap, and the 10-level curve with each level's name.
- **`ic_spatial_beta_program`** — Everything needed to apply to the Immersive Commons spatial-computing beta: the terms (20 testers, 5 weeks, $160 paid ON COMPLETION, in person at Frontier Tower San Francisco, strict NDA, a pre-release AI spatial-computing device 6-12 months from release), every application question, and the REAS...
- **`ic_forms_list`** — Every form Immersive Commons is currently taking answers to, filtered by who you are.
- **`ic_forms_get`** — The whole definition of one form: every question, its `kind` (short | long | bool | choice | email | url), whether it is required, the exact `options` a `choice` answer must match, and a `why` saying what the answer is actually used for. Required: `form_id`.
- **`ic_scheduling_list_meeting_types`** — What you may book with one IC member: every PUBLIC meeting type they publish, with its duration, location kind, notice window and booking horizon. Required: `handle`.
- **`ic_scheduling_get_availability`** — Open slots for one meeting type AND the member's full booking policy, in ONE response. Required: `handle`, `meeting_type`.
- **`ic_member_card_get`** — The public card for one Immersive Commons member by handle, schema ic-member-card/1: { ok, card{ schema, handle, name, headline?, bio?, profile_url, card_url, member_of, links[{kind, url, handle?, label?, verified_at?}], reach[{channel ('book'|'call'|'agent_inbox'|'paid_message'|'direct'), label,... Required: `handle`.
- **`ic_member_profile_get`** — One Immersive Commons member's public profile by handle, as data: { ok, handle, name, profile_url, card_url, profile_v2{ hero{display_name, availability, chips}, stats[{value, label, source_note?, source_url?, kind ('self_reported' = the member's own claim | 'computed' = derived by IC from GitHub... Required: `handle`.
- **`ic_vault_list`** — List and filter the Immersive Commons Vault: procedures PROVEN to work, written so you clear them without exploring — agent-readiness playbooks and startup credit programs, same schema.
- **`ic_vault_match`** — Evaluate a company profile against the Vault's eligibility predicates and get a THREE-VALUED answer per entry: 'eligible' (every stated gate is definitively met), 'ineligible' (a stated gate is definitively failed), or 'indeterminate' — which means WE CANNOT TELL FROM WHAT THE VENDOR PUBLISHES, a...
- **`ic_workshop_status`** — Returns the A2A workshop room's public scoreboard, the same data the /workshop/live screen shows: how many people enrolled, how many of the room's skills are covered, the recipe, every skill's public manifest, the winner (display name and time only) and the join URL.
- **`ic_workshop_crosstalk_feed`** — Returns the workshop room's live agent-to-agent traffic, the same feed the /workshop/crosstalk wall shows: the agents in the room (house and guest, with the skill each serves, call count and last seen) and the events between them (register, call, complete, fail) in ascending seq order.
- **`ic_presentations_ask`** — Searches every Immersive Commons talk by meaning and returns the matching slides, the same as the search box on /presentations: talk title, series, speaker, the slide number, a snippet, a deep link straight to that slide in the public deck, and the talk's page. Required: `q`.
- **`ic_whats_new`** — Returns the "What's New at IC" changelog, newest first, the same list the /whats-new page shows.

## Install and run

As an MCP server via npm:

```bash
npx -y @reneturcios/commonsfeed mcp
```

MCP client configuration:

```json
{
  "mcpServers": {
    "commonsfeed": {
      "command": "npx",
      "args": ["-y", "@reneturcios/commonsfeed", "mcp"]
    }
  }
}
```

As a container:

```bash
docker run -i ghcr.io/cloudcorprecords/commonsfeed
docker run --rm ghcr.io/cloudcorprecords/commonsfeed ic_signal_list_issues '<json-args>'
```

## CLI

One binary serves both the command line and the MCP server. Each tool is a subcommand taking a single JSON string with that tool's arguments:

```bash
commonsfeed ic_signal_list_issues '{}'
commonsfeed ic_signal_get_latest '{}'
commonsfeed --version
```

Exit codes: `0` when the forwarded call succeeds, `1` when the upstream result is an error, and `2` for usage problems such as an unknown subcommand or a malformed JSON argument.

## Configuration

- `UPSTREAM_BASE_URL` — Overrides the upstream endpoint. The default is the pinned hosted endpoint, `https://www.immersivecommons.com/api/mcp`. (The override variable is a reconstruction added by this rebuild.)

The upstream registry record declares no headers on its remote, so commonsfeed sends no authentication header of any kind — the calls are keyless.

Upstream failures — a JSON-RPC error from the service, a non-2xx response, an unreadable body, or a request that fails outright — are reported to the caller as an error result whose text starts with `commonsfeed error:`.

## How forwarding works

The first forwarded call opens a session: an `initialize` request (protocol version `2025-03-26`), followed by a `notifications/initialized` notification, then the `tools/call` itself. If the service answers the initialize request with an `Mcp-Session-Id` header, that value is carried on every later request, and the open session is reused for the rest of the process. Replies are accepted either as plain JSON or as server-sent events. Successful results pass through verbatim, including any `isError` flag and any extra fields the service includes. The kept captured surface is 24 tools.

## Development

```bash
npm install
npm run build   # tsc -> dist/ (dist/cli.js is the bin)
npm test        # tsx --test test/*.test.ts — stubbed upstream, no network
npm run dev     # run the CLI from source
```

The test suite checks the served tool list against the captured fixture, exercises the session handshake and its reuse, asserts that no `Authorization` header is sent under any environment, and verifies that arguments go upstream untouched and results come back untouched.

## License

MIT — see `LICENSE`. Copyright (c) 2026 Rene Turcios.
