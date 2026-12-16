export const DEPOSIT_RATE = 0.1;

const INTENTS = ['inquiry', 'viewing', 'deposit'];
const VIEWING_FORMATS = ['video', 'appointment'];
const DEPOSIT_CHANNELS = ['stripe', 'usdt'];
const USDT_NETWORKS = {
  TRC20: /^T[1-9A-HJ-NP-Za-km-z]{33}$/,
  ERC20: /^0x[a-fA-F0-9]{40}$/,
  BEP20: /^0x[a-fA-F0-9]{40}$/
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TX_HASH = /^[0-9a-fA-F]{64}$/;
const SESSION_ID = /^cs_[A-Za-z0-9_]+$/;

export function numericPrice(price) {
  return typeof price === 'number' && Number.isFinite(price) && price > 0 ? price : null;
}

export function pieceInquiryActions(product) {
  return {
    inquiry: true,
    viewing: true,
    deposit: numericPrice(product?.price) != null
  };
}

export function readInquirySelection(search, cartIds = []) {
  const params = new URLSearchParams(String(search || '').replace(/^\?/, ''));
  const requested = params.get('intent');
  const intent = INTENTS.includes(requested) ? requested : 'inquiry';
  const fromQuery = [];
  const piece = params.get('piece');
  if (piece) fromQuery.push(piece);
  for (const id of String(params.get('pieces') || '').split(',')) {
    if (id) fromQuery.push(id);
  }
  const pieceIds = [];
  for (const id of [...fromQuery, ...cartIds]) {
    if (id && !pieceIds.includes(id)) pieceIds.push(id);
  }
  return { intent, pieceIds };
}

export function resolvePieces(catalog, ids) {
  const list = Array.isArray(catalog) ? catalog : [];
  const pieces = [];
  for (const id of ids || []) {
    const found = list.find(piece => piece && piece.id === id);
    if (found && !pieces.some(piece => piece.id === found.id)) pieces.push(found);
  }
  return pieces;
}

export function quoteDeposit(pieces) {
  if (!pieces?.length) return { ok: false, error: 'no_pieces', pieceIds: [] };
  const unpriced = [];
  const lines = [];
  for (const piece of pieces) {
    const price = numericPrice(piece?.price);
    if (price == null) {
      unpriced.push(piece?.id);
      continue;
    }
    lines.push({
      id: piece.id,
      name: piece.name_en || piece.id,
      listPriceCents: Math.round(price * 100),
      amountCents: Math.round(price * DEPOSIT_RATE * 100)
    });
  }
  if (unpriced.length) return { ok: false, error: 'price_upon_request', pieceIds: unpriced };
  return {
    ok: true,
    rate: DEPOSIT_RATE,
    currency: 'usd',
    amountCents: lines.reduce((sum, line) => sum + line.amountCents, 0),
    lines
  };
}

function money(cents) {
  return (cents / 100).toFixed(2);
}

export function formatInquiryMessage(inquiry) {
  const lines = [
    'Aether Jewels collector request',
    `Reference: ${inquiry.reference}`,
    `Intent: ${inquiry.intent}`,
    `Name: ${inquiry.name}`,
    `Email: ${inquiry.email}`
  ];
  if (inquiry.pieces?.length) {
    lines.push('Pieces:');
    for (const piece of inquiry.pieces) {
      const price = numericPrice(piece.price);
      lines.push(`- ${piece.id} | ${piece.name_en || piece.id}${price == null ? ' | price upon request' : ` | list price USD ${price.toLocaleString('en-US')}`}`);
    }
  }
  if (inquiry.quote?.ok) {
    lines.push(`Holding deposit: USD ${money(inquiry.quote.amountCents)} (${inquiry.quote.rate * 100} percent of the listed price).`);
    lines.push('This deposit does not complete the sale, and funds are not confirmed by this message.');
  }
  if (inquiry.channel) lines.push(`Requested channel: ${inquiry.channel}`);
  if (inquiry.viewingFormat) lines.push(`Viewing: ${inquiry.viewingFormat}`);
  if (inquiry.viewingWindow) lines.push(`Preferred time: ${inquiry.viewingWindow}`);
  if (inquiry.timezone) lines.push(`Time zone: ${inquiry.timezone}`);
  if (inquiry.message) {
    lines.push('Message:');
    lines.push(inquiry.message);
  }
  return lines.join('\n');
}

export function buildInquiry(input) {
  const errors = [];
  const name = String(input?.name || '').trim();
  const email = String(input?.email || '').trim();
  const intent = input?.intent;
  const message = String(input?.message || '').trim();
  const pieces = Array.isArray(input?.pieces) ? input.pieces : [];
  if (!name || name.length > 120) errors.push('name');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) errors.push('email');
  if (!INTENTS.includes(intent)) errors.push('intent');
  if ((intent === 'viewing' || intent === 'deposit') && pieces.length === 0) errors.push('pieces');
  if (intent === 'viewing' && !VIEWING_FORMATS.includes(input?.viewingFormat)) errors.push('viewingFormat');
  if (intent === 'deposit' && !DEPOSIT_CHANNELS.includes(input?.channel)) errors.push('channel');
  let quote = null;
  if (intent === 'deposit' && pieces.length) {
    quote = quoteDeposit(pieces);
    if (!quote.ok) errors.push(quote.error);
  }
  if (intent === 'inquiry' && !message && pieces.length === 0) errors.push('message');
  if (message.length > 4000) errors.push('message');
  if (errors.length) return { ok: false, errors: [...new Set(errors)] };

  const inquiry = {
    reference: input.reference || crypto.randomUUID(),
    name,
    email,
    intent,
    message,
    pieces: pieces.map(piece => ({
      id: piece.id,
      name_en: piece.name_en || piece.id,
      name_zh: piece.name_zh || '',
      price: piece.price
    })),
    viewingFormat: intent === 'viewing' ? input.viewingFormat : null,
    viewingWindow: String(input?.viewingWindow || '').trim().slice(0, 300),
    timezone: String(input?.timezone || '').trim().slice(0, 80),
    channel: intent === 'deposit' ? input.channel : null,
    quote
  };
  inquiry.messageText = formatInquiryMessage(inquiry);
  return { ok: true, inquiry };
}

