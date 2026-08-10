@core
Feature: Perimeter MCP endpoints
  Each perimeter is exposed as its own MCP URL under /mcp/<id>.
  An agent connects to one endpoint and only sees that perimeter's
  tools and path scope. The root /mcp stays unfiltered.

  Background:
    Given the server is running

  # ── Binding ────────────────────────────────────────────────────────

  Scenario: Creating a perimeter exposes /mcp/<id>
    When the operator creates perimeter "infra" on repo "acme/platform" with read "infra/**" and write "infra/aws/**"
    And the operator requests GET /mcp/infra
    Then the response contains status "running"
    And the response perimeter id is "infra"
    And the response perimeter repo is "acme/platform"

  Scenario: GET /mcp lists active perimeter ids
    Given perimeter "infra" already exists on repo "acme/platform"
    And perimeter "landing" already exists on repo "acme/platform"
    When the operator requests GET /mcp
    Then the response contains status "running"
    And the perimeters list contains "infra" and "landing"

  Scenario: Unknown perimeter endpoint returns 404
    When the operator requests GET /mcp/unknown
    Then the response status is 404

  # ── tools/list scoping ─────────────────────────────────────────────

  Scenario: tools/list on a perimeter with a tool subset is filtered
    Given perimeter "infra" already exists on repo "acme/platform" granting tools [get_tree, get_file, list_branches]
    When an MCP client calls tools/list on /mcp/infra
    Then the tool list is exactly [get_tree, get_file, list_branches]

  Scenario: tools/list on a perimeter without a tool subset shows all tools
    Given perimeter "landing" already exists on repo "acme/platform" with read "apps/landing/**"
    When an MCP client calls tools/list on /mcp/landing
    Then the tool list contains the tools available through the token
    And no perimeter tool filtering is applied

  Scenario: Two perimeters do not share their tool subsets
    Given perimeter "infra" already exists on repo "acme/platform" granting tools [get_tree, get_file, list_branches, list_commits]
    And perimeter "landing" already exists on repo "acme/platform" granting tools [get_tree, get_file, list_branches]
    When an MCP client calls tools/list on /mcp/landing
    Then the tool list does not contain "list_commits"
    When an MCP client calls tools/list on /mcp/infra
    Then the tool list contains "list_commits"

  # ── Root stays unfiltered ──────────────────────────────────────────

  Scenario: Root /mcp still lists all tools after perimeters exist
    Given perimeter "infra" already exists on repo "acme/platform" granting tools [get_file]
    When an MCP client calls tools/list on /mcp
    Then the tool list contains the tools available through the token
    And no perimeter filtering is applied

  # ── Deletion unbinds the MCP endpoint ──────────────────────────────

  Scenario: Deleting a perimeter removes its MCP endpoint
    Given perimeter "infra" already exists on repo "acme/platform"
    When the operator deletes perimeter "infra"
    And the operator requests GET /mcp/infra
    Then the response status is 404

  Scenario: Deleted perimeter disappears from GET /mcp
    Given perimeter "infra" already exists on repo "acme/platform"
    And perimeter "landing" already exists on repo "acme/platform"
    When the operator deletes perimeter "infra"
    And the operator requests GET /mcp
    Then the perimeters list contains "landing"
    And the perimeters list does not contain "infra"

  Scenario: Deleting an unknown perimeter fails
    When the operator deletes perimeter "unknown"
    Then the deletion fails with "not found"
