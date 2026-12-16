import { buildInquiry, quoteDeposit, readInquirySelection, submitInquiry } from './inquiry-core.mjs';

function escapeHtml(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function initInquiryPage(ctx) {
  const form = document.getElementById('inquiryForm');
  if (!form) return;
  const intentInput = document.getElementById('inquiryIntent');
  const viewingFields = document.getElementById('viewingFields');
  const depositFields = document.getElementById('depositFields');
  const piecesBox = document.getElementById('inquiryPieces');
  const quoteBox = document.getElementById('depositQuote');
  const channelStatus = document.getElementById('channelStatus');
  const resultBox = document.getElementById('requestResult');
  const errorBox = document.getElementById('formError');
  let selectedIds = [];
  let applyUrlIntent = true;

  function selectedPieces() {
    const products = ctx.getProducts();
    return selectedIds.map(id => products.find(piece => piece.id === id)).filter(Boolean);
  }

  function render() {
    const lang = ctx.getLang();
    const pieces = selectedPieces();
    if (!pieces.length) {
      piecesBox.innerHTML = `<p class="field-note">${escapeHtml(ctx.t('pieces_empty'))}</p>`;
    } else {
      piecesBox.innerHTML = pieces.map(piece => {
        const name = lang === 'zh' ? (piece.name_zh || piece.name_en || piece.id) : (piece.name_en || piece.id);
        return `<div class="inquiry-piece"><div><strong>${escapeHtml(name)}</strong><span>${escapeHtml(piece.id)}</span><span>${escapeHtml(ctx.formatPrice(piece.price))}</span></div><button type="button" class="btn btn-danger" data-remove-piece="${escapeHtml(piece.id)}">${escapeHtml(ctx.t('piece_remove'))}</button></div>`;
      }).join('');
    }
    const intent = intentInput.value;
    viewingFields.hidden = intent !== 'viewing';
    depositFields.hidden = intent !== 'deposit';
    const quote = quoteDeposit(pieces);
    if (intent === 'deposit') {
      if (!pieces.length) quoteBox.textContent = ctx.t('deposit_needs_pieces');
      else if (!quote.ok) quoteBox.textContent = ctx.t('deposit_needs_price');
      else quoteBox.textContent = `${ctx.t('deposit_amount')} USD ${(quote.amountCents / 100).toFixed(2)}`;
    } else {
      quoteBox.textContent = '';
    }
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = intent === 'deposit' && !quote.ok;
  }

  function loadSelection() {
    const selection = readInquirySelection(window.location.search, ctx.getCart());
    const products = ctx.getProducts();
    selectedIds = selection.pieceIds.filter(id => products.some(piece => piece.id === id));
    if (applyUrlIntent) {
      intentInput.value = selection.intent;
      applyUrlIntent = false;
    }
    render();
  }

  piecesBox.addEventListener('click', event => {
    const button = event.target.closest('[data-remove-piece]');
    if (!button) return;
    const id = button.getAttribute('data-remove-piece');
    selectedIds = selectedIds.filter(pieceId => pieceId !== id);
    ctx.removeFromCart(id);
    render();
  });

  intentInput.addEventListener('change', () => {
    render();
    if (intentInput.value === 'deposit') loadChannelStatus();
  });

  async function loadChannelStatus() {
    try {
      const response = await fetch('/api/payments/status');
      if (!response.ok) throw new Error('status');
      const status = await response.json();
      channelStatus.textContent = [
        `Stripe: ${status.stripe.status}${status.stripe.missing?.length ? ` — ${status.stripe.missing.join(', ')}` : ''}`,
        `USDT: ${status.usdt.status}${status.usdt.missing?.length ? ` — ${status.usdt.missing.join(', ')}` : ''}`,
        ctx.t('escrow_note')
      ].join('\n');
    } catch {
      channelStatus.textContent = ctx.t('channel_status_unavailable');
    }
  }

  const timezone = document.getElementById('viewingTimezone');
  if (timezone && !timezone.value) {
    try {
      timezone.value = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch {
      timezone.value = '';
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    errorBox.hidden = true;
    resultBox.hidden = true;
    const submit = form.querySelector('button[type="submit"]');
    const label = submit.textContent;
    submit.disabled = true;
    const payload = {
      name: form.name.value,
      email: form.email.value,
      message: form.message.value,
      intent: intentInput.value,
      pieces: selectedPieces().map(piece => ({ id: piece.id })),
      viewingFormat: form.viewingFormat.value,
      viewingWindow: form.viewingWindow.value,
      timezone: form.viewingTimezone.value,
      channel: form.querySelector('input[name="channel"]:checked')?.value || ''
    };
    const preview = buildInquiry({ ...payload, pieces: selectedPieces() });
    if (!preview.ok) {
      resultBox.hidden = false;
      resultBox.textContent = `${ctx.t('form_error_short')} ${preview.errors.join(', ')}`;
      submit.disabled = false;
      submit.textContent = label;
      render();
      return;
    }
    try {
      const result = await submitInquiry(payload, {
        postApi: async body => {
          const response = await fetch('/api/inquiries', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
          });
          if (response.status === 404) return null;
          return response.json();
        },
        postDirect: async () => {
          const data = new FormData(form);
          data.set('subject', `Aether Jewels ${payload.intent} ${preview.inquiry.reference}`);
          data.set('message', preview.inquiry.messageText);
          const response = await fetch('https://api.web3forms.com/submit', { method: 'POST', body: data });
          const json = await response.json();
          if (!json.success) throw new Error(json.message || 'send failed');
          return { ok: true, reference: preview.inquiry.reference, delivery: { delivered: true, mode: 'web3forms', missing: [] } };
        }
      });
      renderResult(result);
    } catch {
      errorBox.hidden = false;
    } finally {
      submit.disabled = false;
      submit.textContent = label;
      render();
    }
  });

  function renderResult(result) {
    resultBox.hidden = false;
    resultBox.scrollIntoView({ block: 'nearest' });
    if (!result?.ok) {
      resultBox.textContent = `${ctx.t('form_error_short')} ${(result?.errors || []).join(', ')}`;
      return;
    }
    const parts = [`${ctx.t('request_reference')} ${result.reference}`];
    if (result.delivery?.delivered) parts.push(ctx.t('request_sent'));
    else if (result.delivery?.mode === 'dry-run') parts.push(ctx.t('request_recorded_preview'));
    else parts.push(`${ctx.t('request_not_sent')} ${(result.delivery?.missing || []).join(', ')}`.trim());
    const payment = result.payment;
    if (payment?.status === 'redirect' && String(payment.url || '').startsWith('https://checkout.stripe.com/')) {
      parts.push(ctx.t('stripe_redirect'));
      resultBox.textContent = parts.join('\n\n');
      window.location.assign(payment.url);
      return;
    }
    if (payment?.status === 'awaiting_transfer') {
      parts.push(`${payment.asset} ${payment.network}`);
      parts.push(`${ctx.t('usdt_amount')} ${payment.amount} USDT`);
      parts.push(`${ctx.t('usdt_address')} ${payment.address}`);
      parts.push(ctx.t('usdt_unconfirmed'));
      resultBox.textContent = parts.join('\n\n');
      const report = document.getElementById('usdtReport');
      if (report) {
        report.hidden = false;
        report.reference.value = result.reference;
      }
      return;
    }
    if (payment?.status === 'blocked') parts.push(`${ctx.t('payment_blocked')} ${(payment.missing || []).join(', ')}`);
    else if (payment && payment.paid !== true) parts.push(ctx.t('payment_not_confirmed'));
    resultBox.textContent = parts.join('\n\n');
  }

  document.getElementById('usdtReport')?.addEventListener('submit', async event => {
    event.preventDefault();
    const report = event.currentTarget;
    const note = document.getElementById('usdtReportResult');
    try {
      const response = await fetch('/api/payments/usdt/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reference: report.reference.value,
          email: form.email.value,
          txHash: report.txHash.value
        })
      });
      const body = await response.json();
      note.hidden = false;
      note.textContent = body.paid === true && body.status === 'paid'
        ? ctx.t('payment_confirmed_stripe')
        : ctx.t('usdt_reported');
    } catch {
      note.hidden = false;
      note.textContent = ctx.t('payment_not_confirmed');
    }
  });

  window.__refreshInquiry = () => render();
  loadSelection();
  if (intentInput.value === 'deposit') loadChannelStatus();
}

