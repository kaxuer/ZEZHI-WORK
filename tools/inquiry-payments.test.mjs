import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

const catalog = [
  { id: 'earring-001', name_en: 'Serpenti Seduttori', name_zh: '鎏光蛇影耳环', price: 60800 },
  { id: 'necklace-001', name_en: 'Top-grade conch pearl', name_zh: '18克拉孔克珠', price: 198000 },
  { id: 'bracelet-001', name_en: 'Gold Bracelet', name_zh: '饕鬄纹黄金手镯', price: 'negotiated price' }
];

async function loadCore() {
  return import('../js/inquiry-core.mjs');
}

test('product page selection opens a collector request with the piece attached', async () => {
  const { readInquirySelection, pieceInquiryActions } = await loadCore();
  const selection = readInquirySelection('?intent=viewing&piece=earring-001', ['necklace-001']);
  assert.equal(selection.intent, 'viewing');
  assert.deepEqual(selection.pieceIds, ['earring-001', 'necklace-001']);
  assert.equal(readInquirySelection('?intent=nope', []).intent, 'inquiry');
  assert.deepEqual(pieceInquiryActions(catalog[0]), { inquiry: true, viewing: true, deposit: true });
  assert.equal(pieceInquiryActions(catalog[2]).deposit, false);
});

test('holding deposit is 10 percent of the listed USD price and refuses unpriced pieces', async () => {
  const { quoteDeposit, resolvePieces } = await loadCore();
  const priced = resolvePieces(catalog, ['earring-001', 'necklace-001']);
  const quote = quoteDeposit(priced);
  assert.equal(quote.ok, true);
  assert.equal(quote.currency, 'usd');
  assert.equal(quote.lines[0].amountCents, 608000);
  assert.equal(quote.lines[1].amountCents, 1980000);
  assert.equal(quote.amountCents, 2588000);

  const mixed = quoteDeposit(resolvePieces(catalog, ['earring-001', 'bracelet-001']));
  assert.equal(mixed.ok, false);
  assert.equal(mixed.error, 'price_upon_request');
  assert.deepEqual(mixed.pieceIds, ['bracelet-001']);
});

test('inquiry validation covers viewing and deposit requests', async () => {
  const { buildInquiry, resolvePieces } = await loadCore();
  const piece = resolvePieces(catalog, ['earring-001']);
  const missing = buildInquiry({ name: '', email: 'nope', intent: 'inquiry', pieces: [], message: '' });
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.includes('name'));
  assert.ok(missing.errors.includes('email'));
  assert.ok(missing.errors.includes('message'));

  const viewing = buildInquiry({
    name: 'Elena Voss',
    email: 'elena@example.com',
    intent: 'viewing',
    pieces: piece,
    viewingFormat: 'video',
    viewingWindow: 'Tuesday afternoon',
    timezone: 'America/New_York',
    message: 'I would like to see the piece.'
  });
  assert.equal(viewing.ok, true);
  assert.equal(viewing.inquiry.intent, 'viewing');
  assert.match(viewing.inquiry.reference, /^[0-9a-f-]{36}$/);

  const deposit = buildInquiry({
    name: 'Elena Voss',
    email: 'elena@example.com',
    intent: 'deposit',
    pieces: piece,
    channel: 'stripe',
    message: ''
  });
  assert.equal(deposit.ok, true);
  assert.equal(deposit.inquiry.quote.amountCents, 608000);
  const text = deposit.inquiry.messageText;
  assert.match(text, /earring-001/);
  assert.match(text, /6080\.00/);
  assert.doesNotMatch(text, /paid/i);
  assert.doesNotMatch(text, /gift/i);
});

