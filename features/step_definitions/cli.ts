import { Given, When, Then } from '@cucumber/cucumber';

// ── CLI-specific steps ──────────────────────────────────────────────

When('the operator runs {string}', function (_cmd: string) {
  return 'pending';
});

Then('the command fails', function () {
  return 'pending';
});

Then('the error message says a GitHub token is required', function () {
  return 'pending';
});

Then('the server starts successfully', function () {
  return 'pending';
});

Then('the output shows the server is listening', function () {
  return 'pending';
});

Given('the server is running', function () {
  return 'pending';
});

Given('the server is running with a valid GitHub token', function () {
  return 'pending';
});

When('the operator requests GET \\/mcp', function () {
  return 'pending';
});

When('an MCP client calls tools\\/list on \\/mcp', function () {
  return 'pending';
});

Then('the response contains status {string}', function (_status: string) {
  return 'pending';
});

Then('the tool list contains the tools available through the token', function () {
  return 'pending';
});

Then('no perimeter filtering is applied', function () {
  return 'pending';
});
