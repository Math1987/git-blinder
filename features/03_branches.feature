@core
Feature: Branch visibility — approach C (intersecting + anchor)
  The default branch is always visible. Other branches are visible only
  if their diff since the merge-base touches at least one path in the
  perimeter's read globs. Content on any visible branch is still
  path-filtered.

  Background:
    Given the repository "acme/platform" with the standard fixture
    And perimeter "infra" reads "infra/**"
    And perimeter "landing" reads "apps/landing/**"

  @wip
  Scenario: Default branch is always visible
    Given agent A is connected to perimeter "infra"
    When agent A lists branches
    Then "main" is visible

  @wip
  Scenario: Branch that intersects read is visible
    Given agent A is connected to perimeter "infra"
    When agent A lists branches
    Then "infra-only" is visible

  @wip
  Scenario: Branch outside read is invisible
    Given agent A is connected to perimeter "infra"
    When agent A lists branches
    Then "landing-only" is not visible

  @wip
  Scenario: Mixed branch is visible when it intersects read
    Given agent A is connected to perimeter "infra"
    When agent A lists branches
    Then "mixed-work" is visible

  @wip
  Scenario: Content on a visible mixed branch is still path-filtered
    Given agent A is connected to perimeter "infra"
    When agent A reads "README.md" on branch "mixed-work"
    Then the result is not found

  @wip
  Scenario: Addressing an invisible branch by name looks like nonexistent
    Given agent B is connected to perimeter "landing"
    When agent B reads "infra/aws/a.tf" on branch "infra-only"
    Then the result is not found
    And the error has the same shape as for a truly nonexistent branch
