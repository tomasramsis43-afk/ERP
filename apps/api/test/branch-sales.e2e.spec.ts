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

d('branch isolation for sales, purchases and inventory (requires seeded PostgreSQL)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let adminToken: string;
  let managerToken: string;
  let managerBToken: string;
  let accountA: string;
  let accountB: string;
  let voucherA: string;
  let voucherB: string;
  let chequeA: string;
  let chequeAKey: string;
  let whA: string;
  let whB: string;
  let productId: string;
  let customerId: string;
  let invoiceA: string;
  let invoiceB: string;
  let purchaseA: string;
  let purchaseB: string;
  let supplierId: string;
  const admin = () => ({ Authorization: `Bearer ${adminToken}` });
  const manager = () => ({ Authorization: `Bearer ${managerToken}` });
  const managerB = () => ({ Authorization: `Bearer ${managerBToken}` });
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
    supplierId = (await http.post('/suppliers').set(admin()).send({ code: `S-${s}`, nameAr: 'مورد' }).expect(201)).body.id;
    purchaseA = (await http.post('/purchases/invoices').set(admin()).send({ idempotencyKey: `pur-${randomUUID()}`, invoiceDate: today, supplierId, warehouseId: whA, paymentKind: 'CREDIT', lines: [{ productId, quantity: '50', unitPrice: '10' }] }).expect(201)).body.id;
    purchaseB = (await http.post('/purchases/invoices').set(admin()).send({ idempotencyKey: `pur-${randomUUID()}`, invoiceDate: today, supplierId, warehouseId: whB, paymentKind: 'CREDIT', lines: [{ productId, quantity: '50', unitPrice: '10' }] }).expect(201)).body.id;
    customerId = (await http.post('/customers').set(admin()).send({ code: `C-${s}`, nameAr: 'عميل', nameEn: 'Customer', creditLimit: '10000' }).expect(201)).body.id;
    invoiceA = (await http.post('/sales/invoices').set(admin()).send(sale(whA)).expect(201)).body.id;
    invoiceB = (await http.post('/sales/invoices').set(admin()).send(sale(whB)).expect(201)).body.id;
    expect((await http.get(`/sales/invoices/${invoiceA}`).set(admin()).expect(200)).body.branchId).toBe(branchA);
    expect((await http.get(`/sales/invoices/${invoiceB}`).set(admin()).expect(200)).body.branchId).toBe(branchB);

    const email = `mgr-${s}@example.com`;
    const password = 'Test12345!';
    await http.post('/users').set(admin()).send({ email, fullName: 'Branch A Manager', password, roleCodes: ['SALES_MANAGER', 'PURCHASING_MANAGER', 'WAREHOUSE_KEEPER', 'ACCOUNTANT'], branchId: branchA }).expect(201);
    managerToken = (await http.post('/auth/login').send({ email, password }).expect(200)).body.accessToken;

    const emailB = `mgrb-${s}@example.com`;
    await http.post('/users').set(admin()).send({ email: emailB, fullName: 'Branch B Manager', password, roleCodes: ['ACCOUNTANT'], branchId: branchB }).expect(201);
    managerBToken = (await http.post('/auth/login').send({ email: emailB, password }).expect(200)).body.accessToken;

    accountA = (await http.post('/financial-accounts').set(manager()).send({ code: `CA-${s}`, kind: 'CASHBOX', nameAr: 'خزنة أ', nameEn: 'Cash A' }).expect(201)).body.id;
    accountB = (await http.post('/financial-accounts').set(managerB()).send({ code: `CB-${s}`, kind: 'CASHBOX', nameAr: 'خزنة ب', nameEn: 'Cash B' }).expect(201)).body.id;
    voucherA = (await http.post('/treasury/vouchers').set(manager()).send({ idempotencyKey: `va-${randomUUID()}`, date: today, description: 'Branch A receipt', type: 'RECEIPT', amount: '5', financialAccountId: accountA, partyType: 'CUSTOMER', partyId: customerId }).expect(201)).body.id;
    voucherB = (await http.post('/treasury/vouchers').set(managerB()).send({ idempotencyKey: `vb-${randomUUID()}`, date: today, description: 'Branch B receipt', type: 'RECEIPT', amount: '5', financialAccountId: accountB, partyType: 'CUSTOMER', partyId: customerId }).expect(201)).body.id;
    chequeAKey = `ch-${randomUUID()}`;
    chequeA = (await http.post('/treasury/cheques/incoming').set(manager()).send({ idempotencyKey: chequeAKey, chequeNumber: `CH-${s}`, bankName: 'Test Bank', receivedDate: today, dueDate: today, amount: '10', customerId }).expect(201)).body.id;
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

  it('purchase invoices are listed and read only inside the caller branch', async () => {
    const res = await http.get('/purchases/invoices?pageSize=100').set(manager()).expect(200);
    const ids = res.body.items.map((i: { id: string }) => i.id);
    expect(ids).toContain(purchaseA);
    expect(ids).not.toContain(purchaseB);
    expect((await http.get(`/purchases/invoices/${purchaseA}`).set(manager()).expect(200)).body.branchId).toBeDefined();
    await http.get(`/purchases/invoices/${purchaseB}`).set(manager()).expect(404);
  });

  it('cannot cancel or create purchase invoices for another branch', async () => {
    await http.post(`/purchases/invoices/${purchaseB}/cancel`).set(manager()).send({ reason: 'cross-branch attempt' }).expect(404);
    await http.post('/purchases/invoices').set(manager()).send({ idempotencyKey: `pur-${randomUUID()}`, invoiceDate: today, supplierId, warehouseId: whB, paymentKind: 'CREDIT', lines: [{ productId, quantity: '1', unitPrice: '10' }] }).expect(404);
    expect((await http.get(`/purchases/invoices/${purchaseB}`).set(admin()).expect(200)).body.status).toBe('POSTED');
  });

  it('stock movement history and transfers cannot cross the caller branch', async () => {
    const res = await http.get(`/inventory/movements?warehouseId=${whB}&pageSize=100`).set(manager()).expect(200);
    expect(res.body.items).toHaveLength(0);
    await http.post('/inventory/transfers').set(manager()).send({ date: today, fromWarehouseId: whA, toWarehouseId: whB, lines: [{ productId, quantity: '1' }] }).expect(400);
  });

  it('financial accounts and vouchers are isolated by branch', async () => {
    const accounts = await http.get('/financial-accounts').set(manager()).expect(200);
    const accountIds = accounts.body.map((x: { id: string }) => x.id);
    expect(accountIds).toContain(accountA);
    expect(accountIds).not.toContain(accountB);
    await http.get(`/financial-accounts/${accountB}`).set(manager()).expect(404);
    await http.get(`/financial-accounts/${accountB}/statement`).set(manager()).expect(404);

    const vouchers = await http.get('/treasury/vouchers?pageSize=100').set(manager()).expect(200);
    const voucherIds = vouchers.body.items.map((x: { id: string }) => x.id);
    expect(voucherIds).toContain(voucherA);
    expect(voucherIds).not.toContain(voucherB);
    await http.get(`/treasury/vouchers/${voucherB}`).set(manager()).expect(404);
  });

  it('cheques are listed and idempotent replays only within the owning branch', async () => {
    const own = await http.get('/treasury/cheques?pageSize=100').set(manager()).expect(200);
    expect(own.body.items.map((x: { id: string }) => x.id)).toContain(chequeA);
    const other = await http.get('/treasury/cheques?pageSize=100').set(managerB()).expect(200);
    expect(other.body.items.map((x: { id: string }) => x.id)).not.toContain(chequeA);
    await http.post('/treasury/cheques/incoming').set(managerB()).send({ idempotencyKey: chequeAKey, chequeNumber: 'CROSS-REPLAY', bankName: 'Test Bank', receivedDate: today, dueDate: today, amount: '10', customerId }).expect(404);
  });

  it('unscoped administrator still sees both branches', async () => {
    const res = await http.get('/sales/invoices?pageSize=100').set(admin()).expect(200);
    const ids = res.body.items.map((i: { id: string }) => i.id);
    expect(ids).toEqual(expect.arrayContaining([invoiceA, invoiceB]));
  });
});
