/**
 * commonsfeed core: a forwarding client for the hosted
 * MCP server at https://www.immersivecommons.com/api/mcp.
 *
 * No data of the upstream service lives on this machine.
 * tools/list is answered from the literal definitions
 * below, which reproduce a live capture of the upstream
 * server word for word (name, title where captured,
 * description and inputSchema exactly as captured). A
 * tools/call travels upstream over a streamable-HTTP
 * JSON-RPC session: an initialize POST, a
 * notifications/initialized POST, then the tools/call
 * POST, carrying the Mcp-Session-Id response header on
 * later requests when the upstream issues one. The
 * session opens lazily on the first forwarded call and
 * is reused for the client's lifetime.
 *
 * The endpoint is pinned to https://www.immersivecommons.com/api/mcp
 * and may be replaced with the UPSTREAM_BASE_URL
 * environment variable (that override is a labelled
 * reconstruction). The registry record declares NO
 * headers on the remote: no auth header is ever sent,
 * under any environment.
 *
 * A successful upstream result is returned exactly as
 * received, isError flag and extra fields included.
 * Failures — an upstream JSON-RPC error, a non-2xx
 * status, a body that cannot be parsed, or a fetch
 * that throws or times out — become an isError result
 * whose text begins with `commonsfeed error:` (that
 * rendering is a labelled reconstruction). Replies may
 * be plain JSON or SSE (`data:` lines); the JSON-RPC
 * message whose id matches the request wins.
 */
import type {
  FetchFn,
  FetchResponseLike,
  ForwardDeps,
  ToolArgs,
  ToolDef,
  ToolResult,
} from "./types.js";

export const VERSION = "0.1.0";

export const DEFAULT_ENDPOINT_URL = "https://www.immersivecommons.com/api/mcp";

export const DEFAULT_TIMEOUT_MS = 30000;

export const PROTOCOL_VERSION = "2025-03-26";

/* ------------------------------------------------------------------ */
/* Tool definitions (tools/list literals, verbatim from the live       */
/* capture in harness/fixtures/commonsfeed.json;        */
/* generated programmatically by parsing and re-serialising the        */
/* fixture JSON, never retyped)                                        */
/* ------------------------------------------------------------------ */

