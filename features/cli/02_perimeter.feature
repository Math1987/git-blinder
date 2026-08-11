@core
Feature: Create and manage perimeters
  The operator defines perimeters to scope what an agent can see and do.
  A perimeter binds a repository, read/write path globs, and an optional
  tool subset. Uniqueness is by perimeter id — two perimeters may share
  the same repo and globs as long as their ids differ.

  All assertions go through the CLI (create / list / show), not the REST API.

  Background:
    Given the server is running

  # ── Creation ───────────────────────────────────────────────────────

  Scenario: Create a perimeter with read and write globs
    When the operator creates perimeter "infra" on repo "acme/platform" with read "infra/**" and write "infra/aws/**"
    And the operator shows perimeter "infra"
    Then the output includes repo "acme/platform"
    And the output includes read glob "infra/**"
    And the output includes write glob "infra/aws/**"

  Scenario: Create a read-only perimeter (no write glob)
    When the operator creates perimeter "docs" on repo "acme/platform" with read "docs/**"
    And the operator shows perimeter "docs"
    Then the output includes repo "acme/platform"
    And the output includes read glob "docs/**"
    And the output shows no write glob

  Scenario: Creating a perimeter with a duplicate id fails
    Given perimeter "infra" already exists on repo "acme/platform"
    When the operator creates perimeter "infra" on repo "acme/platform" with read "infra/**"
    Then the creation fails with "already exists"

  Scenario: Creating a perimeter with an invalid id fails
    When the operator creates perimeter "Infra_Auditor" on repo "acme/platform" with read "infra/**"
    Then the creation fails with "Invalid perimeter id"

  # ── Inspection ─────────────────────────────────────────────────────

  Scenario: List perimeters shows all defined perimeters
    Given perimeter "infra" already exists on repo "acme/platform"
    And perimeter "landing" already exists on repo "acme/platform"
    When the operator lists perimeters
    Then the list contains "infra" and "landing"

  Scenario: Show perimeter displays its configuration
    Given perimeter "infra" already exists on repo "acme/platform" with read "infra/**"
    When the operator shows perimeter "infra"
    Then the output includes repo "acme/platform"
    And the output includes read glob "infra/**"