test('server recomputes the deposit from the catalog instead of the submitted price', async () => {
  const { processInquiry } = await loadCore();
  const result = await processInquiry({
    name: 'Elena Voss',
    email: 'elena@example.com',
    intent: 'deposit',
    channel: 'usdt',
    pieces: [{ id: 'earring-001', price: 1 }],
    message: 'Holding deposit for the earring.'
  }, {
    catalog,
    env: { INQUIRY_DELIVERY: 'dry-run', USDT_NETWORK: 'TRC20', USDT_RECEIVE_ADDRESS: 'T111111111111111111111111111111111' },
    fetchImpl: async () => { throw new Error('network should stay unused in dry-run'); },
    origin: 'http://127.0.0.1:4173'
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.ok, true);
  assert.equal(result.body.payment.paid, false);
  assert.equal(result.body.payment.status, 'awaiting_transfer');
  assert.equal(result.body.payment.amount, '6080.00');
  assert.equal(result.body.delivery.mode, 'dry-run');
  assert.equal(result.body.delivery.delivered, false);
});

test('Stripe test checkout is created only with a test secret and never reports itself paid', async () => {
  const { createStripeDepositSession, retrieveStripeSession, processInquiry } = await loadCore();
  const inquiry = {
    reference: '11111111-1111-4111-8111-111111111111',
    email: 'elena@example.com',
    quote: {
      ok: true,
      amountCents: 608000,
      lines: [{ id: 'earring-001', name: 'Serpenti Seduttori', amountCents: 608000 }]
    }
  };

  const blocked = await createStripeDepositSession({
    env: {},
    fetchImpl: async () => { throw new Error('should not call Stripe'); },
    inquiry,
    origin: 'https://zezhi.work'
  });
  assert.equal(blocked.status, 'blocked');
  assert.deepEqual(blocked.missing, ['STRIPE_SECRET_KEY']);
  assert.equal(blocked.paid, false);

  const live = await createStripeDepositSession({
    env: { STRIPE_SECRET_KEY: 'sk_live_example' },
    fetchImpl: async () => { throw new Error('should not call Stripe'); },
    inquiry,
    origin: 'https://zezhi.work'
  });
  assert.equal(live.status, 'blocked');
  assert.equal(live.paid, false);
  assert.match(live.missing.join(' '), /sk_test_/);

  let seen;
  const started = await createStripeDepositSession({
    env: { STRIPE_SECRET_KEY: 'sk_test_123', STRIPE_API_BASE: 'https://stripe.test' },
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return new Response(JSON.stringify({ id: 'cs_test_abc', url: 'https://checkout.stripe.com/c/pay/cs_test_abc' }), { status: 200 });
    },
    inquiry,
    origin: 'https://zezhi.work'
  });
  assert.equal(started.status, 'redirect');
  assert.equal(started.paid, false);
  assert.equal(started.url, 'https://checkout.stripe.com/c/pay/cs_test_abc');
  assert.equal(seen.url, 'https://stripe.test/v1/checkout/sessions');
  assert.equal(seen.options.headers.Authorization, 'Bearer sk_test_123');
  const stripeBody = decodeURIComponent(seen.options.body.toString());
  assert.match(stripeBody, /\[unit_amount\]=608000/);
  assert.match(stripeBody, /success_url=https:\/\/zezhi\.work\/payment\/complete\?session_id=\{CHECKOUT_SESSION_ID\}/);

  const suspicious = await createStripeDepositSession({
    env: { STRIPE_SECRET_KEY: 'sk_test_123' },
    fetchImpl: async () => new Response(JSON.stringify({ id: 'cs_test_abc', url: 'https://evil.example/phish' }), { status: 200 }),
    inquiry,
    origin: 'https://zezhi.work'
  });
  assert.equal(suspicious.status, 'error');
  assert.equal(suspicious.paid, false);

  const paid = await retrieveStripeSession({
    env: { STRIPE_SECRET_KEY: 'sk_test_123', STRIPE_API_BASE: 'https://stripe.test' },
    fetchImpl: async () => new Response(JSON.stringify({
      id: 'cs_test_abc',
      payment_status: 'paid',
      amount_total: 608000,
      currency: 'usd',
      client_reference_id: inquiry.reference
    }), { status: 200 }),
    sessionId: 'cs_test_abc'
  });
  assert.equal(paid.status, 'paid');
  assert.equal(paid.paid, true);
  assert.equal(paid.amountCents, 608000);

  const unpaid = await retrieveStripeSession({
    env: { STRIPE_SECRET_KEY: 'sk_test_123' },
    fetchImpl: async () => new Response(JSON.stringify({ id: 'cs_test_abc', payment_status: 'unpaid' }), { status: 200 }),
    sessionId: 'cs_test_abc'
  });
  assert.equal(unpaid.status, 'unpaid');
  assert.equal(unpaid.paid, false);

  const missingKey = await retrieveStripeSession({
    env: {},
    fetchImpl: async () => { throw new Error('should not call Stripe'); },
    sessionId: 'cs_test_abc'
  });
  assert.deepEqual(missingKey.missing, ['STRIPE_SECRET_KEY']);

  const whole = await processInquiry({
    name: 'Elena Voss',
    email: 'elena@example.com',
    intent: 'deposit',
    channel: 'stripe',
    pieces: [{ id: 'earring-001' }],
    message: ''
  }, {
    catalog,
    env: {},
    fetchImpl: async () => { throw new Error('should not call Stripe'); },
    origin: 'https://zezhi.work'
  });
  assert.equal(whole.body.payment.status, 'blocked');
  assert.equal(whole.body.payment.paid, false);
  assert.equal(whole.body.delivery.missing.includes('WEB3FORMS_ACCESS_KEY'), true);
});

