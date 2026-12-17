import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { PrismaService } from '../src/database/prisma.service';
import { tenantStorage } from '../src/database/tenant-context';

const enabled = Boolean(process.env.DATABASE_URL && process.env.SEED_ADMIN_EMAIL);
const d = enabled ? describe : describe.skip;
const uid = () => Math.random().toString(36).slice(2, 10);

d('self-service signup (end to end, requires seeded PostgreSQL)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let prisma: PrismaService;
  const signup = (email: string, company: string) =>
    http.post('/signup').send({ companyName: company, country: 'eg', currency: 'egp', fullName: 'Owner One', email, password: 'a-long-password-1' });
  const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
  const accountBody = (code: string) => ({ code, nameAr: 'حساب اختبار', nameEn: 'Test account', type: 'EXPENSE', parentId: undefined });

  beforeAll(async () => {
    process.env.ORG_ACCESS_CACHE_MS = '0';
    process.env.RATE_LIMIT_AUTH_SIGNUP_IP = '1000';
    process.env.RATE_LIMIT_AUTH_SIGNUP_ACCOUNT = '1000';
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    http = request(app.getHttpServer());
    prisma = app.get(PrismaService);
  });
  afterAll(async () => { await app.close(); });

  it('two companies each get their own full chart of accounts with the same codes', async () => {
    const a = await signup(`a-${uid()}@signup.test`, 'Alpha Trading').expect(201);
    const b = await signup(`b-${uid()}@signup.test`, 'Beta Trading').expect(201);
    expect(a.body.accessToken).toBeTruthy();
    const listA = (await http.get('/accounting/accounts').set(bearer(a.body.accessToken)).expect(200)).body;
    const listB = (await http.get('/accounting/accounts').set(bearer(b.body.accessToken)).expect(200)).body;
    const itemsA = listA.items ?? listA, itemsB = listB.items ?? listB;
    expect(itemsA.length).toBeGreaterThan(20);
    expect(itemsA.length).toBe(itemsB.length);
    expect(itemsA.some((x: { code: string }) => x.code === '1101')).toBe(true);
    const idsA = new Set(itemsA.map((x: { id: string }) => x.id));
    expect(itemsB.every((x: { id: string }) => !idsA.has(x.id))).toBe(true);
  });

  it('refuses a duplicate email and still enforces unique codes inside one company', async () => {
    const email = `dup-${uid()}@signup.test`;
    const r = await signup(email, 'Gamma Co').expect(201);
    await signup(email, 'Gamma Again').expect(409);
    await http.post('/accounting/accounts').set(bearer(r.body.accessToken)).send(accountBody('1101')).expect(409);
  });

  it('the trial reports its days, goes read-only when it ends, and writes again once activated', async () => {
    const email = `trial-${uid()}@signup.test`;
    const r = await signup(email, 'Delta Co').expect(201);
    const token = r.body.accessToken;
    const status = (await http.get('/billing/status').set(bearer(token)).expect(200)).body;
    expect(status).toMatchObject({ plan: 'TRIAL', readOnly: false, daysLeft: 14 });
    await http.post('/accounting/accounts').set(bearer(token)).send(accountBody(`T${uid()}`.slice(0, 10))).expect(201);

    const user = await tenantStorage.run({ organizationId: null, bypass: true }, async () => prisma.user.findFirstOrThrow({ where: { email } }));
    await prisma.organization.update({ where: { id: user.organizationId! }, data: { trialEndsAt: new Date(Date.now() - 1000) } });

    const blocked = await http.post('/accounting/accounts').set(bearer(token)).send(accountBody(`U${uid()}`.slice(0, 10))).expect(402);
    expect(blocked.body.error.code).toBe('TRIAL_ENDED');
    await http.get('/accounting/accounts').set(bearer(token)).expect(200);
    expect((await http.get('/billing/status').set(bearer(token)).expect(200)).body.readOnly).toBe(true);

    await prisma.organization.update({ where: { id: user.organizationId! }, data: { plan: 'PAID' } });
    await http.post('/accounting/accounts').set(bearer(token)).send(accountBody(`V${uid()}`.slice(0, 10))).expect(201);
  });

  it('rejects a weak password and a malformed request', async () => {
    await http.post('/signup').send({ companyName: 'X', country: 'EG', currency: 'EGP', fullName: 'Y', email: 'bad', password: 'short' }).expect(400);
  });
});
