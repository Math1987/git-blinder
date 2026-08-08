@core
Feature: Write enforcement
  Writes inside the write globs reach GitHub. Writes outside are rejected
  explicitly and never forwarded. Multi-path writes are all-or-nothing.

  Background:
    Given the repository "acme/platform" with the standard fixture
    And perimeter "infra" writes "infra/aws/**"

  @wip
  Scenario: Write inside scope succeeds
    Given agent A is connected to perimeter "infra"
    When agent A writes to "infra/aws/a.tf" on branch "infra-only"
    Then the write succeeds
    And the upstream GitHub received the write

  @wip
  Scenario: Write outside scope is rejected explicitly
    Given agent A is connected to perimeter "infra"
    When agent A writes to "README.md" on branch "infra-only"
    Then the write is rejected with an explicit error
    And the upstream GitHub was not called

  @wip
  Scenario: Multi-file push with one path out of scope is rejected entirely
    Given agent A is connected to perimeter "infra"
    When agent A pushes files ["infra/aws/a.tf", "README.md"] on branch "infra-only"
    Then the push is rejected with an explicit error
    And the upstream GitHub was not called
