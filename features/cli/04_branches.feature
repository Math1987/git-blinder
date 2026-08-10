@core
Feature: Branch visibility on perimeter MCP endpoints
  The default branch is always visible. Other branches are visible only
  if their diff from the merge-base intersects the perimeter's read globs.
  Content on any visible branch stays path-filtered. Addressing an
  invisible branch looks like a nonexistent ref.

  Background:
    Given the server is running
    And the repository "acme/platform" with the standard fixture
    And perimeter "infra" already exists on repo "acme/platform" with read "infra/**"
    And perimeter "landing" already exists on repo "acme/platform" with read "apps/landing/**"

  # ── list_branches ──────────────────────────────────────────────────

  Scenario: Default branch is always visible
    When an MCP client calls list_branches on /mcp/infra
    Then branch "main" is visible

  Scenario: Branch that intersects read is visible
    When an MCP client calls list_branches on /mcp/infra
    Then branch "infra-only" is visible

  Scenario: Branch outside read is invisible
    When an MCP client calls list_branches on /mcp/infra
    Then branch "landing-only" is not visible

  Scenario: Mixed branch is visible when it intersects read
    When an MCP client calls list_branches on /mcp/infra
    Then branch "mixed-work" is visible

  Scenario: Two perimeters see different non-default branches
    When an MCP client calls list_branches on /mcp/infra
    Then branch "infra-only" is visible
    And branch "landing-only" is not visible
    When an MCP client calls list_branches on /mcp/landing
    Then branch "landing-only" is visible
    And branch "infra-only" is not visible

  # ── Content on visible branches stays path-filtered ────────────────

  Scenario: Out-of-scope path on a visible mixed branch is not found
    When an MCP client calls get_file on /mcp/infra for path "README.md" on branch "mixed-work"
    Then the MCP result is not found

  Scenario: In-scope path on a visible mixed branch is readable
    When an MCP client calls get_file on /mcp/infra for path "infra/aws/a.tf" on branch "mixed-work"
    Then the MCP result contains path "infra/aws/a.tf"

  # ── Invisible branch addressed by name ─────────────────────────────

  Scenario: Reading on an invisible branch looks like nonexistent
    When an MCP client calls get_file on /mcp/landing for path "infra/aws/a.tf" on branch "infra-only"
    Then the MCP result is not found
    And the error has the same shape as for a truly nonexistent branch
