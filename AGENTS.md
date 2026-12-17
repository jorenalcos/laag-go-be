# LaagGo Backend Agent Instructions

## Project Context
LaagGo is a Cebu-first tour and travel marketplace/operations platform. The backend is developed in `apps/api`.

Known backend stack:
- Node.js + Express 5
- TypeScript
- Prisma ORM (currently known version: 6.16.2)
- PostgreSQL
- Vitest
- JWT authentication
- Pino logging
- Cloudinary integration for media

Existing domain modules include authentication, tours, inquiries, itineraries, quotations, bookings, and related operational features. Their implementation status can change; inspect the repository and Prisma schema before assuming a feature is complete or missing.

## Domain and Authorization Rules
1. **Inspect the current Prisma schema and module code before changing data models or APIs.**
2. System `User.roleId` / Role is distinct from `OrganizationMember.role`. Never conflate platform RBAC with organization membership.
3. Existing RBAC uses permissions and a role data scope:
   - `ALL`: access to all records permitted by the endpoint
   - `ASSIGNED`: access limited to records assigned to the authenticated user
4. Admin and Manager operational access differ. Do not assume Manager has deletion or user/role management privileges.
5. Operator access is limited by permissions and data scope. Every list, count, detail, update, and history query must enforce the relevant scope in the repository/database query—not only in the controller.
6. Platform `requireAdmin` based on configured admin emails is not a substitute for operational RBAC middleware.
7. Do not add assignment behavior to Booking unless explicitly included in the task. Inquiry assignment is a separate existing workflow.
8. Never trust actor IDs, organization IDs, permissions, or ownership supplied by the client when they should come from authenticated context or validated server-side relationships.

## Core Rules
1. **Inspect before editing.** Read the schema, relevant migration history, module files, route registration, middleware, validation schemas, and tests.
2. **Preserve database history.** Do not reset, drop, recreate, or squash the database/migrations. Do not run destructive Prisma commands.
3. **No invented contracts.** Confirm actual models, enum values, endpoint conventions, and request/response shapes before implementing.
4. **Keep changes scoped.** Avoid unrelated refactors, renaming, formatting churn, or dependency changes.
5. **Use validation at boundaries.** Validate params, query strings, and request bodies with the project's established validation approach.
6. **Keep layers consistent.** Follow the existing route → middleware → controller → service → repository pattern where present.
7. **Use transactions for multi-step consistency.** For workflows that update a record and create audit/history/ledger entries, use an appropriate Prisma transaction.
8. **Handle concurrency and uniqueness.** Respect existing unique constraints and indexes; handle Prisma constraint errors using established error middleware.
9. **Use safe errors.** Return appropriate status codes and useful client-facing messages, but do not expose stack traces, secrets, raw database errors, or internal implementation details in production responses.
10. **Logging and secrets.** Follow Pino redaction conventions. Never log passwords, tokens, authorization headers, or sensitive personal data. Use environment configuration for secrets.
11. **Avoid `any` and unsafe casts.** Keep TypeScript types aligned with Prisma and validated input. Do not silence errors without explaining why.
12. **Do not claim tests pass unless they were actually run.**

## Module Workflow
For each feature:
1. State the task and acceptance criteria in a few bullets.
2. Inspect relevant files and current behavior.
3. Identify schema/API/RBAC implications before coding.
4. If schema changes are required, propose the minimal change and migration first.
5. Implement tests for expected behavior, permissions, data scope, validation, and failure paths.
6. Implement the smallest complete feature.
7. Run focused tests, then typecheck/build and broader tests at milestone points.
8. Review the diff and migration for unintended or destructive changes.

## Prisma and Database
- Read the current `schema.prisma` and related migrations before proposing model changes.
- Preserve existing model names, relations, enum values, and naming conventions.
- Do not edit old migrations that have already been applied; create a new migration for schema changes.
- Never run `prisma migrate reset`, database drops, or destructive seed logic unless explicitly authorized.
- Do not use `db push` as a replacement for the project's migration workflow unless the user explicitly chooses it.
- Seed scripts should be idempotent and should not unintentionally remove existing role-permission associations or user data.
- Use Decimal for monetary amounts; avoid JavaScript floating-point arithmetic for persisted financial calculations.
- Include appropriate indexes and referential actions, but explain material tradeoffs.
- Use transaction boundaries for related booking, payment, commission, and history updates.

## API, RBAC, and Data Scope
- Follow existing `/api/v1` route conventions and response/error envelope patterns.
- Apply authentication and permission middleware to every protected route.
- Validate the request before business logic.
- Derive actor identity from `req.user`.
- Enforce data scope in repository query conditions.
- For scoped updates, ensure the target record is in scope before changing it.
- Avoid leaking existence of out-of-scope records through differing response behavior unless the project's security policy explicitly permits it.
- Keep status transitions explicit and validate allowed transitions in the service layer.
- Maintain audit/history records for important assignment, booking status, payment, and financial actions where required by the feature.

## Testing
Use the scripts actually defined in `apps/api/package.json`. Known project checks have included Vitest, typecheck, and build; verify exact script names before running.
Tests should cover:
- Happy path
- Validation failures
- Missing records
- Permission denied
- Data-scope restrictions
- Duplicate/concurrent operations where relevant
- Transaction/history behavior
- Repository query conditions
- Error handling and response shape

Prefer existing test helpers, fixtures, and mock patterns. Clearly distinguish mocked transaction tests from real database integration tests.

## Codex / Copilot Response Format
At completion, report:
- **Implemented:** concise summary
- **Files changed:** paths
- **Migration:** name and whether it was applied, if applicable
- **Tests/checks:** commands and actual outcomes
- **Security/RBAC:** permissions and data-scope behavior covered
- **Notes:** unresolved questions or follow-up items

Keep explanations concise. Do not dump entire files unless requested.

## Do Not
- Reset or destroy the database or migration history.
- Change authentication, RBAC, or data-scope behavior as a side effect of an unrelated task.
- Add booking assignment unless requested.
- Treat commission ledger entries as customer payments.
- Automatically confirm a booking just because a payment is recorded unless the business rule explicitly requires it.
- Add payment gateway integration to manual payment recording scope.
- Commit, push, deploy, or perform destructive operations unless explicitly asked.
