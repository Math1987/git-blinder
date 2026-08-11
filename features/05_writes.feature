@core
Feature: Write enforcement
  Writes inside the write globs reach GitHub as an atomic commit on the
  bound branch (push_files). Writes outside are rejected explicitly and
  never forwarded. Multi-path writes are all-or-nothing.

  Background:
    Given the repository "acme/platform" with the standard fixture
    And perimeter "infra" reads "infra/**" and writes "infra/aws/**"
    And branch "infra-only" is allowed on perimeter "infra"

  @wip
  Scenario: Write inside scope succeeds on the bound branch
    Given agent A is connected to perimeter "infra" on branch "infra-only"
    When agent A writes to "infra/aws/a.tf"
    Then the write succeeds
    And the upstream GitHub received the write on branch "infra-only"

  @wip
  Scenario: Write outside scope is rejected explicitly
    Given agent A is connected to perimeter "infra" on branch "infra-only"
    When agent A writes to "README.md"
    Then the write is rejected with an explicit error
    And the upstream GitHub was not called

  @wip
  Scenario: Multi-file push with one path out of scope is rejected entirely
    Given agent A is connected to perimeter "infra" on branch "infra-only"
    When agent A pushes files ["infra/aws/a.tf", "README.md"]
    Then the push is rejected with an explicit error
    And the upstream GitHub was not called
