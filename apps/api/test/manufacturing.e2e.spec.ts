import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';

const enabled = Boolean(process.env.DATABASE_URL && process.env.SEED_ADMIN_EMAIL);
const d = enabled ? describe : describe.skip;
const today = new Date().toISOString().slice(0, 10);
const uid = () => Math.random().toString(36).slice(2, 10);

d('manufacturing to distribution (end to end, requires seeded PostgreSQL)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let prisma: PrismaClient;
  let token: string;
  let factory: string;
  let van: string;
  let soap: string;
  let perfume: string;
  let bottle: string;
  let finished: string;
  let bomId: string;
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const post = (path: string, body: object = {}) => http.post(path).set(auth()).send(body);
  const qty = async (warehouseId: string, productId: string) =>
    Number((await http.get(`/inventory/balances?warehouseId=${warehouseId}&productId=${productId}`).set(auth()).expect(200)).body.items[0]?.quantity ?? 0);
  const balance = async (code: string) => {
    const [r] = await prisma.$queryRaw<{ v: string }[]>`SELECT COALESCE(SUM(l."debit" - l."credit"), 0)::text AS v
      FROM "JournalLine" l JOIN "Account" a ON a."id" = l."accountId" JOIN "Organization" o ON o."id" = a."organizationId"
      WHERE a."code" = ${code} AND o."slug" = 'default'`;
    return Number(r.v);
  };
  const recipe = (over: object = {}) => ({
    name: 'Dish soap carton', productId: finished, outputQty: '1', wastePercent: '2', labourPerUnit: '18', overheadPerUnit: '12',
    lines: [{ productId: soap, quantity: '1.5' }, { productId: perfume, quantity: '0.1' }, { productId: bottle, quantity: '12', wholeUnits: true }],
    ...over,
  });
  const newOrder = async (plannedQty = '10', over: object = {}) =>
    (await post('/manufacturing/orders', { bomId, plannedQty, materialWarehouseId: factory, outputWarehouseId: factory, orderDate: today, ...over }).expect(201)).body;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    http = request(app.getHttpServer());
    prisma = new PrismaClient();
    token = (await http.post('/auth/login').send({ email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD }).expect(200)).body.accessToken;
    const s = uid();
    const unit = (await post('/units', { code: `U-${s}`, nameAr: 'وحدة', nameEn: 'Unit' }).expect(201)).body.id;
    const wh = async (code: string, type: string) => (await post('/warehouses', { code: `${code}-${s}`, nameAr: code, nameEn: code, type }).expect(201)).body.id;
    factory = await wh('FAC', 'MAIN');
    van = await wh('VAN', 'VEHICLE');
    const product = async (code: string, itemType: string) =>
      (await post('/products', { code: `${code}-${s}`, nameAr: code, nameEn: code, baseUnitId: unit, itemType, retailPrice: '360' }).expect(201)).body.id;
    soap = await product('SOAP', 'RAW_MATERIAL');
    perfume = await product('PERF', 'RAW_MATERIAL');
    bottle = await product('BOTL', 'RAW_MATERIAL');
    finished = await product('CARTON', 'FINISHED');
    await post('/inventory/opening-stock', {
      warehouseId: factory, date: today,
      lines: [{ productId: soap, quantity: '1000', unitCost: '90' }, { productId: perfume, quantity: '8', unitCost: '320' }, { productId: bottle, quantity: '5000', unitCost: '4' }],
    }).expect(201);
    bomId = (await post('/manufacturing/boms', recipe()).expect(201)).body.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  it('filters products by their role in the factory', async () => {
    const r = await http.get('/products?itemType=FINISHED&pageSize=100').set(auth()).expect(200);
    expect(r.body.items.length).toBeGreaterThan(0);
    expect(r.body.items.every((p: { itemType: string }) => p.itemType === 'FINISHED')).toBe(true);
  });

  it('rejects a recipe that uses the product itself or lists a material twice', async () => {
    await post('/manufacturing/boms', recipe({ lines: [{ productId: finished, quantity: '1' }] })).expect(400);
    await post('/manufacturing/boms', recipe({ lines: [{ productId: soap, quantity: '1' }, { productId: soap, quantity: '2' }] })).expect(400);
  });

  it('will not start while a material is short, and changes nothing', async () => {
    const order = await newOrder('100');
    const line = order.lines.find((l: { productId: string }) => l.productId === perfume);
    expect(line).toMatchObject({ requiredQty: '10.2', shortage: '2.2000' });
    const wip = await balance('181');
    await post(`/manufacturing/orders/${order.id}/issue`, { date: today }).expect(400);
    expect(await qty(factory, soap)).toBe(1000);
    expect(await balance('181')).toBe(wip);
    expect((await http.get(`/manufacturing/orders/${order.id}`).set(auth())).body.status).toBe('DRAFT');
    await post(`/manufacturing/orders/${order.id}/cancel`, { reason: 'short of perfume' }).expect(201);
  });

  it('runs materials -> cost -> finished goods -> vehicle with matching stock and journals', async () => {
    const [inv0, wip0, lab0, ovh0] = [await balance('13'), await balance('181'), await balance('631'), await balance('632')];
    const order = await newOrder('10');
    const url = `/manufacturing/orders/${order.id}`;
    await post(`${url}/complete`, { goodQty: '1', date: today }).expect(409);

    // 15.3 kg x 90 + 1.02 kg x 320 + 123 bottles (122.4 rounded up) x 4 = 2195.40
    const issued = (await post(`${url}/issue`, { date: today }).expect(201)).body;
    expect(issued).toMatchObject({ status: 'IN_PROGRESS', materialCost: '2195.4' });
    expect(await qty(factory, bottle)).toBe(5000 - 123);
    expect((await balance('181')) - wip0).toBeCloseTo(2195.4, 2);

    const key = `cost-${uid()}-${uid()}`;
    await post(`${url}/costs`, { kind: 'LABOUR', amount: '180', date: today, idempotencyKey: key }).expect(201);
    await post(`${url}/costs`, { kind: 'LABOUR', amount: '180', date: today, idempotencyKey: key }).expect(201); // retry
    await post(`${url}/costs`, { kind: 'OVERHEAD', amount: '120', date: today }).expect(201);

    const done = (await post(`${url}/complete`, { goodQty: '9', date: today, batchNo: 'B-1' }).expect(201)).body;
    expect(done).toMatchObject({ status: 'COMPLETED', labourCost: '180', overheadCost: '120', goodQty: '9', unitCost: '277.2667' });
    expect(done.journal).toHaveLength(4);
    expect(await qty(factory, finished)).toBe(9);
    expect((await balance('181')) - wip0).toBeCloseTo(0, 2);
    expect((await balance('13')) - inv0).toBeCloseTo(300, 2); // the materials came back as goods, plus labour and overhead
    expect((await balance('631')) - lab0).toBeCloseTo(-180, 2);
    expect((await balance('632')) - ovh0).toBeCloseTo(-120, 2);
    await post(`${url}/complete`, { goodQty: '9', date: today }).expect(409);

    // Distribution: the existing transfer loads the vehicle at the production cost.
    const van0 = await balance('1402');
    await post('/inventory/transfers', { fromWarehouseId: factory, toWarehouseId: van, date: today, lines: [{ productId: finished, quantity: '6' }] }).expect(201);
    expect(await qty(van, finished)).toBe(6);
    expect((await balance('1402')) - van0).toBeCloseTo(6 * 277.2667, 1);

    // Goods already left: cancelling is refused and nothing changes.
    await post(`${url}/cancel`, { reason: 'too late' }).expect(400);
    expect((await http.get(url).set(auth())).body.status).toBe('COMPLETED');
    expect(await qty(factory, finished)).toBe(3);

    const report = (await http.get(`/manufacturing/report?from=${today}&to=${today}`).set(auth()).expect(200)).body;
    const row = report.rows.find((r: { product: { id: string } }) => r.product.id === finished);
    expect(row).toMatchObject({ orders: 1, yieldPercent: '90.0', totalCost: '2495.40', unitCost: '277.27' });
  });

  it('cancelling a completed order restores stock, average cost and every account', async () => {
    const accounts = ['13', '181', '631', '632'];
    const before = await Promise.all(accounts.map(balance));
    const soapBefore = await qty(factory, soap);
    const avgBefore = Number((await prisma.product.findUniqueOrThrow({ where: { id: finished } })).avgCost);
    const order = await newOrder('5');
    const url = `/manufacturing/orders/${order.id}`;
    await post(`${url}/issue`, { date: today, lines: [{ productId: soap, quantity: '20' }] }).expect(201);
    expect(await qty(factory, soap)).toBe(soapBefore - 20);
    await post(`${url}/costs`, { kind: 'LABOUR', amount: '90', date: today }).expect(201);
    await post(`${url}/complete`, { goodQty: '5', date: today }).expect(201);
    await post(`${url}/cancel`, { reason: 'wrong product' }).expect(201);
    expect(await qty(factory, soap)).toBe(soapBefore);
    expect(await qty(factory, finished)).toBe(3);
    const after = await Promise.all(accounts.map(balance));
    after.forEach((v, i) => expect(v).toBeCloseTo(before[i], 2));
    expect(Number((await prisma.product.findUniqueOrThrow({ where: { id: finished } })).avgCost)).toBeCloseTo(avgBefore, 2);
    await post(`${url}/cancel`, { reason: 'again' }).expect(409);
  });

  it('moves stock once when two people issue the same order together', async () => {
    const before = await qty(factory, soap);
    const order = await newOrder('2');
    const codes = (await Promise.all([1, 2].map(() => post(`/manufacturing/orders/${order.id}/issue`, { date: today })))).map((r) => r.status).sort();
    expect(codes).toEqual([201, 409]);
    expect(await qty(factory, soap)).toBeCloseTo(before - 3.06, 4);
  });

  it('keeps the order quantities when the recipe is edited later', async () => {
    const order = await newOrder('1');
    await http.put(`/manufacturing/boms/${bomId}`).set(auth()).send(recipe({ lines: [{ productId: soap, quantity: '9' }] })).expect(200);
    const again = (await http.get(`/manufacturing/orders/${order.id}`).set(auth()).expect(200)).body;
    expect(again.lines).toHaveLength(3);
    expect(again.lines.find((l: { productId: string }) => l.productId === soap).requiredQty).toBe('1.53');
    await http.put(`/manufacturing/boms/${bomId}`).set(auth()).send(recipe()).expect(200);
  });

  it('refuses vehicle warehouses and is idempotent on create', async () => {
    await post('/manufacturing/orders', { bomId, plannedQty: '1', materialWarehouseId: factory, outputWarehouseId: van, orderDate: today }).expect(400);
    const idempotencyKey = `order-${uid()}-${uid()}`;
    expect((await newOrder('1', { idempotencyKey })).id).toBe((await newOrder('1', { idempotencyKey })).id);
  });

  it('is invisible to another organization and closed to roles without the permission', async () => {
    const order = await newOrder('1');
    const s = uid();
    const org = await prisma.organization.create({ data: { name: `MFG ${s}`, slug: `mfg-${s}`, plan: 'FREE', status: 'ACTIVE' } });
    const role = await prisma.role.findUniqueOrThrow({ where: { code: 'SYSTEM_ADMIN' } });
    const password = 'Mfg-Isolation-Password-1';
    const email = `mfg-${s}@test.local`;
    const user = await prisma.user.create({ data: { email, fullName: 'Other org', passwordHash: await bcrypt.hash(password, 10), organizationId: org.id } });
    await prisma.userRole.create({ data: { userId: user.id, roleId: role.id } });
    const login = async (e: string) => ({ Authorization: `Bearer ${(await http.post('/auth/login').send({ email: e, password }).expect(200)).body.accessToken}` });
    const other = await login(email);
    await http.get(`/manufacturing/orders/${order.id}`).set(other).expect(404);
    await http.post(`/manufacturing/orders/${order.id}/issue`).set(other).send({ date: today }).expect(404);
    await http.get(`/manufacturing/boms/${bomId}`).set(other).expect(404);
    expect((await http.get('/manufacturing/orders').set(other).expect(200)).body.total).toBe(0);

    const rep = `mfg-rep-${s}@test.local`;
    await post('/users', { email: rep, fullName: 'Rep', password, roleCodes: ['REPRESENTATIVE'] }).expect(201);
    await http.get('/manufacturing/orders').set(await login(rep)).expect(403);
  });
});