export function initPaymentPage(ctx) {
  const state = document.getElementById('paymentState');
  if (!state) return;
  const mode = state.dataset.mode;
  if (mode === 'cancelled') {
    const reference = new URLSearchParams(window.location.search).get('reference') || '';
    state.textContent = `${ctx.t('payment_cancelled')}${reference ? ` ${reference}` : ''}`;
    return;
  }
  const sessionId = new URLSearchParams(window.location.search).get('session_id') || '';
  if (!sessionId || sessionId.includes('CHECKOUT_SESSION_ID') || sessionId.includes('{')) {
    state.textContent = ctx.t('payment_missing_session');
    return;
  }
  state.textContent = ctx.t('payment_checking');
  fetch(`/api/payments/stripe?session_id=${encodeURIComponent(sessionId)}`)
    .then(response => response.json())
    .then(data => {
      if (data.paid === true && data.status === 'paid') {
        const amount = Number.isInteger(data.amountCents) ? ` USD ${(data.amountCents / 100).toFixed(2)}.` : '';
        const reference = data.reference ? ` ${ctx.t('request_reference')} ${data.reference}.` : '';
        state.textContent = `${ctx.t('payment_confirmed_stripe')}${amount}${reference}`;
        return;
      }
      if (data.missing?.length) {
        state.textContent = `${ctx.t('payment_blocked')} ${data.missing.join(', ')}`;
        return;
      }
      state.textContent = `${ctx.t('payment_not_confirmed')} ${data.status || ''}`.trim();
    })
    .catch(() => {
      state.textContent = ctx.t('payment_not_confirmed');
    });
}
