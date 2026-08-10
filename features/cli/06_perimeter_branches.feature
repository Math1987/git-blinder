@core
Feature: Perimeter branch allowlist
  Each perimeter starts with only the repository default branch allowed.
  The operator explicitly adds more branches after verifying they exist
  on GitHub. Agents will later bind to one allowed branch via the MCP URL.

  Background:
    Given the server is running
    And the repository "acme/platform" with the standard fixture

  Scenario: New perimeter allows only the default branch
    When the operator creates perimeter "infra" on repo "acme/platform" with read "infra/**"
    And the operator lists branches for perimeter "infra"
    Then the perimeter branch list contains "main"
    And the perimeter branch list does not contain "infra-only"
    And the perimeter default branch is "main"

  Scenario: Add an existing branch to a perimeter
    Given perimeter "infra" already exists on repo "acme/platform" with read "infra/**"
    When the operator adds branch "infra-only" to perimeter "infra"
    And the operator lists branches for perimeter "infra"
    Then the perimeter branch list contains "main"
    And the perimeter branch list contains "infra-only"

  Scenario: Add a nonexistent branch fails with a clear message
    Given perimeter "infra" already exists on repo "acme/platform" with read "infra/**"
    When the operator adds branch "does-not-exist" to perimeter "infra"
    Then the command fails
    And the error message says the branch does not exist on GitHub

  Scenario: Remove an allowed branch from a perimeter
    Given perimeter "infra" already exists on repo "acme/platform" with read "infra/**"
    And branch "infra-only" is allowed on perimeter "infra"
    When the operator removes branch "infra-only" from perimeter "infra"
    And the operator lists branches for perimeter "infra"
    Then the perimeter branch list contains "main"
    And the perimeter branch list does not contain "infra-only"

  Scenario: Cannot remove the default branch
    Given perimeter "infra" already exists on repo "acme/platform" with read "infra/**"
    When the operator removes branch "main" from perimeter "infra"
    Then the command fails
    And the error message says the default branch cannot be removed