test('Stripe webhook confirms a deposit only after a verified paid event', async () => {
  const { verifyStripeWebhook, interpretStripeEvent } = await loadCore();
  const secret = 'whsec_test_secret';
  const event = {
    type: 'checkout.session.completed',
    data: { object: { payment_status: 'paid', client_reference_id: '11111111-1111-4111-8111-111111111111', amount_total: 608000, currency: 'usd' } }
  };
  const raw = JSON.stringify(event);
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest('hex');
  const header = `t=${timestamp},v1=${signature}`;

  const missing = await verifyStripeWebhook(raw, header, '');
  assert.equal(missing.ok, false);
  assert.deepEqual(missing.missing, ['STRIPE_WEBHOOK_SECRET']);

  const bad = await verifyStripeWebhook(raw, `t=${timestamp},v1=${'0'.repeat(64)}`, secret);
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'bad_signature');

  const good = await verifyStripeWebhook(raw, header, secret);
  assert.equal(good.ok, true);
  assert.equal(interpretStripeEvent(JSON.parse(raw)).confirmed, true);
  assert.equal(interpretStripeEvent({ type: 'checkout.session.completed', data: { object: { payment_status: 'unpaid' } } }).confirmed, false);
  assert.equal(interpretStripeEvent({ type: 'payment_intent.created', data: { object: { payment_status: 'paid' } } }).confirmed, false);
});

test('USDT instructions stay unconfirmed until a transfer is only reported, not verified', async () => {
  const { usdtInstructions, buildUsdtReport } = await loadCore();
  const quote = { amountCents: 608000 };
  const blocked = usdtInstructions({ env: {}, quote, reference: '11111111-1111-4111-8111-111111111111' });
  assert.equal(blocked.status, 'blocked');
  assert.equal(blocked.paid, false);
  assert.deepEqual(blocked.missing, ['USDT_NETWORK', 'USDT_RECEIVE_ADDRESS']);

  const invalid = usdtInstructions({
    env: { USDT_NETWORK: 'TRC20', USDT_RECEIVE_ADDRESS: 'not-an-address' },
    quote,
    reference: '11111111-1111-4111-8111-111111111111'
  });
  assert.equal(invalid.status, 'blocked');
  assert.match(invalid.missing[0], /USDT_RECEIVE_ADDRESS/);

  const ready = usdtInstructions({
    env: { USDT_NETWORK: 'trc20', USDT_RECEIVE_ADDRESS: 'T111111111111111111111111111111111' },
    quote,
    reference: '11111111-1111-4111-8111-111111111111'
  });
  assert.equal(ready.status, 'awaiting_transfer');
  assert.equal(ready.paid, false);
  assert.equal(ready.network, 'TRC20');
  assert.equal(ready.asset, 'USDT');
  assert.equal(ready.amount, '6080.00');

  const reported = buildUsdtReport({
    reference: '11111111-1111-4111-8111-111111111111',
    email: 'elena@example.com',
    txHash: 'ab'.repeat(32)
  });
  assert.equal(reported.ok, true);
  assert.equal(reported.report.status, 'reported_unconfirmed');
  assert.equal(reported.report.paid, false);
  assert.equal(buildUsdtReport({ reference: 'nope', email: 'elena@example.com', txHash: 'zz' }).ok, false);
});

test('direct Web3Forms fallback does not invent a paid deposit', async () => {
  const { submitInquiry } = await loadCore();
  let directCalls = 0;
  const apiDown = await submitInquiry({
    name: 'Elena Voss',
    email: 'elena@example.com',
    intent: 'deposit',
    channel: 'stripe',
    pieces: [{ id: 'earring-001' }]
  }, {
    postApi: async () => null,
    postDirect: async () => {
      directCalls += 1;
      return { ok: true, delivery: { delivered: true, mode: 'web3forms' } };
    }
  });
  assert.equal(directCalls, 1);
  assert.equal(apiDown.payment.paid, false);
  assert.equal(apiDown.payment.status, 'blocked');
  assert.ok(apiDown.payment.missing.includes('site API /api/inquiries'));

  let directCalled = false;
  const apiOk = await submitInquiry({ intent: 'inquiry' }, {
    postApi: async () => ({ ok: true, reference: 'abc', delivery: { delivered: true, mode: 'web3forms' }, payment: null }),
    postDirect: async () => { directCalled = true; return { ok: true }; }
  });
  assert.equal(directCalled, false);
  assert.equal(apiOk.reference, 'abc');
});

