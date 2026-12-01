import { randomUUID } from 'crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';

const enabled = Boolean(process.env.DATABASE_URL && process.env.SEED_ADMIN_EMAIL);
const d = enabled ? describe : describe.skip;
const today = new Date().toISOString().slice(0, 10);
const uid = () => Math.random().toString(36).slice(2, 10);

d('branch isolation for sales invoices (requires seeded PostgreSQL)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let adminToken: string;
  let managerToken: string;
  let whA: string;
  let whB: string;
  let productId: string;
  let customerId: string;
  let invoiceA: string;
  let invoiceB: string;
  const admin = () => ({ Authorization: `Bearer ${adminToken}` });
  const manager = () => ({ Authorization: `Bearer ${managerToken}` });
  const sale = (warehouseId: string) => ({
    idempotencyKey: `bs-${randomUUID()}`,
    invoiceDate: today,
    warehouseId,
    paymentKind: 'CREDIT',
    customerId,
    lines: [{ productId, quantity: '1' }],
  });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    http = request(app.getHttpServer());
    adminToken = (await http.post('/auth/login').send({ email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD }).expect(200)).body.accessToken;

    const s = uid();
    const branchA = (await http.post('/branches').set(admin()).send({ code: `A-${s}`, nameAr: 'فرع أ', nameEn: 'Branch A' }).expect(201)).body.id;
    const branchB = (await http.post('/branches').set(admin()).send({ code: `B-${s}`, nameAr: 'فرع ب', nameEn: 'Branch B' }).expect(201)).body.id;
    whA = (await http.post('/warehouses').set(admin()).send({ code: `WA-${s}`, nameAr: 'مخزن أ', nameEn: 'Store A', type: 'MAIN', branchId: branchA }).expect(201)).body.id;
    whB = (await http.post('/warehouses').set(admin()).send({ code: `WB-${s}`, nameAr: 'مخزن ب', nameEn: 'Store B', type: 'MAIN', branchId: branchB }).expect(201)).body.id;
    const unitId = (await http.post('/units').set(admin()).send({ code: `U-${s}`, nameAr: 'قطعة', nameEn: 'Piece' }).expect(201)).body.id;
    productId = (await http.post('/products').set(admin()).send({ code: `P-${s}`, nameAr: 'صنف', nameEn: 'Item', baseUnitId: unitId, retailPrice: '20', wholesalePrice: '15' }).expect(201)).body.id;
    const supplierId = (await http.post('/suppliers').set(admin()).send({ code: `S-${s}`, nameAr: 'مورد' }).expect(201)).body.id;
    for (const warehouseId of [whA, whB]) {
      await http.post('/purchases/invoices').set(admin()).send({ idempotencyKey: `pur-${randomUUID()}`, invoiceDate: today, supplierId, warehouseId, paymentKind: 'CREDIT', lines: [{ productId, quantity: '50', unitPrice: '10' }] }).expect(201);
    }
    customerId = (await http.post('/customers').set(admin()).send({ code: `C-${s}`, nameAr: 'عميل', nameEn: 'Customer', creditLimit: '10000' }).expect(201)).body.id;
    invoiceA = (await http.post('/sales/invoices').set(admin()).send(sale(whA)).expect(201)).body.id;
    invoiceB = (await http.post('/sales/invoices').set(admin()).send(sale(whB)).expect(201)).body.id;
    expect((await http.get(`/sales/invoices/${invoiceA}`).set(admin()).expect(200)).body.branchId).toBe(branchA);
    expect((await http.get(`/sales/invoices/${invoiceB}`).set(admin()).expect(200)).body.branchId).toBe(branchB);

    const email = `mgr-${s}@example.com`;
    const password = 'Test12345!';
    await http.post('/users').set(admin()).send({ email, fullName: 'Branch A Manager', password, roleCodes: ['SALES_MANAGER'], branchId: branchA }).expect(201);
    managerToken = (await http.post('/auth/login').send({ email, password }).expect(200)).body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('lists only invoices of the caller branch', async () => {
    const res = await http.get('/sales/invoices?pageSize=100').set(manager()).expect(200);
    const ids = res.body.items.map((i: { id: string }) => i.id);
    expect(ids).toContain(invoiceA);
    expect(ids).not.toContain(invoiceB);
  });

  it('reads an own-branch invoice but gets 404 for another branch invoice', async () => {
    await http.get(`/sales/invoices/${invoiceA}`).set(manager()).expect(200);
    await http.get(`/sales/invoices/${invoiceB}`).set(manager()).expect(404);
  });

  it('cannot cancel another branch invoice, and it stays posted', async () => {
    await http.post(`/sales/invoices/${invoiceB}/cancel`).set(manager()).send({ reason: 'cross-branch attempt' }).expect(404);
    const still = await http.get(`/sales/invoices/${invoiceB}`).set(admin()).expect(200);
    expect(still.body.status).toBe('POSTED');
  });

  it('cannot create an invoice from another branch warehouse, but can from its own', async () => {
    await http.post('/sales/invoices').set(manager()).send(sale(whB)).expect(400);
    await http.post('/sales/invoices').set(manager()).send(sale(whA)).expect(201);
  });

  it('unscoped administrator still sees both branches', async () => {
    const res = await http.get('/sales/invoices?pageSize=100').set(admin()).expect(200);
    const ids = res.body.items.map((i: { id: string }) => i.id);
    expect(ids).toEqual(expect.arrayContaining([invoiceA, invoiceB]));
  });
});
