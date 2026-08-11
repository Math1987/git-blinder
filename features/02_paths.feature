@core
Feature: Path-scoped read and write
  Content visibility and write access are governed by the perimeter's
  read and write globs, independently of each other. The branch is
  fixed by the MCP connection URL, not by tool arguments.

  Background:
    Given the repository "acme/platform" with the standard fixture
    And perimeter "infra" reads "infra/**" and writes "infra/aws/**"
    And perimeter "landing" reads "apps/landing/**" and writes "apps/landing/**"

  @wip
  Scenario: In-scope read returns content
    Given agent A is connected to perimeter "infra" on branch "main"
    When agent A reads "infra/aws/a.tf"
    Then the content of "infra/aws/a.tf" is returned

  @wip
  Scenario: Out-of-scope read looks like absence
    Given agent A is connected to perimeter "infra" on branch "main"
    When agent A reads "apps/landing/page.tsx"
    Then the result is not found
    And the upstream GitHub was not called

  @wip
  Scenario: Readable path is not writable by default
    Given agent A is connected to perimeter "infra" on branch "main"
    When agent A writes to "infra/docs/runbook.md"
    Then the write is rejected with an explicit error
    And the upstream GitHub was not called

  @wip
  Scenario: Write does not imply read
    Given a perimeter "write-only" with read [] and write ["infra/aws/**"]
    And agent C is connected to perimeter "write-only" on branch "main"
    When agent C reads "infra/aws/a.tf"
    Then the result is not found
