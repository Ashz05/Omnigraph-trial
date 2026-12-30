## Omnigraph: the canonical store for coding-agent work queue and handoff context

This graph (`beads`) tracks issues, dependencies, active agent claims, decisions, discoveries, and handoff notes for coding agents. It answers questions such as:

1. Ready queue (`ready_queue`): what unblocked, unclaimed issues are highest priority right now?
2. Ownership & stale claims (`claimed_work`, `stale_claims`): what is currently claimed, by whom, and what has gone stale?
3. Unblock impact (`unblock_impact`): which unfinished issue blocks the most downstream work?
4. Handoff context (`issue_detail`, `issue_blockers`, `issue_lineage`, `issue_notes`, `spawned_by`): before starting an issue, what blocks it, what spawned it, and what decisions or notes exist?
5. Cleanup / audit (`orphan_issues`, `circular_blockers`, `unblocked_dependents`): are there orphan tasks, circular blockers, or dependents whose blockers just cleared?

Facts about tasks, blockers, claims, and handoff notes live in the graph at `--target ./graph.omni` (or `--target beads` once registered with `omnigraph target add`), not in chat, notes, or this file.

- Read the schema before any query or write:
  `omnigraph schema show --target ./graph.omni`. Use only the types, properties, and edges it declares. Queries are in `queries.gq`; mutations are in `mutations.gq`.
- Load the omnigraph skill (`omnigraph skill show`) before your first query or write: it is the guide to the query language and commands. Read its `references/schema-design.md` before designing or changing the schema.
- Lint after every `.pg` or `.gq` edit:
  `omnigraph lint --schema schema.pg --query queries.gq` and `omnigraph lint --schema schema.pg --query mutations.gq`.
- Pull context first: when a request touches tasks, blockers, claims, or handoff notes, query the graph and answer from what it returns. If it returns nothing, say so instead of guessing.
- Query, never dump: do not print or export the whole graph to read it, since it can hold millions of records. Select, count, and order in the query; `export` is for backups and moving the graph.
- Suggest recording what is new: when the user mentions a task, blocker, decision, or discovery the graph should hold, or you find one it lacks or contradicts, offer to add it. Look the entity up by its key (`slug`) before creating another.
- Write on a branch, never straight to `main`:
  `omnigraph branch create agent/<topic> --target ./graph.omni`, then `mutate` or `load` with `--branch agent/<topic>`. Show the user `omnigraph branch diff agent/<topic> --into main --target ./graph.omni`, and merge with `omnigraph branch merge agent/<topic> --into main --delete-branch --target ./graph.omni` only after they approve.
- Before a bulk load, or retrying a write whose outcome is unknown, read what the skill says about it (`references/data.md`, `references/remote-ops.md`).
- Windows PowerShell note: escape inner double quotes in `--params`, e.g. `--params '{\"slug\":\"bd-103\"}'`.