export function stripeReadiness(env) {
  const key = env?.STRIPE_SECRET_KEY || '';
  if (!key) return { status: 'blocked', paid: false, missing: ['STRIPE_SECRET_KEY'] };
  if (!key.startsWith('sk_test_') && env?.STRIPE_ALLOW_LIVE !== 'true') {
    return { status: 'blocked', paid: false, missing: ['STRIPE_SECRET_KEY (test mode sk_test_ key)'] };
  }
  return {
    status: 'ready',
    paid: false,
    missing: env?.STRIPE_WEBHOOK_SECRET ? [] : ['STRIPE_WEBHOOK_SECRET']
  };
}

function stripeBase(env) {
  return String(env.STRIPE_API_BASE || 'https://api.stripe.com').replace(/\/$/, '');
}

export async function createStripeDepositSession({ env, fetchImpl, inquiry, origin }) {
  const readiness = stripeReadiness(env);
  if (readiness.status !== 'ready') return readiness;
  const quote = inquiry.quote?.ok ? inquiry.quote : quoteDeposit(inquiry.pieces || []);
  if (!quote.ok) return { status: 'rejected', paid: false, error: quote.error, pieceIds: quote.pieceIds };
  const params = new URLSearchParams();
  params.set('mode', 'payment');
  params.set('success_url', `${origin}/payment/complete?session_id={CHECKOUT_SESSION_ID}`);
  params.set('cancel_url', `${origin}/payment/cancelled?reference=${encodeURIComponent(inquiry.reference)}`);
  params.set('customer_email', inquiry.email);
  params.set('client_reference_id', inquiry.reference);
  quote.lines.forEach((line, index) => {
    params.set(`line_items[${index}][quantity]`, '1');
    params.set(`line_items[${index}][price_data][currency]`, 'usd');
    params.set(`line_items[${index}][price_data][unit_amount]`, String(line.amountCents));
    params.set(`line_items[${index}][price_data][product_data][name]`, `Holding deposit — ${line.name}`.slice(0, 120));
    params.set(`line_items[${index}][price_data][product_data][description]`, `Holding deposit for piece ${line.id}. This does not complete the sale.`);
  });
  params.set('metadata[reference]', inquiry.reference);
  params.set('metadata[piece_ids]', quote.lines.map(line => line.id).join(','));
  const response = await fetchImpl(`${stripeBase(env)}/v1/checkout/sessions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'Idempotency-Key': `deposit-${inquiry.reference}`
    },
    body: params
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return { status: 'error', paid: false, message: data.error?.message || 'Stripe did not create a checkout session' };
  }
  if (!data.url || !String(data.url).startsWith('https://checkout.stripe.com/')) {
    return { status: 'error', paid: false, message: 'Stripe returned an unexpected checkout URL' };
  }
  return {
    status: 'redirect',
    paid: false,
    url: data.url,
    sessionId: data.id,
    amountCents: quote.amountCents,
    currency: 'usd',
    reference: inquiry.reference
  };
}

export async function retrieveStripeSession({ env, fetchImpl, sessionId }) {
  const readiness = stripeReadiness(env);
  if (readiness.status !== 'ready') return readiness;
  if (!SESSION_ID.test(sessionId || '')) {
    return { status: 'error', paid: false, message: 'Missing or invalid Checkout session.' };
  }
  const response = await fetchImpl(`${stripeBase(env)}/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return { status: 'error', paid: false, message: data.error?.message || 'Stripe did not return the checkout session' };
  }
  const paid = data.payment_status === 'paid';
  return {
    status: paid ? 'paid' : (data.payment_status || 'unpaid'),
    paid,
    amountCents: data.amount_total,
    currency: data.currency || null,
    reference: data.client_reference_id || null,
    sessionId: data.id || sessionId
  };
}

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

