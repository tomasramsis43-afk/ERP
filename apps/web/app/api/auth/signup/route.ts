import { NextResponse } from 'next/server';
import { API_URL, TokenPair, storeTokens } from '@/lib/session';

const FORWARDED_FOR = 'x-forwarded-for';

/** Self-service signup: creates the company, then signs the new owner straight in. */
export async function POST(req: Request) {
  const forwardedFor = req.headers.get(FORWARDED_FOR);
  const body = await req.json().catch(() => null);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(forwardedFor ? { 'X-Forwarded-For': forwardedFor } : {}),
      },
      body: JSON.stringify({
        companyName: body?.companyName,
        country: body?.country,
        currency: body?.currency,
        fullName: body?.fullName,
        email: body?.email,
        password: body?.password,
      }),
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json(
      { message: 'الخادم غير متاح أو قيد التشغيل، حاول مرة أخرى بعد لحظات / API server is starting up or unreachable' },
      { status: 503 },
    );
  }
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    const raw = err?.error?.message ?? err?.message;
    const message = Array.isArray(raw) ? raw.join(', ') : raw;
    return NextResponse.json({ message: message ?? 'Signup failed' }, { status: res.status === 429 ? 429 : res.status === 409 ? 409 : 400 });
  }
  await storeTokens((await res.json()) as TokenPair);
  return NextResponse.json({ ok: true });
}
