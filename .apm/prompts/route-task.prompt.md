---
description: Route the current task through the skill-router MCP before implementation
---

Before starting implementation:
1. Call `route_to_skill` with a specific task description.
2. Read the returned skill content and follow it.
3. If the router is unreachable, report the MCP error and ask to start the backend (`./scripts/start-skill-router.sh` or Docker).
4. Do not guess skills when routing fails.