test('local API records a viewing request without emailing or marking a payment', async () => {
  const { startDevServer } = await import('./dev-server.mjs');
  const server = await startDevServer({
    port: 0,
    env: { INQUIRY_DELIVERY: 'dry-run' },
    catalog
  });
  try {
    const response = await fetch(`${server.url}/api/inquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Elena Voss',
        email: 'elena@example.com',
        intent: 'viewing',
        viewingFormat: 'appointment',
        viewingWindow: 'Thursday morning',
        timezone: 'Europe/Paris',
        pieces: [{ id: 'earring-001' }],
        message: 'A private appointment, please.'
      })
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.intent, 'viewing');
    assert.equal(body.payment, null);
    assert.equal(body.delivery.delivered, false);
    const page = await fetch(`${server.url}/contact`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /id="inquiryIntent"/);
    const status = await fetch(`${server.url}/api/payments/status`);
    const channels = await status.json();
    assert.equal(channels.stripe.status, 'blocked');
    assert.deepEqual(channels.stripe.missing, ['STRIPE_SECRET_KEY']);
    assert.deepEqual(channels.usdt.missing, ['USDT_NETWORK', 'USDT_RECEIVE_ADDRESS']);
    assert.equal(channels.escrow.integrated, false);
  } finally {
    await server.close();
  }
});

test('contact page and terms describe the inquiry, viewing, and deposit path', () => {
  const contact = fs.readFileSync(path.join(ROOT, 'contact.html'), 'utf8');
  const terms = fs.readFileSync(path.join(ROOT, 'terms.html'), 'utf8');
  const privacy = fs.readFileSync(path.join(ROOT, 'privacy.html'), 'utf8');
  const app = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
  assert.match(contact, /id="inquiryIntent"/);
  assert.match(contact, /id="viewingFields"/);
  assert.match(contact, /id="depositFields"/);
  assert.match(app, /startInquiry/);
  assert.match(terms, /holding deposit/i);
  assert.match(terms, /Stripe/);
  assert.match(terms, /USDT/);
  assert.match(privacy, /Stripe/);
  assert.doesNotMatch(contact, /gift/i);
});

test('dev server stripe retrieve and usdt report stay honest', async () => {
  const { startDevServer } = await import('./dev-server.mjs');
  const calls = [];
  const server = await startDevServer({
    port: 0,
    env: {
      INQUIRY_DELIVERY: 'dry-run',
      STRIPE_SECRET_KEY: 'sk_test_local',
      STRIPE_API_BASE: 'https://stripe.test',
      USDT_NETWORK: 'ERC20',
      USDT_RECEIVE_ADDRESS: '0x1111111111111111111111111111111111111111'
    },
    catalog,
    fetchImpl: async (url) => {
      calls.push(String(url));
      if (String(url).includes('/checkout/sessions/cs_test_paid')) {
        return new Response(JSON.stringify({ id: 'cs_test_paid', payment_status: 'paid', amount_total: 608000, currency: 'usd', client_reference_id: 'ref' }), { status: 200 });
      }
      return new Response(JSON.stringify({ id: 'cs_test_open', payment_status: 'unpaid' }), { status: 200 });
    }
  });
  try {
    const unpaid = await fetch(`${server.url}/api/payments/stripe?session_id=cs_test_open`);
    const unpaidBody = await unpaid.json();
    assert.equal(unpaidBody.paid, false);
    assert.equal(unpaidBody.status, 'unpaid');
    const paid = await fetch(`${server.url}/api/payments/stripe?session_id=cs_test_paid`);
    const paidBody = await paid.json();
    assert.equal(paidBody.paid, true);
    const report = await fetch(`${server.url}/api/payments/usdt/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reference: '11111111-1111-4111-8111-111111111111',
        email: 'elena@example.com',
        txHash: 'cd'.repeat(32)
      })
    });
    const reportBody = await report.json();
    assert.equal(report.status, 200);
    assert.equal(reportBody.paid, false);
    assert.equal(reportBody.status, 'reported_unconfirmed');
    assert.ok(calls.some(url => url.includes('cs_test_paid')));
  } finally {
    await server.close();
  }
});
