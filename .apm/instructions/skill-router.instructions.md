---
applyTo: "**"
description: "Use the skill-router MCP to route tasks to relevant skills before implementation"
---

# Skill Router MCP Instructions

## Required workflow
- At the start of EVERY task, call the `route_to_skill` MCP tool with a clear task description before doing any work.
- If `route_to_skill` returns skill content, follow those skill instructions for the task.
- If multiple skills are returned, follow all of them in the order provided.
- You may call `list_skills` when you need to inspect available skill names/categories.

## Backend prerequisite
- The MCP bridge only configures/wires MCP. It does not start the skill-router backend.
- The skill-router HTTP service must be running and reachable (default: `http://localhost:3000`).
- Start backend locally with:
  - `./scripts/start-skill-router.sh`
  - or run the Docker container as documented in this repository README.

## Failure handling
- If `route_to_skill` or `list_skills` fails because the router is unreachable or returns an error, surface the MCP tool error/actionable message to the user.
- Do not guess which skills should apply when routing fails.
- After backend is running, retry the MCP tool call.

## Skill citation
- When skill-router skills are loaded, end the response with one compact line:
  - `> 📖 skill(local cache): <name-1>, <name-2> | 📖 skill(remotely sourced): <name-1>, <name-2> | 📖 skill(LLM compressed): <name-1>, <name-2>`
- Include only externally sourced skill-router skills that were actually loaded.
- Omit built-in/OpenCode-internal skills.
- Omit the citation line entirely if no external skill-router skills were loaded.
