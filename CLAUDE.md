# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

`ops-dashboard`: a read-only operations dashboard for Marlowe & Finch (fictional coffee-equipment company), used as the sample app for a Claude Code workshop (`workshop/`, tickets in `docs/tickets/`). One Spring Boot process (Java 17, Spring JDBC, Flyway, no JPA) serves both a JSON API under `/api` and a framework-free JS page from `src/main/resources/static/`.

## Commands

```bash
./mvnw test                                   # Java suite (25 tests, H2, no DB needed)
./mvnw test -Dtest=DashboardControllerTest    # one class; add #methodName for one test
npm test                                      # Jest suite (45 tests, jsdom)
npx jest src/test/javascript/render.test.js   # one file; add -t "name" for one test
SPRING_PROFILES_ACTIVE=demo ./mvnw spring-boot:run   # run on in-memory H2, http://localhost:8080
docker compose up -d db && ./mvnw spring-boot:run    # run on PostgreSQL 16 (default profile)
python3 tools/make_seed.py                    # regenerate V2__seed.sql, the CSV and docs/data/ANSWER-KEY.md
```

On this machine `./mvnw` cannot download Maven (corporate TLS); use the installed `mvn` instead. There is no linter or formatter configured.

## Rules

- **`pom.xml` dependencies are frozen. Any change requires a CHG ticket.** Do not add, remove or bump a dependency; if a task seems to need one, stop and ask for the CHG ticket instead of working around it.
- **"Today" is pinned to 2026-09-21** (`ops.today` → `Clock` bean in `ClockConfig`). Always take dates from the injected `Clock`, never `LocalDate.now()` without it. The frontend gets "today" from `/api/health`, never from the browser clock. Default ranges are "last 30 days ending today".
- **New element ids in `index.html` must be added to `REGISTERED_IDS`** in `src/test/javascript/setup/loadApp.js`, or `harness.test.js` fails.
- Expected figures in both test suites come from the seed's answer key. If the seed changes, the Java assertions and the Jest `FIXTURES` must both be updated.
- SQL must run unchanged on PostgreSQL 16 and on H2 in PostgreSQL mode (tests and the `demo` profile only use H2).

## Architecture

- **Request path:** thin `@RestController` → `DateRange.resolve(from, to, clock)` → repository with hand-written SQL (`NamedParameterJdbcTemplate`) → Java `record` serialized by Jackson. There is no service layer. `DateRange` deliberately does no validation: a bad date is a 500 (ticket TODO-232).
- **Business rules** live in SQL and are documented in the `DashboardRepository` Javadoc: deliveries are counted by `delivered_date` (so in-transit parcels never count), on time means `delivered_date <= promised_date`, revenue excludes cancelled orders, tickets are counted by `opened_at`.
- **Schema/data:** Flyway `V1__schema.sql` (carriers, orders, deliveries, tickets, vendors) and the generated `V2__seed.sql`. Do not hand-edit the seed; change `tools/make_seed.py`.
- **Frontend (`app.js`):** everything is inside `initApp(document, fetchImpl)`. On load it calls `/api/health`, then fetches the four range endpoints in parallel, plus `/api/vendors`. Charts are inline SVG built with `createElementNS`. The file exports via `module.exports` for Jest and `window.OpsDashboard` in the browser. Same origin as the API, so URLs are relative.
- **Vendor renewal maths is duplicated:** the API returns `daysUntilContractEnd`/`inNoticeWindow`, but `renderVendors` recomputes them in JS with `daysUntil()`.
- **Java tests** use `@SpringBootTest` + `@ActiveProfiles("demo")` against the real seed on H2: `MockMvc` for the API, plus one `TestRestTemplate` call for the 500 path.
- **Jest tests** use the harness `loadApp(overrides)`: it injects the real `index.html` body into jsdom, replaces `fetch` with an in-memory fake API serving `FIXTURES` (`failing: [path]` simulates a 500, and `api.calls` records requests), then awaits `app.ready`. Nothing tests the frontend against the real backend, so a renamed JSON field breaks the page without failing either suite.

## Other files

- `.mcp.json` registers a read-only `postgres` MCP server for the compose database (`postgresql://ops:ops@localhost:5432/ops`). Without Docker, use `docs/data/deliveries-last-30-days.csv`.
- `docs/examples/` holds reference material for the labs: the pom.xml guard hook, a skill, subagents, a routine, and the CI workflow.