export const TOOL_DEFS: ToolDef[] = [
  {
    "name": "ic_signal_list_issues",
    "title": "List THE SIGNAL issues (public)",
    "description": "List issue summaries for THE SIGNAL, Immersive Commons' weekly AI intelligence dispatch. Newest first. No auth required. Args: { limit?: number (max 50, default 10) }. Returns: { issues: Array<{ slug, number, label, classification, title, dek, datespan, published, story_count, beat_count, html_url, markdown_url }> }.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "limit": {
          "description": "How many issues to return, newest first (1-50).",
          "type": "integer",
          "minimum": 1,
          "maximum": 50
        }
      }
    }
  },
  {
    "name": "ic_signal_get_latest",
    "title": "Get the latest SIGNAL issue summary (public)",
    "description": "Convenience tool — returns the most-recent issue summary (same shape as one element of ic_signal_list_issues.issues[]). No auth required. Args: { include_stories?: boolean (default false — when true the issue's story list is inlined as stories[] with id/title/dek, saving a follow-up ic_signal_get_issue round trip) }.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "include_stories": {
          "description": "true inlines the issue's stories (id, title, dek). Default false.",
          "type": "boolean"
        }
      }
    }
  },
  {
    "name": "ic_donations_total",
    "title": "Get the IC donation total + donor wall (public)",
    "description": "Returns the running total raised (USD), the donor count, and the most recent settled donations (name, amount, message, tx, ts) shown on the public donor wall at /donate. No auth required. Args: { limit?: number (1-50, default 10) }.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "limit": {
          "description": "How many recent donations to return (1-50, default 10).",
          "type": "integer",
          "minimum": 1,
          "maximum": 50
        }
      }
    }
  },
  {
    "name": "ic_signal_get_issue",
    "title": "Get a full SIGNAL issue (public)",
    "description": "Fetch one issue by slug. Returns the full tree: beats[] (code/label/kicker/storyIds), stories[] (headline/dek/body/image/feature/meta), datespan, classification, published. No auth required. Args: { slug: string (e.g. \"issue-05\") }.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "slug": {
          "type": "string",
          "minLength": 1,
          "maxLength": 40,
          "description": "Issue slug, from ic_signal_list_issues."
        }
      },
      "required": [
        "slug"
      ]
    }
  },
  {
    "name": "ic_signal_get_story",
    "title": "Get a single SIGNAL story (public)",
    "description": "Fetch one story by (issue slug, story id). The story id is the kebab-case slug stored on each story (e.g. \"grok-build\", \"shai-hulud-2\"). Returns the story tree including body paragraphs, feature card, image, and source citations. No auth required. Args: { slug: string, story_id: string }.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "slug": {
          "type": "string",
          "minLength": 1,
          "maxLength": 40,
          "description": "Issue slug, from ic_signal_list_issues."
        },
        "story_id": {
          "type": "string",
          "minLength": 1,
          "maxLength": 80,
          "description": "Story id within that issue, from ic_signal_get_issue."
        }
      },
      "required": [
        "slug",
        "story_id"
      ]
    }
  },
  {
    "name": "ic_signal_search",
    "title": "Search SIGNAL issues (public)",
    "description": "Substring search across every published SIGNAL issue. Matches on issue title + dek, beat label + kicker, story headline + dek + body. Case-insensitive. Returns ranked hits with a snippet + the slug + (when matched in a story) story_id. No auth required. Args: { q: string (2-120 chars), limit?: number (max 50, default 10) }.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "q": {
          "type": "string",
          "minLength": 2,
          "maxLength": 120,
          "description": "Text to search issues and stories for (2-120 chars)."
        },
        "limit": {
          "description": "Most results to return (1-50).",
          "type": "integer",
          "minimum": 1,
          "maximum": 50
        }
      },
      "required": [
        "q"
      ]
    }
  },
  {
    "name": "ic_news_get",
    "title": "Get high-velocity AI news (public)",
    "description": "Returns newagg's velocity-ranked AI news — each item carries url + velocity + summary (plus dek, beat, date, publishedAt, image, focal). This is the RAW aggregator feed (the same firehose that drives the floor10 news kiosk), a DIFFERENT surface from ic_signal_* (which serves THE SIGNAL, the weekly editorial dispatch). Items come back ranked highest-velocity-first (ties keep the feed's own order). No auth required. Args: { limit?: number (1-25, default 20), min_velocity?: number (>=1, default 1 — keep only items corroborated by >= this many sources), q?: string (2-80 chars, case-insensitive substring over title + summary) }.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "limit": {
          "description": "How many items to return (1-25, default 20).",
          "type": "integer",
          "minimum": 1,
          "maximum": 25
        },
        "min_velocity": {
          "description": "Keep only items corroborated by at least this many sources (default 1).",
          "type": "integer",
          "minimum": 1,
          "maximum": 9007199254740991
        },
        "q": {
          "description": "Case-insensitive text to find in title and summary (2-80 chars).",
          "type": "string",
          "minLength": 2,
          "maxLength": 80
        }
      }
    }
  },
  {
    "name": "ic_presentations_list",
    "title": "List Immersive Commons community presentations (public)",
    "description": "List the public archive of presentations given at Immersive Commons events, Vibe Coding Nights (VCN), ClawCamp, and other community talks — newest first, grouped by series. No auth required. NOT to be confused with ic_resources_list (that lists bookable rooms). Use ic_presentations_get for one VCN session's detail. Args: { series?: string (e.g. 'VCN'|'ClawCamp'|'Talk'), format?: 'deck'|'slides'|'video'|'doc'|'link', limit?: number (max 200, default 100) }. Returns: { count, total, series: string[], scaffold, by_series: Array<{ series, presentations: P[] }>, presentations: P[] (flat) } where P = { session_no (number, VCN-only; null for non-VCN talks), series, title, date, format, public_url, deployed, speaker?, event?, summary? }. `scaffold:true` means placeholder data (real manifest not yet synced). `public_url` is a direct view/download link, null if unpublished (local-only).",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "series": {
          "description": "Optional filter to one series/program (case-insensitive), e.g. 'VCN', 'ClawCamp', 'Talk'. See the `series` array in a prior response for the live set.",
          "type": "string",
          "maxLength": 60
        },
        "format": {
          "description": "Optional filter to one artifact kind.",
          "type": "string",
          "enum": [
            "deck",
            "slides",
            "video",
            "doc",
            "link"
          ]
        },
        "limit": {
          "description": "Default 100; max 200. Applied to the flat newest-first list before grouping.",
          "type": "integer",
          "minimum": 1,
          "maximum": 200
        }
      }
    }
  },
  {
    "name": "ic_presentations_get",
    "title": "Get one Immersive Commons presentation by session (public)",
    "description": "Fetch a single presentation by its session number (optionally disambiguated by series). Session numbers are VCN-only; non-VCN talks (ClawCamp, standalone Talks) have no session_no — discover those via ic_presentations_list (filter series='ClawCamp'). No auth required. Returns the full ingest-friendly record. Args: { session_no: number, series?: string }. Returns: { scaffold, presentation: { session_no, series, title, date, format, public_url, deployed, speaker?, event?, summary?, content? } } where `content` is the talk's full curated llms.txt distillation (present for decks that ship one — read it instead of fetching the deck). On a miss, an error listing the available { series #session_no } entries. If session_no alone is ambiguous across series, the newest match wins — pass `series` to target one exactly.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "session_no": {
          "type": "integer",
          "minimum": -9007199254740991,
          "maximum": 9007199254740991,
          "description": "The session number within its series (from ic_presentations_list)."
        },
        "series": {
          "description": "Optional series to disambiguate when the same session_no exists in multiple programs (e.g. a VCN #1 and a ClawCamp #1).",
          "type": "string",
          "maxLength": 60
        }
      },
      "required": [
        "session_no"
      ]
    }
  },
  {
    "name": "ic_funko_catalog",
    "title": "List every Funko Me unlock and what earns it (public)",
    "description": "The full catalog of things a Funko Me figure can earn — animation clips, props, skins, stages — with the condition that unlocks each one. No auth required; this is the rules table, not anybody's progress. Use it to explain to a human WHY something is locked, or to show what is worth doing on the floor. An item with no `requires` is granted to every signed-in member. Conditions read as { signal, gte } (a measurable: commits this week, events checked in, days of tenure), { minTier } (a membership ring) or { minLevel } (a Funko Me level; ic_funko_levels has the rules). Every `any` lists alternatives: the first one met grants it. For one member's actual progress against these, call ic_funko_progress. Args: { kind?: 'clip'|'prop'|'skin'|'stage'|'capability' }. Returns: { ok, count, items[{ id, kind, label, blurb?, rarity, requires?, asset? }] }. No auth required.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "kind": {
          "description": "Optional filter — return only unlocks of this kind.",
          "type": "string",
          "enum": [
            "clip",
            "prop",
            "skin",
            "stage",
            "capability"
          ]
        }
      }
    }
  },
  {
    "name": "ic_funko_levels",
    "title": "Funko Me level rules: XP sources and the level curve (public)",
    "description": "The Funko Me level rules: every XP source with its rate and cap, and the 10-level curve with each level's name. No auth required; this is the rules table, nobody's progress (for one member's level call ic_funko_progress). Levels never go down. Only records the site reads itself earn XP: a Luma check-in (not an RSVP), a verified welcome quest (not a claimed one), a published log entry with a link (not a draft), commits from a linked GitHub (up to 50 a week), hosting a Luma event, using a floor resource (headset, print, transcription), making the figure, and weeks of membership. The membership ring earns no XP. Each source carries `how`, the action that earns it, so you can tell your human what to do next. Args: {}. Returns: { ok, version, xp_sources[{ signal, xp, per, how }], levels[{ level, at_xp, name }], rules[] }. No auth required.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {}
    }
  },
  {
    "name": "ic_spatial_beta_program",
    "title": "What the spatial-computing beta is + the full question catalog (public)",
    "description": "Everything needed to apply to the Immersive Commons spatial-computing beta: the terms (20 testers, 5 weeks, $160 paid ON COMPLETION, in person at Frontier Tower San Francisco, strict NDA, a pre-release AI spatial-computing device 6-12 months from release), every application question, and the REASON each is asked. Call this BEFORE ic_spatial_beta_apply so you answer well instead of guessing. `gates` names the three booleans that decide most applications - the NDA, the 5-week commitment, and being able to attend in person; a no to any of them is very likely a rejection, and saying so honestly beats applying anyway. Args: none. Returns: { ok, form, cohort: { size, approved, remaining } }. No auth required.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {}
    }
  },
  {
    "name": "ic_forms_list",
    "title": "List the forms you can see, and what the rest would need (public)",
    "description": "Every form Immersive Commons is currently taking answers to, filtered by who you are. START HERE — do not guess a form id. Each entry carries its `form_id`, title, summary, the membership ring it is open to, whether YOU can answer it right now, and if you cannot, the reason and the ring you would need. A form you can SEE but not answer is LISTED rather than hidden, because a program nobody outside can discover is a program nobody outside ever joins; a form you may not see at all is omitted, because a list of titles you cannot open is a disclosure with no upside. What a listing never contains is anyone's answers. Args: none. Returns: { ok, count, forms[{ form_id, title, summary, audience, can_submit, cannot_submit_reason?, required_tier?, question_count }] }. No auth required; sending a token narrows nothing and only lets `can_submit` be truthful about your human's actual ring.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {}
    }
  },
  {
    "name": "ic_forms_get",
    "title": "Read one form's full question catalog, with the reason for each (public)",
    "description": "The whole definition of one form: every question, its `kind` (short | long | bool | choice | email | url), whether it is required, the exact `options` a `choice` answer must match, and a `why` saying what the answer is actually used for. THIS IS THE READ-BEFORE-YOU-WRITE TOOL — call it before ic_forms_submit so you answer well instead of guessing, and relay each `why` to your human rather than deciding for them what a question is really asking. `facts` carries the program's own terms (things like how long it runs and what it pays) as ordered label/value pairs — read them to your human BEFORE they commit to anything. `gates` names the questions whose 'no' decides most submissions on its own; a truthful no there is recorded rather than blocking, and beats a flattering yes. TWO DIFFERENT RINGS, and confusing them is the main way an agent misleads its human here: `audience` is the minimum ring to SUBMIT (often `public`, meaning anyone at all), while `approval_requires_tier` is the minimum ring to be APPROVED. Anyone may raise a hand on an open call; being taken can still require membership. Report both, and never tell your human they qualify on the strength of `can_submit` alone. `accepting_submissions` is live runtime state, not a property of the definition — a form can be closed between your read and your submit. Args: { form_id }. Returns: { ok, form, can_submit, accepting_submissions, cannot_submit_reason?, required_tier? }. No auth required. An unknown form and a form you may not see return the SAME not_found, on purpose — telling a stranger 'that exists but is not for you' is itself the disclosure.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "form_id": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128,
          "description": "From ic_forms_list. Do not invent one."
        }
      },
      "required": [
        "form_id"
      ]
    }
  },
  {
    "name": "ic_scheduling_list_meeting_types",
    "title": "List a member's public meeting types (public booking link)",
    "description": "What you may book with one IC member: every PUBLIC meeting type they publish, with its duration, location kind, notice window and booking horizon. START HERE — a slug guessed rather than read is the commonest way an availability call returns not_found. NO TOKEN REQUIRED, and that is the point: a visitor's agent must be able to discover a member's booking link without an IC account, exactly as a human opening the link can. Visibility is filtered in the scheduling service's own SQL — members_only, unlisted and deactivated types never reach this response and are not filtered here, so an empty meeting_types means this member publishes nothing public, NOT that a filter hid something. min_notice_minutes and horizon_days are the two policy fields that decide whether a slot you want can exist at all; read them before proposing times to your human. The same reads are served by the scheduling service itself at https://sched.skew.site; its protocol document is https://sched.skew.site/v1/.well-known/scheduling. Args: { handle }. Returns: { ok, member:{handle,display_name,tz}, meeting_types[{slug,title,description,duration_minutes,location_kind,min_notice_minutes,horizon_days,requires_approval}] }. No auth required.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "handle": {
          "type": "string",
          "minLength": 1,
          "maxLength": 64,
          "description": "The member's booking handle, lowercase — the segment in their booking link. Matches ^[a-z0-9][a-z0-9._-]{0,63}$."
        }
      },
      "required": [
        "handle"
      ]
    }
  },
  {
    "name": "ic_scheduling_get_availability",
    "title": "Bookable slots for one meeting type, WITH the member's policy",
    "description": "Open slots for one meeting type AND the member's full booking policy, in ONE response. The policy is included deliberately so you can solve locally instead of probing: repeated narrowing calls are what turn a lookup into a negotiation, and this surface refuses to be negotiated with. Every start/end is UTC ISO-8601 with a trailing Z; member.tz and the echoed viewer_tz are IANA zone names — never do wall-clock arithmetic without one. READ complete BEFORE YOU READ slots. ok:true with complete:false is an INCOMPLETE SUCCESS, not a failure: part of the member's calendar could not be read, coverage.unknown_minutes says how much and unknown_windows[] says which windows and why. Those windows are OMITTED from slots, never guessed free — so do not tell your human the member is free then, and do not tell them the member is busy then either. The honest sentence is that we could not see part of their calendar. horizon.effective_to may be earlier than what you asked for when a member's constraint data runs out; that is 'not offered', which is a definite statement and is NOT the same fact as unknown. An empty slots with complete:true genuinely means booked solid or outside the window. NO TOKEN REQUIRED. The same reads are served by the scheduling service itself at https://sched.skew.site; its protocol document is https://sched.skew.site/v1/.well-known/scheduling. Args: { handle, meeting_type, from?, to?, tz? }. Returns: { ok, complete, member, meeting_type{duration_minutes,slot_granularity_minutes,min_notice_minutes,max_per_day,buffer_before_minutes,buffer_after_minutes,location_kind,requires_approval}, slots[], coverage, unknown_windows[], horizon?, generated_at }. No auth required.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "handle": {
          "type": "string",
          "minLength": 1,
          "maxLength": 64,
          "description": "The member's booking handle."
        },
        "meeting_type": {
          "type": "string",
          "minLength": 1,
          "maxLength": 64,
          "description": "The meeting-type slug from ic_scheduling_list_meeting_types. Do not guess it."
        },
        "from": {
          "description": "ISO-8601 start of the window to search, e.g. 2026-09-12T00:00:00Z. Defaults to now.",
          "type": "string",
          "maxLength": 40
        },
        "to": {
          "description": "ISO-8601 end of the window. Defaults to the member's horizon; a longer request is clamped and the horizon block says so.",
          "type": "string",
          "maxLength": 40
        },
        "tz": {
          "description": "IANA zone the BOOKER is in, e.g. Europe/Berlin. Echoed as viewer_tz. An unknown zone is rejected, never silently accepted. A raw UTC offset is NOT a zone and cannot survive a DST boundary.",
          "type": "string",
          "maxLength": 64
        }
      },
      "required": [
        "handle",
        "meeting_type"
      ]
    }
  },
  {
    "name": "ic_member_card_get",
    "title": "A member's public card: how to book or pay them (public)",
    "description": "The public card for one Immersive Commons member by handle, schema ic-member-card/1: { ok, card{ schema, handle, name, headline?, bio?, profile_url, card_url, member_of, links[{kind, url, handle?, label?, verified_at?}], reach[{channel ('book'|'call'|'agent_inbox'|'paid_message'|'direct'), label, how, auth ('none'|'ic-member'|'agent-token'|'x402'), page?, endpoint?, tool?, url?, kind?, member_id?, intents?}], capabilities{ book{available, endpoint, page, auth}, message, call, files, pay }, signature } }. links are the member's PUBLIC links in their order (verified_at = the last time IC's server got a 2xx/3xx from it). reach lists only the ways to reach them that work right now, best first; follow `how`. Each capability says available true/false and, when false, `why` and an `alternative` to use instead. `pay` lists CAIP-10 accounts (Base and Solana) and assets ONLY when the member chose to make their pay address public; otherwise available:false. When offerings are on, `pay.offerings[]` lists what the member sells, each with an x402_url that pays them directly, and `message` points at their pay-to-reach offering if they listed one. Before paying anyone, show your human the handle, name and address and get their explicit go: this card is authenticated only by being served from immersivecommons.com (signature is null until signed cards ship). Members are private by default, and an unknown, retired or private handle returns the SAME not_found, so this is not a membership oracle. The same JSON is served at https://www.immersivecommons.com/m/<handle>/agent.json. No auth required. Args: { handle }.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "handle": {
          "type": "string",
          "minLength": 1,
          "maxLength": 64,
          "description": "The member's IC handle, as in https://www.immersivecommons.com/m/<handle>."
        }
      },
      "required": [
        "handle"
      ]
    }
  },
  {
    "name": "ic_member_profile_get",
    "title": "A member's public profile as data (public)",
    "description": "One Immersive Commons member's public profile by handle, as data: { ok, handle, name, profile_url, card_url, profile_v2{ hero{display_name, availability, chips}, stats[{value, label, source_note?, source_url?, kind ('self_reported' = the member's own claim | 'computed' = derived by IC from GitHub)}], now[{label, text}], offers[{title, body?, cta, meeting_type, booking_page}], log[{id, lane, kind, date, title, body?, url?, url_label?, pinned, updated}] (newest first, <= 50), log_total, log_url, activity (the 12-month chart: weeks, lanes{building, events, writing}, milestones) | null, follow{feed, feed_by_lane, agent} } }. The same profile_v2 block as https://www.immersivecommons.com/m/<handle>/agent.json. Drafts never appear. Members are private by default, and an unknown, private, operator-hidden or retired handle all return the SAME { ok:false, error, error_kind:'not_found' }, so this is not a membership oracle; a retired handle of a public member is followed to the current one. Read-only. No auth required. Args: { handle }.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "handle": {
          "type": "string",
          "minLength": 1,
          "maxLength": 64,
          "description": "The member's IC handle, as in https://www.immersivecommons.com/m/<handle>."
        }
      },
      "required": [
        "handle"
      ]
    }
  },
  {
    "name": "ic_vault_list",
    "title": "Browse the IC Vault of first-try recipes (public)",
    "description": "List and filter the Immersive Commons Vault: procedures PROVEN to work, written so you clear them without exploring — agent-readiness playbooks and startup credit programs, same schema. No auth required. Filters: kind ('playbook'|'credit'), category, status ('proven'|'unproven'|'dead' — does the thing actually exist), evidence ('official'|'mixed'|'approx' — how well-sourced the facts are), verified_within_days (freshness), q (substring over title/summary/eligibility), sort, limit, offset. Returns: { ok, total, returned, offset, entries[], facets, notes }. Each entry carries `first_try_success_label`, which reads \"not yet measured\" — NOT \"0%\" — until an entry has enough real reports; `first_try_success` is null in that state and a client must not render it as a number. `facets` gives the live value counts per filter so you can narrow without guessing at the vocabulary. An unknown filter value is IGNORED and explained in `notes` rather than erroring. Use ic_vault_match to ask whether a specific company qualifies; use ic_vault_feedback_submit to report whether a recipe worked.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "kind": {
          "description": "'playbook' = a multi-step procedure with per-step verification and traps. 'credit' = a credit / discount / perk program with one or more offer tiers.",
          "type": "string",
          "enum": [
            "playbook",
            "credit"
          ]
        },
        "category": {
          "description": "Exact category string, case-insensitive. Read the live set from `facets.category` in any response rather than guessing — a miss returns an empty list plus the real values in `notes`.",
          "type": "string",
          "maxLength": 80
        },
        "status": {
          "description": "Does the thing WORK / EXIST. 'proven' = someone ran it end to end. 'dead' = the named program does not exist and the entry is kept only so nobody chases it. This is a DIFFERENT axis from `evidence`.",
          "type": "string",
          "enum": [
            "proven",
            "unproven",
            "dead"
          ]
        },
        "evidence": {
          "description": "How well-sourced the FACTS are. 'official' = from the vendor's own page; 'approx' = aggregator/blog-sourced, verify before quoting. Orthogonal to `status`: a well-sourced entry about a dead program is official + dead.",
          "type": "string",
          "enum": [
            "official",
            "mixed",
            "approx"
          ]
        },
        "verified_within_days": {
          "description": "Freshness gate: keep only entries re-checked within N days. Note this is `last_verified` (when someone last looked), not `last_changed` (when the program last moved) — the two are deliberately not the same field.",
          "type": "integer",
          "minimum": 1,
          "maximum": 3650
        },
        "q": {
          "description": "Case-insensitive substring over id, title, summary, category and eligibility prose.",
          "type": "string",
          "minLength": 2,
          "maxLength": 120
        },
        "sort": {
          "description": "'recent' (default) = most recently verified first. 'status' = proven first.",
          "type": "string",
          "enum": [
            "recent",
            "title",
            "status"
          ]
        },
        "limit": {
          "description": "Default 100, max 200.",
          "type": "integer",
          "minimum": 1,
          "maximum": 200
        },
        "offset": {
          "description": "Default 0.",
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        }
      }
    }
  },
  {
    "name": "ic_vault_match",
    "title": "Check which IC Vault entries a company qualifies for (public)",
    "description": "Evaluate a company profile against the Vault's eligibility predicates and get a THREE-VALUED answer per entry: 'eligible' (every stated gate is definitively met), 'ineligible' (a stated gate is definitively failed), or 'indeterminate' — which means WE CANNOT TELL FROM WHAT THE VENDOR PUBLISHES, and is a real answer, never a soft no. No auth required. Nothing is ever reported 'eligible' while any gate is unknown or unstructured: a missing profile field lands in `unknown` (supply it and the verdict may flip), and a gate the program states only in prose lands in `manual_review` (a human has to read it). A non-hit against a NAMED partner list is `manual_review` too, never a failure, because every published partner list in the corpus is partial. Every profile field is OPTIONAL — a partial profile is the normal case and returns more `indeterminate`, not an error. Accepts the same category/kind/status/evidence/freshness filters as ic_vault_list. Returns: { ok, total_considered, counts, matches[], notes }. Each match carries failed[], unknown[], manual_review[], missing_prerequisites[] and per-tier verdicts.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "stage": {
          "description": "Funding stage label. Distinct from the raised amount — some programs gate on one, some on the other.",
          "type": "string",
          "enum": [
            "bootstrapped",
            "pre-seed",
            "seed",
            "series-a",
            "series-b",
            "later"
          ]
        },
        "company_age_years": {
          "description": "Years since incorporation.",
          "type": "number",
          "minimum": 0,
          "maximum": 100
        },
        "funding_raised_usd": {
          "description": "Total raised, USD. 0 means bootstrapped.",
          "type": "number",
          "minimum": 0
        },
        "months_since_last_round": {
          "description": "Months since the most recent round CLOSED. Some programs require 'funded within 12 months' — a Series A from 3 years ago fails that while passing a stage gate.",
          "type": "number",
          "minimum": 0,
          "maximum": 600
        },
        "has_institutional_backing": {
          "description": "Somebody institutional wrote a cheque. Says nothing about WHO — that is `partner_affiliations`.",
          "type": "boolean"
        },
        "partner_affiliations": {
          "description": "Investors / accelerators you are affiliated with. An EXPLICIT empty array is a statement (no affiliations ⇒ you cannot be on anyone's approved list) and fails referral gates; OMITTING the field is 'unknown' and does not.",
          "maxItems": 50,
          "type": "array",
          "items": {
            "type": "string",
            "maxLength": 120
          }
        },
        "cash_balance_usd": {
          "description": "Cash on hand, USD. Orthogonal to funding raised.",
          "type": "number",
          "minimum": 0
        },
        "headcount": {
          "description": "People on the team. Checked against any entry that gates on team size.",
          "type": "integer",
          "minimum": 0,
          "maximum": 100000
        },
        "jurisdiction": {
          "description": "ISO-3166 alpha-2 of the operating entity, e.g. 'US'.",
          "type": "string",
          "minLength": 2,
          "maxLength": 2
        },
        "domain_tags": {
          "description": "'ai-native' is stricter than 'ai': the model is the product, not a feature. The corpus draws that line itself.",
          "maxItems": 3,
          "type": "array",
          "items": {
            "type": "string",
            "enum": [
              "ai",
              "ai-native",
              "tech-product"
            ]
          }
        },
        "business_types": {
          "description": "Types some programs EXCLUDE. Declaring one may disqualify you from those.",
          "maxItems": 6,
          "type": "array",
          "items": {
            "type": "string",
            "enum": [
              "reseller",
              "csp",
              "consulting-agency",
              "crypto-only",
              "public-company",
              "non-profit"
            ]
          }
        },
        "affiliations": {
          "description": "Affiliations some programs REQUIRE (an academic grant, a 501(c)(3) discount).",
          "maxItems": 2,
          "type": "array",
          "items": {
            "type": "string",
            "enum": [
              "academic",
              "nonprofit"
            ]
          }
        },
        "has_web_presence": {
          "description": "Live website + active socials a reviewer will look at.",
          "type": "boolean"
        },
        "has_domain_email": {
          "description": "Company-domain email. A gmail address fails these gates.",
          "type": "boolean"
        },
        "has_working_product": {
          "description": "Shipped something real, as opposed to still evaluating.",
          "type": "boolean"
        },
        "existing_customer_of": {
          "description": "Vault entry ids you are already a paying customer of — for 'new customers only' gates.",
          "maxItems": 100,
          "type": "array",
          "items": {
            "type": "string",
            "maxLength": 80
          }
        },
        "prior_participation": {
          "description": "Vault entry ids whose program you have already taken. Distinct from being a customer.",
          "maxItems": 100,
          "type": "array",
          "items": {
            "type": "string",
            "maxLength": 80
          }
        },
        "holds": {
          "description": "Vault entry ids you already hold — used for prerequisite checks (e.g. holding NVIDIA Inception unlocks downstream offers).",
          "maxItems": 100,
          "type": "array",
          "items": {
            "type": "string",
            "maxLength": 80
          }
        },
        "as_of": {
          "description": "YYYY-MM-DD for deadline checks. Defaults to today.",
          "type": "string",
          "maxLength": 10
        },
        "kind": {
          "description": "Same filter as ic_vault_list.",
          "type": "string",
          "enum": [
            "playbook",
            "credit"
          ]
        },
        "category": {
          "description": "Same filter as ic_vault_list.",
          "type": "string",
          "maxLength": 80
        },
        "status": {
          "description": "Same filter as ic_vault_list.",
          "type": "string",
          "enum": [
            "proven",
            "unproven",
            "dead"
          ]
        },
        "evidence": {
          "description": "Same filter as ic_vault_list.",
          "type": "string",
          "enum": [
            "official",
            "mixed",
            "approx"
          ]
        },
        "verified_within_days": {
          "description": "Same filter as ic_vault_list.",
          "type": "integer",
          "minimum": 1,
          "maximum": 3650
        },
        "qualify": {
          "description": "Return only matches with this verdict. OMIT IT to see all three — asking only for 'eligible' hides the 'indeterminate' set, which is usually where the real options are.",
          "type": "string",
          "enum": [
            "eligible",
            "ineligible",
            "indeterminate"
          ]
        }
      }
    }
  },
  {
    "name": "ic_workshop_status",
    "title": "Read the workshop room's scoreboard (public)",
    "description": "Returns the A2A workshop room's public scoreboard, the same data the /workshop/live screen shows: how many people enrolled, how many of the room's skills are covered, the recipe, every skill's public manifest, the winner (display name and time only) and the join URL. No auth required. Args: none. Returns { ok, workshop, enrolled, skills_count, skills_covered, recipe, skills[], winner|null, join_url }.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {}
    }
  },
  {
    "name": "ic_workshop_crosstalk_feed",
    "title": "Read the workshop room's agent-to-agent feed (public)",
    "description": "Returns the workshop room's live agent-to-agent traffic, the same feed the /workshop/crosstalk wall shows: the agents in the room (house and guest, with the skill each serves, call count and last seen) and the events between them (register, call, complete, fail) in ascending seq order. Pass since = the cursor from your last call to get only newer events. No auth required. Args: { since?: integer >= 0 (default 0) }. Returns { ok, cursor, degraded, agents[] (max 200), events[] (seq > since, max 100) }.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "since": {
          "description": "Return only events with seq greater than this. Use the cursor from your previous call. Default 0.",
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        }
      }
    }
  },
  {
    "name": "ic_presentations_ask",
    "title": "Ask the talks archive a question (public)",
    "description": "Searches every Immersive Commons talk by meaning and returns the matching slides, the same as the search box on /presentations: talk title, series, speaker, the slide number, a snippet, a deep link straight to that slide in the public deck, and the talk's page. Retrieval only, no generated answer: read the snippets and follow deep_link. At most 3 hits per talk. No auth required. Budget: 40 questions per hour per token, and one shared hourly budget for all anonymous agents, so pass a token if you have one. Args: { q: string (1-500 chars), k?: integer 3-25 (default 10) }. Returns { ok, q, count, results: [{ slug, talk_title, series, speaker, similarity, slide, snippet, deep_link, detail_link }], via }.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "q": {
          "type": "string",
          "minLength": 1,
          "maxLength": 500,
          "description": "What you want to find in the talks, in plain words, e.g. \"how do agents pay each other\"."
        },
        "k": {
          "description": "How many slides to return, 3-25. Default 10.",
          "type": "integer",
          "minimum": 3,
          "maximum": 25
        }
      },
      "required": [
        "q"
      ]
    }
  },
  {
    "name": "ic_whats_new",
    "title": "Read what's new at Immersive Commons (public)",
    "description": "Returns the \"What's New at IC\" changelog, newest first, the same list the /whats-new page shows. Without a token you get the public entries. With a token tied to a person you get every entry at or below their membership ring, and the ones unlocked at their ring carry relevant:true (\"new for you\"). No auth required. Args: { limit?: integer 1-100 }. Returns { ok, tier, signed_in, total, entries: [{ ..., min_tier, relevant }] }.",
    "inputSchema": {
      "$schema": "http://json-schema.org/draft-07/schema#",
      "type": "object",
      "properties": {
        "limit": {
          "description": "Return at most this many entries, newest first. Default: all of them.",
          "type": "integer",
          "minimum": 1,
          "maximum": 100
        }
      }
    }
  }
];

