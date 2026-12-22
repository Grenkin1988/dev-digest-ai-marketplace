# Examples: before → after

The examples use an imaginary order system. Names and paths are illustrative.

## 1. Query in a route → repository + service

**Before** (the route queries the database, calls the payment provider and upserts rows):
```ts
app.get('/customers/:id/orders', { schema: { params: IdParams } }, async (req) => {
  const { tenantId } = await getContext(container, req);
  const [customer] = await container.db.select().from(t.customers)
    .where(and(eq(t.customers.tenantId, tenantId), eq(t.customers.id, req.params.id)));
  if (!customer) throw new NotFoundError('Customer not found');
  const payments = await container.payments();
  for (const charge of await payments.listCharges(customer.providerId)) {
    await container.db.insert(t.charges).values({ /* … */ }).onConflictDoUpdate(/* … */);
  }
  // … more SQL, totals, mapping
});
```

**After**:
```ts
// routes.ts — presentation
app.get('/customers/:id/orders', { schema: { params: IdParams } }, async (req) => {
  const { tenantId } = await getContext(app.container, req);
  return service.listForCustomer(tenantId, req.params.id);
});

// service.ts — application
async listForCustomer(tenantId: string, customerId: string): Promise<OrderSummary[]> {
  const customer = await this.deps.customers.getById(tenantId, customerId);
  if (!customer) throw new NotFoundError('Customer not found');
  const charges = await this.tryListCharges(customer);        // degrades when the provider is down
  if (charges) await this.deps.orders.upsertCharges(tenantId, customer.id, charges);
  const rows = await this.deps.orders.listForCustomer(tenantId, customer.id);
  const totals = await this.deps.totalsForOrders(rows.map((r) => r.id));
  return rows.map((r) => toOrderSummary(r, totals.get(r.id))); // pure helper
}

// repository.ts — infrastructure: upsertCharges / listForCustomer hold the Drizzle code
```

## 2. Service locator → narrow constructor deps

**Before**:
```ts
constructor(private container: Container) {
  this.repo = new OrderRepository(container.db);
}
// later: this.container.payments.charge(...), this.container.jobs.enqueue(...)
```

**After**:
```ts
export interface OrderServiceDeps {
  repo: OrderRepository;
  payments: PaymentGateway;
  jobs: Pick<JobRunner, 'enqueue'>;
}
export class OrderService {
  constructor(private deps: OrderServiceDeps) {}
}
// container.ts — composition root
const orderService = new OrderService({ repo: new OrderRepository(db), payments, jobs });
```
Tests now pass `{ repo: fakeRepo, payments: new FakePaymentGateway(), jobs: fakeJobs }`. No container and no database.

## 3. Pure domain with injected impurity

```ts
// pricing.ts — domain
export type RateLookup = (currency: string) => number;

export function orderTotal(lines: OrderLine[], rate: RateLookup): number {
  return lines.reduce((sum, l) => sum + l.quantity * l.unitPrice * rate(l.currency), 0);
}
```
The function takes a rate lookup instead of importing a rates client, so its test needs no mocks:
`orderTotal(lines, () => 1)`.

## 4. Thin route

```ts
app.post('/orders', { schema: { body: CreateOrder, response: { 201: Order } } }, async (req, reply) => {
  const { tenantId, userId } = await getContext(app.container, req);
  const order = await service.create(tenantId, userId, req.body);
  return reply.status(201).send(order);
});
```
Every handler has the same shape: context → one service call → status.

## 5. External library behind a facade

```ts
export interface DocumentSearch {
  search(tenantId: string, query: string): Promise<{ hits: DocumentHit[]; degraded: boolean }>;
}
```
Features code against this interface. The search engine, the tokenizer and the index format stay behind it, and
`degraded` lets callers fall back without `try/catch`.

## 6. Cross-module repository import → injected function

**Before**: `orders/routes.ts` has `import { totalsForOrders } from '../billing/repository/invoice.repo.js'`.

**After**: `OrderServiceDeps` declares `totalsForOrders: (ids: string[]) => Promise<Map<string, number>>`, and the
composition root wires it from the billing repository. The orders module never reaches into `billing/` internals.
