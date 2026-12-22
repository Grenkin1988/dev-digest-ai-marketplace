# Testing per ring

The architecture pays off in tests: the further in the code is, the cheaper its test. See the
project's own testing guide for tooling and conventions.

| Ring | Test type | Doubles | Example |
|---|---|---|---|
| Domain | plain unit test | none (pass functions such as a `RateLookup`) | `orderTotal` adds lines in two currencies |
| Application | unit test of the service | fake repositories and ports | `OrderService.create` keeps the order when the payment provider fails |
| Infrastructure (repository) | integration test on a real database, for example with Testcontainers | none: real DB | `OrderRepository.listOpen` returns only the tenant's orders |
| Infrastructure (adapter) | unit test against a fake transport or temp dir | as needed | the payment adapter maps a declined charge to a typed error |
| Presentation | `app.inject` smoke test through the app factory | fakes for every adapter | `POST /orders` returns 201, and 422 for a bad body |

## Rules
1. If a service test needs a database, the service is missing a port, or it's doing a
   repository's job.
2. If a domain test needs a mock, the function isn't pure. Pull the impure part out as an
   argument.
3. Don't mock the ORM. Repositories are tested against a real database (integration), and
   everything above them gets a fake repository.