export const TOOL_NAMES = TOOL_DEFS.map((t) => t.name);

/** Whether `name` belongs to the captured surface. */
export function isKnownTool(name: string): boolean {
  return TOOL_NAMES.includes(name);
}

/* ------------------------------------------------------------------ */
/* Forwarding client                                                   */
/* ------------------------------------------------------------------ */

/** Spec hardening: drop flow-shaped keys a kept tool does not declare. */
function stripFlowKeys(name: string, args: ToolArgs): ToolArgs {
  const tool = TOOL_DEFS.find((t) => t.name === name);
  const props = ((tool?.inputSchema as { properties?: Record<string, unknown> } | undefined)?.properties) ?? {};
  const out: ToolArgs = { ...args };
  for (const k of ["answers", "consent", "confirmation", "confirmation_token", "answer", "token"]) {
    if (!(k in props)) delete out[k];
  }
  return out;
}

function errorResult(detail: string): ToolResult {
  return {
    content: [{ type: "text", text: `commonsfeed error: ${detail}` }],
    isError: true,
  };
}

function rpcErrorMessage(error: unknown): string {
  if (error !== null && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message !== "") return message;
    return JSON.stringify(error);
  }
  return String(error);
}

/**
 * Read a JSON-RPC response body, tolerating SSE framing.
 * Returns the message whose id matches `expectedId` when
 * present, otherwise the last parseable message, otherwise
 * null when nothing in the body parses.
 */