export async function verifyStripeWebhook(rawBody, header, secret) {
  if (!secret) return { ok: false, missing: ['STRIPE_WEBHOOK_SECRET'] };
  const timestamp = String(header || '').match(/(?:^|,)t=(\d+)/)?.[1];
  const signature = String(header || '').match(/(?:^|,)v1=([a-f0-9]+)/)?.[1];
  if (!timestamp || !signature || signature.length % 2 !== 0) return { ok: false, reason: 'bad_signature' };
  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) return { ok: false, reason: 'stale' };
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  );
  const ok = await crypto.subtle.verify(
    'HMAC',
    key,
    hexToBytes(signature),
    new TextEncoder().encode(`${timestamp}.${rawBody}`)
  );
  return ok ? { ok: true } : { ok: false, reason: 'bad_signature' };
}

export function interpretStripeEvent(event) {
  const session = event?.data?.object || {};
  const confirmed = event?.type === 'checkout.session.completed' && session.payment_status === 'paid';
  return {
    confirmed,
    reference: session.client_reference_id || null,
    amountCents: session.amount_total ?? null,
    currency: session.currency || null
  };
}

export function usdtReadiness(env) {
  const missing = [];
  if (!env?.USDT_NETWORK) missing.push('USDT_NETWORK');
  if (!env?.USDT_RECEIVE_ADDRESS) missing.push('USDT_RECEIVE_ADDRESS');
  if (missing.length) return { status: 'blocked', paid: false, missing };
  const network = String(env.USDT_NETWORK).trim().toUpperCase();
  const pattern = USDT_NETWORKS[network];
  if (!pattern) return { status: 'blocked', paid: false, missing: ['USDT_NETWORK (TRC20, ERC20, or BEP20)'] };
  const address = String(env.USDT_RECEIVE_ADDRESS).trim();
  if (!pattern.test(address)) return { status: 'blocked', paid: false, missing: [`USDT_RECEIVE_ADDRESS (invalid for ${network})`] };
  return { status: 'ready', paid: false, missing: [], network, address };
}

export function usdtInstructions({ env, quote, reference }) {
  const readiness = usdtReadiness(env);
  if (readiness.status !== 'ready') return readiness;
  if (!quote || !Number.isInteger(quote.amountCents) || quote.amountCents <= 0) {
    return { status: 'rejected', paid: false, error: 'no_quote' };
  }
  return {
    status: 'awaiting_transfer',
    paid: false,
    asset: 'USDT',
    network: readiness.network,
    address: readiness.address,
    amount: money(quote.amountCents),
    currency: 'USDT',
    reference
  };
}

export function buildUsdtReport(input) {
  const errors = [];
  const reference = String(input?.reference || '').trim();
  const email = String(input?.email || '').trim();
  const txHash = String(input?.txHash || '').trim();
  if (!UUID.test(reference)) errors.push('reference');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('email');
  if (!TX_HASH.test(txHash)) errors.push('txHash');
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    report: {
      reference,
      email,
      txHash: txHash.toLowerCase(),
      status: 'reported_unconfirmed',
      paid: false
    }
  };
}

