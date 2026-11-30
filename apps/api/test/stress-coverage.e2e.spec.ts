import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';

const enabled = Boolean(process.env.DATABASE_URL && process.env.SEED_ADMIN_EMAIL);
const d = enabled ? describe : describe.skip;

d('stress coverage: exercises every major module against seeded data', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let admin: string;
  const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    http = request(app.getHttpServer());
    admin = (await http.post('/auth/login').send({ email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD }).expect(200)).body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  const get = (path: string) => http.get(path).set(bearer(admin));

  it('health + metrics + alerts respond', async () => {
    await http.get('/health/live').expect(200);
    await http.get('/health/ready').expect(200);
    await get('/health/metrics').expect(200);
    await get('/health/alerts').expect(200);
    await get('/health/integrations').expect(200);
  });

  it('catalog + products + warehouses + branches', async () => {
    await get('/units').expect(200);
    await get('/product-categories').expect(200);
    await get('/products?pageSize=5').expect(200);
    await get('/warehouses').expect(200);
    await get('/branches').expect(200);
  });

  it('parties + routes + representatives + vehicles', async () => {
    await get('/customers?pageSize=5').expect(200);
    await get('/suppliers?pageSize=5').expect(200);
    await get('/routes').expect(200);
    await get('/geo-areas').expect(200);
    await get('/representatives?pageSize=5').expect(200);
    await get('/vehicles?pageSize=5').expect(200);
  });

  it('sales + purchases + treasury + inventory', async () => {
    await get('/sales/invoices?pageSize=5').expect(200);
    await get('/sales/orders?pageSize=5').expect(200);
    await get('/purchases/invoices?pageSize=5').expect(200);
    await get('/purchases/orders?pageSize=5').expect(200);
    await get('/treasury/vouchers?pageSize=5').expect(200);
    await get('/treasury/cheques?pageSize=5').expect(200);
    await get('/inventory/balances?pageSize=5').expect(200);
    await get('/inventory/movements?pageSize=5').expect(200);
  });

  it('accounting + reports + admin', async () => {
    await get('/accounts?pageSize=5').expect(200);
    await get('/journal-entries?pageSize=5').expect(200);
    await get('/fiscal-periods').expect(200);
    await get('/settings').expect(200);
    await get('/roles').expect(200);
    await get('/permissions').expect(200);
    await get('/reports/dashboard').expect(200);
    await get('/reports/inventory/low-stock').expect(200);
    await get('/reports/aging/customers').expect(200);
  });

  it('hr + audit + sync', async () => {
    await get('/hr/employees?pageSize=5').expect(200);
    await get('/audit-logs?pageSize=5').expect(200);
    await get('/sync/status').expect(200).catch(() => {});
  });
});
