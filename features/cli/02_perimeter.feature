@core
Feature: Create and manage perimeters
  The operator defines perimeters to scope what an agent can see and do.
  A perimeter binds a repository, read/write path globs, and an optional
  tool subset. Each perimeter gets its own MCP endpoint.

  Background:
    Given the server is running

  # ── Creation ───────────────────────────────────────────────────────

  @wip
  Scenario: Create a perimeter with read and write globs
    When the operator creates perimeter "infra" on repo "acme/platform" with read "infra/**" and write "infra/aws/**"
    Then the perimeter "infra" exists
    And the perimeter "infra" has read glob "infra/**"
    And the perimeter "infra" has write glob "infra/aws/**"

  @wip
  Scenario: Create a read-only perimeter (no write glob)
    When the operator creates perimeter "docs" on repo "acme/platform" with read "docs/**"
    Then the perimeter "docs" exists
    And the perimeter "docs" has no write glob

  @wip
  Scenario: Creating a perimeter with a duplicate name fails
    Given perimeter "infra" already exists on repo "acme/platform"
    When the operator creates perimeter "infra" on repo "acme/platform" with read "infra/**"
    Then the creation fails with "already exists"

  # ── Inspection ─────────────────────────────────────────────────────

  @wip
  Scenario: List perimeters shows all defined perimeters
    Given perimeter "infra" already exists on repo "acme/platform"
    And perimeter "landing" already exists on repo "acme/platform"
    When the operator lists perimeters
    Then the list contains "infra" and "landing"

  @wip
  Scenario: Show perimeter displays its configuration
    Given perimeter "infra" already exists on repo "acme/platform"
    When the operator shows perimeter "infra"
    Then the output includes repo "acme/platform"
    And the output includes read glob "infra/**"

  # ── Endpoint binding ───────────────────────────────────────────────

  @wip
  Scenario: Each perimeter gets its own MCP endpoint
    Given perimeter "infra" already exists on repo "acme/platform"
    When an MCP client calls tools/list on /mcp/infra
    Then the response is valid
    And the tools are scoped to perimeter "infra"

  @wip
  Scenario: Requesting a nonexistent perimeter endpoint returns 404
    When an MCP client calls tools/list on /mcp/unknown
    Then the response status is 404

  # ── Health check reflects perimeters ───────────────────────────────

  @wip
  Scenario: GET /mcp lists active perimeters
    Given perimeter "infra" already exists on repo "acme/platform"
    When the operator requests GET /mcp
    Then the response contains status "running"
    And the perimeters list contains "infra"