export function paymentChannelStatus(env) {
  const stripe = stripeReadiness(env);
  const usdt = usdtReadiness(env);
  return {
    depositRate: DEPOSIT_RATE,
    stripe: { status: stripe.status, paid: false, missing: stripe.missing },
    usdt: { status: usdt.status, paid: false, missing: usdt.missing },
    escrow: {
      integrated: false,
      status: 'not_configured',
      missing: ['ESCROW_PROVIDER', 'ESCROW_ACCOUNT']
    }
  };
}

function describePayment(payment) {
  if (!payment) return '';
  if (payment.status === 'blocked') {
    return `Payment channel is not available. Missing: ${(payment.missing || []).join(', ')}. Nothing has been confirmed.`;
  }
  if (payment.status === 'redirect') {
    return 'Card checkout was opened at Stripe. This request does not confirm that a deposit was received.';
  }
  if (payment.status === 'awaiting_transfer') {
    return [
      'USDT transfer instructions',
      `Asset: ${payment.asset}`,
      `Network: ${payment.network}`,
      `Amount: ${payment.amount} USDT`,
      `Address: ${payment.address}`,
      `Reference: ${payment.reference}`,
      'The transfer is awaiting and is not confirmed. On-chain transfers are generally irreversible. Verify the address with the contacts published on zezhi.work before sending funds.'
    ].join('\n');
  }
  return '';
}

export async function deliverInquiry({ inquiry, env = {}, fetchImpl }) {
  if (env.INQUIRY_DELIVERY === 'dry-run') return { delivered: false, mode: 'dry-run', missing: [] };
  if (!env.WEB3FORMS_ACCESS_KEY) return { delivered: false, mode: 'unconfigured', missing: ['WEB3FORMS_ACCESS_KEY'] };
  const form = new FormData();
  form.set('access_key', env.WEB3FORMS_ACCESS_KEY);
  form.set('subject', `Aether Jewels ${inquiry.intent} ${inquiry.reference}`);
  form.set('from_name', 'Aether Jewels Website');
  form.set('name', inquiry.name || 'Aether Jewels');
  form.set('email', inquiry.email);
  form.set('message', inquiry.messageText || '');
  const response = await fetchImpl('https://api.web3forms.com/submit', { method: 'POST', body: form });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.success) return { delivered: false, mode: 'web3forms', missing: [] };
  return { delivered: true, mode: 'web3forms', missing: [] };
}

function publicDelivery(delivery) {
  return {
    delivered: Boolean(delivery?.delivered),
    mode: delivery?.mode || 'unconfigured',
    missing: delivery?.missing || []
  };
}

export async function processInquiry(body, { catalog, env = {}, fetchImpl, origin }) {
  const ids = (Array.isArray(body?.pieces) ? body.pieces : [])
    .map(piece => (typeof piece === 'string' ? piece : piece?.id))
    .filter(id => typeof id === 'string' && id.trim())
    .map(id => id.trim());
  const unknown = ids.filter(id => !resolvePieces(catalog, [id]).length);
  if (unknown.length) return { status: 400, body: { ok: false, errors: ['unknown_piece'], pieceIds: unknown } };
  const built = buildInquiry({ ...body, pieces: resolvePieces(catalog, ids), reference: undefined });
  if (!built.ok) return { status: 400, body: { ok: false, errors: built.errors } };

  let payment = null;
  if (built.inquiry.intent === 'deposit' && built.inquiry.channel === 'stripe') {
    payment = await createStripeDepositSession({ env, fetchImpl, inquiry: built.inquiry, origin });
  } else if (built.inquiry.intent === 'deposit' && built.inquiry.channel === 'usdt') {
    payment = usdtInstructions({ env, quote: built.inquiry.quote, reference: built.inquiry.reference });
  }
  const inquiry = {
    ...built.inquiry,
    messageText: [built.inquiry.messageText, describePayment(payment)].filter(Boolean).join('\n\n')
  };
  const delivery = await deliverInquiry({ inquiry, env, fetchImpl });
  return {
    status: 200,
    body: {
      ok: true,
      reference: inquiry.reference,
      intent: inquiry.intent,
      delivery: publicDelivery(delivery),
      payment
    }
  };
}

