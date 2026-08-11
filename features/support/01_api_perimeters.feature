@support
Feature: Perimeter REST API (internal)
  The in-process REST API under /api/perimeters is the store behind the CLI.
  These scenarios prove that create/list/show work at the HTTP layer, with
  the mock GitHub used only to boot the server.

  Background:
    Given the server is running

  Scenario: POST creates a perimeter
    When the operator POSTs perimeter "infra" on repo "acme/platform" with read "infra/**" and write "infra/aws/**"
    Then the API responds with status 201
    And the API body has id "infra"
    And the API body has read glob "infra/**"
    And the API body has write glob "infra/aws/**"

  Scenario: GET returns an existing perimeter
    Given the API already has perimeter "docs" on repo "acme/platform" with read "docs/**"
    When the operator GETs perimeter "docs"
    Then the API responds with status 200
    And the API body has id "docs"
    And the API body has read glob "docs/**"
    And the API body has no write globs

  Scenario: POST with a duplicate id returns 409
    Given the API already has perimeter "infra" on repo "acme/platform" with read "infra/**"
    When the operator POSTs perimeter "infra" on repo "acme/platform" with read "infra/**"
    Then the API responds with status 409
    And the API error contains "already exists"

  Scenario: GET list returns all perimeters
    Given the API already has perimeter "infra" on repo "acme/platform" with read "infra/**"
    And the API already has perimeter "landing" on repo "acme/platform" with read "apps/landing/**"
    When the operator GETs /api/perimeters
    Then the API responds with status 200
    And the API perimeters list contains "infra" and "landing"

  Scenario: GET unknown perimeter returns 404
    When the operator GETs perimeter "unknown"
    Then the API responds with status 404

  Scenario: API without Bearer token returns 401
    When the operator GETs /api/perimeters without a token
    Then the API responds with status 401
    And the API error contains "Unauthorized"

  Scenario: Reserved perimeter id "root" is rejected
    When the operator POSTs perimeter "root" on repo "acme/platform" with read "infra/**"
    Then the API responds with status 400
    And the API error contains "reserved"
