@core
Feature: Tool visibility per perimeter
  Each agent sees only the tools declared in its perimeter.
  Tools outside the perimeter do not exist — they are unknown, not forbidden.

  Background:
    Given the repository "acme/platform" with the standard fixture
    And perimeter "infra" grants tools [get_tree, get_file, push_files, list_branches, list_commits]
    And perimeter "landing" grants tools [get_tree, get_file, push_files, list_branches]

  @wip
  Scenario: Agent lists only its own tools
    Given agent A is connected to perimeter "infra"
    When agent A calls tools/list
    Then agent A sees exactly [get_tree, get_file, push_files, list_branches, list_commits]

  @wip
  Scenario: Other perimeter's tools are absent
    Given agent B is connected to perimeter "landing"
    When agent B calls tools/list
    Then agent B does not see "list_commits"

  @wip
  Scenario: Calling an out-of-perimeter tool returns unknown
    Given agent B is connected to perimeter "landing"
    When agent B calls tool "list_commits"
    Then the error says "unknown tool"
    And the error does not say "forbidden"