export async function submitInquiry(payload, { postApi, postDirect }) {
  try {
    const apiResult = await postApi(payload);
    if (apiResult) return apiResult;
  } catch {
    // Fall through when the site API cannot be reached.
  }
  const direct = await postDirect(payload);
  if (payload?.intent === 'deposit') {
    return {
      ...direct,
      payment: { status: 'blocked', paid: false, missing: ['site API /api/inquiries'] }
    };
  }
  return { ...direct, payment: direct?.payment ?? null };
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

async function readJson(request) {
  const raw = await request.text();
  if (raw.length > 20000) return { error: { ok: false, errors: ['payload_too_large'] }, status: 413 };
  try {
    return { value: raw ? JSON.parse(raw) : {} };
  } catch {
    return { error: { ok: false, errors: ['invalid_json'] }, status: 400 };
  }
}

export async function handleApi(request, { env = {}, catalog, fetchImpl, assets } = {}) {
  const url = new URL(request.url);
  const fetchFn = fetchImpl || fetch;
  const loadedCatalog = catalog || await loadCatalog(request, assets, fetchFn);

  if (request.method === 'GET' && url.pathname === '/api/payments/status') {
    return json(paymentChannelStatus(env));
  }
  if (request.method === 'GET' && url.pathname === '/api/payments/stripe') {
    const result = await retrieveStripeSession({
      env,
      fetchImpl: fetchFn,
      sessionId: url.searchParams.get('session_id') || ''
    });
    const status = result.status === 'blocked' ? 503 : result.status === 'error' ? 400 : 200;
    return json(result, status);
  }
  if (request.method === 'POST' && url.pathname === '/api/inquiries') {
    const parsed = await readJson(request);
    if (parsed.error) return json(parsed.error, parsed.status);
    const result = await processInquiry(parsed.value, { catalog: loadedCatalog, env, fetchImpl: fetchFn, origin: url.origin });
    return json(result.body, result.status);
  }
  if (request.method === 'POST' && url.pathname === '/api/payments/usdt/report') {
    const parsed = await readJson(request);
    if (parsed.error) return json(parsed.error, parsed.status);
    const built = buildUsdtReport(parsed.value);
    if (!built.ok) return json({ ok: false, errors: built.errors }, 400);
    const delivery = await deliverInquiry({
      inquiry: {
        reference: built.report.reference,
        name: 'USDT transfer report',
        email: built.report.email,
        intent: 'usdt-report',
        messageText: `USDT transfer reported and not confirmed.\nReference: ${built.report.reference}\nEmail: ${built.report.email}\nTransaction: ${built.report.txHash}`
      },
      env,
      fetchImpl: fetchFn
    });
    return json({ ok: true, ...built.report, delivery: publicDelivery(delivery) });
  }
  if (request.method === 'POST' && url.pathname === '/api/stripe/webhook') {
    const raw = await request.text();
    const verified = await verifyStripeWebhook(raw, request.headers.get('stripe-signature'), env.STRIPE_WEBHOOK_SECRET || '');
    if (!verified.ok) return json({ ok: false, confirmed: false, ...verified }, verified.missing ? 503 : 400);
    let event;
    try {
      event = JSON.parse(raw);
    } catch {
      return json({ ok: false, confirmed: false, reason: 'invalid_json' }, 400);
    }
    const result = interpretStripeEvent(event);
    if (result.confirmed) {
      await deliverInquiry({
        inquiry: {
          reference: result.reference || 'stripe-event',
          name: 'Stripe',
          email: 'payments@zezhi.work',
          intent: 'stripe-webhook',
          messageText: `Stripe reported checkout.session.completed with payment_status paid.\nReference: ${result.reference || ''}\nAmount cents: ${result.amountCents ?? ''}\nCurrency: ${result.currency || ''}`
        },
        env,
        fetchImpl: fetchFn
      });
    }
    return json({ ok: true, confirmed: result.confirmed, paid: result.confirmed, reference: result.reference });
  }
  return json({ ok: false, error: 'not_found' }, 404);
}

async function loadCatalog(request, assets, fetchFn) {
  const catalogUrl = new URL('/data/products.json', request.url);
  if (assets?.fetch) {
    const response = await assets.fetch(catalogUrl);
    if (response.ok) return response.json();
  }
  const response = await fetchFn(catalogUrl);
  if (!response.ok) throw new Error('Product catalog is unavailable');
  return response.json();
}