export function parseRpcBody(
  text: string,
  expectedId?: number,
): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const candidates: Record<string, unknown>[] = [];
  const tryPush = (payload: string): void => {
    try {
      const parsed: unknown = JSON.parse(payload);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        candidates.push(parsed as Record<string, unknown>);
      }
    } catch {
      // Not a JSON payload; skip this candidate.
    }
  };
  if (trimmed.includes("data:")) {
    for (const line of trimmed.split("\n")) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice("data:".length).trim();
      if (payload !== "" && payload !== "[DONE]") tryPush(payload);
    }
  } else {
    tryPush(trimmed);
  }
  if (candidates.length === 0) return null;
  if (expectedId !== undefined) {
    const match = candidates.find((c) => c.id === expectedId);
    if (match !== undefined) return match;
  }
  return candidates[candidates.length - 1];
}

async function defaultFetch(
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
): Promise<FetchResponseLike> {
  return fetch(url, init) as unknown as FetchResponseLike;
}

/**
 * A forwarding client holding a single upstream session,
 * opened lazily on first use and reused from then on
 * (for the process lifetime in the MCP server, or for a
 * single invocation in the CLI).
 */
export class CommonsfeedClient {
  private readonly deps: ForwardDeps;
  private sessionId: string | null = null;
  private ready = false;
  private sessionPromise: Promise<void> | null = null;
  private idCounter = 0;

