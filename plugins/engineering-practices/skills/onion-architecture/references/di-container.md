# DI: the composition root

A hand-written container (`src/container.ts` in the example layout) is a full composition root ("Pure DI"). It holds config,
the database client, the job runner, lazily built adapters and the services, and accepts overrides for tests. A DI
library works too; the rules are the same.

## Rules

1. **Only the composition root calls `new` on infrastructure.** That means the container, or
   a module plugin's setup line that builds its service from container parts. Seemann:
   compose the object graph in one place, and "only applications should have Composition Roots".
2. **Services use constructor injection of narrow dependencies**:
   ```ts
   export interface NotificationServiceDeps {
     repo: NotificationRepository;        // or a NotificationStore port from ports.ts
     mailer: () => Promise<Mailer>;       // shared port, resolved lazily
     jobs: Pick<JobRunner, 'enqueue'>;
   }
   export class NotificationService {
     constructor(private deps: NotificationServiceDeps) {}
   }
   // composition root
   const notificationService = new NotificationService({
     repo: new NotificationRepository(db),
     mailer: () => container.mailer(),    // async getter: resolves the credentials lazily
     jobs,
   });
   ```
   A service that takes the whole container is a **service locator**: its dependencies are
   hidden, and missing ones surface at run time rather than compile time (Seemann, "Service
   Locator is an Anti-Pattern"). Bogard's counterpoint (locators are fine inside framework
   plumbing) doesn't apply to application services.
3. **Lazy getters are for adapters that need secrets or are expensive to create.** Give every new adapter
   an override for tests.
4. **Cross-module data** is wired by the composition root. Never deep-import another module's repository
   from a service or route. When a service needs another module's data, inject a function
   (`totalsForOrders`) rather than the repository type.
5. **Build every service once**, from a narrow `XServiceDeps` interface declared next to the service. Routes,
   job handlers and boot code share that instance and never `new` a service. Tests construct the service directly with
   fakes for those deps.
