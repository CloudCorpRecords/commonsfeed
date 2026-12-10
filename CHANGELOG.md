# Changelog

## 0.1.0 (2026-12-10)

- First release: a forwarding client for the hosted com.immersivecommons/floor10 MCP server (v1.1.0). All captured tools are answered locally for tools/list, and every tools/call is forwarded upstream over a streamable-HTTP JSON-RPC session (initialize, notifications/initialized, tools/call, honouring the Mcp-Session-Id header when the upstream issues one).
- Tools: `ic_signal_list_issues`, `ic_signal_get_latest`, `ic_donations_total`, `ic_signal_get_issue`, `ic_signal_get_story`, `ic_signal_search`, `ic_news_get`, `ic_presentations_list`, `ic_presentations_get`, `ic_funko_catalog`, `ic_funko_levels`, `ic_spatial_beta_program`, `ic_forms_list`, `ic_forms_get`, `ic_scheduling_list_meeting_types`, `ic_scheduling_get_availability`, `ic_member_card_get`, `ic_member_profile_get`, `ic_vault_list`, `ic_vault_match`, `ic_workshop_status`, `ic_workshop_crosstalk_feed`, `ic_presentations_ask`, `ic_whats_new` — the kept captured surface, 24 tools.
- Upstream results pass through verbatim, including the isError flag; upstream failures surface as `commonsfeed error:` text results.
- One bin serves the CLI (one subcommand per tool, plus `--version`) and the stdio MCP server (`mcp` subcommand). The registry record declares no headers on the remote, so no auth header is ever sent.