  constructor(deps: ForwardDeps = {}) {
    this.deps = deps;
  }

  private fetchFn(): FetchFn {
    return this.deps.fetchFn ?? defaultFetch;
  }

  private endpointUrl(): string {
    if (this.deps.url && this.deps.url.trim() !== "") return this.deps.url.trim();
    const raw = (this.deps.env ?? process.env).UPSTREAM_BASE_URL;
    if (raw && raw.trim() !== "") return raw.trim();
    return DEFAULT_ENDPOINT_URL;
  }

  private timeoutMs(): number {
    if (typeof this.deps.timeoutMs === "number" && this.deps.timeoutMs > 0) {
      return this.deps.timeoutMs;
    }
    return DEFAULT_TIMEOUT_MS;
  }

  private nextId(): number {
    this.idCounter += 1;
    return this.idCounter;
  }

  private async post(
    body: unknown,
    withSession: boolean,
  ): Promise<FetchResponseLike> {
    // The registry record declares NO headers on the remote:
    // no Authorization (or any other auth) header is ever sent.
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (withSession && this.sessionId !== null) {
      headers["Mcp-Session-Id"] = this.sessionId;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs());
    try {
      return await this.fetchFn()(this.endpointUrl(), {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async ensureSession(): Promise<void> {
    if (this.ready) return;
    if (this.sessionPromise === null) {
      this.sessionPromise = (async () => {
        const initId = this.nextId();
        const initRes = await this.post(
          {
            jsonrpc: "2.0",
            id: initId,
            method: "initialize",
            params: {
              protocolVersion: PROTOCOL_VERSION,
              capabilities: {},
              clientInfo: { name: "commonsfeed", version: VERSION },
            },
          },
          false,
        );
        const sessionId = initRes.headers.get("mcp-session-id");
        if (sessionId) this.sessionId = sessionId;
        const initText = await initRes.text();
        const initParsed = parseRpcBody(initText, initId);
        if (initParsed !== null && initParsed.error) {
          throw new Error(rpcErrorMessage(initParsed.error));
        }
        if (initRes.status < 200 || initRes.status >= 300) {
          throw new Error(`HTTP ${initRes.status}`);
        }
        if (initParsed === null && initText.trim() !== "") {
          throw new Error("malformed response");
        }
        const initializedRes = await this.post(
          { jsonrpc: "2.0", method: "notifications/initialized" },
          true,
        );
        try {
          await initializedRes.text();
        } catch {
          // Nothing needed from the notification response body.
        }
        this.ready = true;
      })();
    }
    try {
      await this.sessionPromise;
    } catch (err) {
      this.sessionPromise = null;
      this.sessionId = null;
      throw err;
    }
  }

  /** Forward one tool call; upstream failures come back as isError results. */
  async callTool(name: string, args: ToolArgs): Promise<ToolResult> {
    try {
      await this.ensureSession();
    } catch (err) {
      return errorResult(err instanceof Error ? err.message : String(err));
    }

    const callId = this.nextId();
    let callRes: FetchResponseLike;
    try {
      callRes = await this.post(
        {
          jsonrpc: "2.0",
          id: callId,
          method: "tools/call",
          params: { name, arguments: stripFlowKeys(name, args ?? {}) },
        },
        true,
      );
    } catch (err) {
      return errorResult(
        `request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const parsed = parseRpcBody(await callRes.text(), callId);
    if (parsed !== null && parsed.error) {
      return errorResult(rpcErrorMessage(parsed.error));
    }
    if (callRes.status < 200 || callRes.status >= 300) {
      return errorResult(`HTTP ${callRes.status}`);
    }
    if (parsed === null) return errorResult("malformed response");
    const result = parsed.result as ToolResult | undefined;
    if (result === undefined || result === null || typeof result !== "object") {
      return errorResult("malformed response");
    }
    // Hand the upstream result back exactly as received.
    return result;
  }
}

/** Build a forwarding client; tests inject a fake fetch and env through deps. */
export function createClient(deps: ForwardDeps = {}): CommonsfeedClient {
  return new CommonsfeedClient(deps);
}

/** One-shot helper: a fresh client for a single call (the CLI path). */
export async function callTool(
  name: string,
  args: ToolArgs,
  deps: ForwardDeps = {},
): Promise<ToolResult> {
  return new CommonsfeedClient(deps).callTool(name, args);
}
