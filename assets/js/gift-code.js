(function () {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const form = $('#giftRedeemForm');
  const input = $('#giftCodeInput');
  const button = $('#redeemButton');
  const historyRoot = $('#giftHistory');
  const notice = $('#giftNotice');
  const esc = value => UI.esc(value == null ? '' : value);
  const naira = value => UI.naira(Number(value) || 0);

  function showNotice(text, kind) {
    notice.hidden = false;
    notice.className = 'gift-notice gift-notice--' + (kind === 'error' ? 'error' : 'success');
    notice.textContent = text;
  }

  async function api(path, method = 'GET', payload) {
    const { data, error } = await Store.sb.auth.getSession();
    if (error) throw new Error(error.message);
    const token = data.session?.access_token;
    if (!token) throw new Error('Your session has expired. Sign in again to continue.');
    const response = await fetch(path, {
      method,
      headers: {
        Authorization: 'Bearer ' + token,
        ...(payload ? { 'Content-Type': 'application/json' } : {})
      },
      body: payload ? JSON.stringify(payload) : undefined,
      cache: 'no-store'
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.success === false) throw new Error(result.error || 'The request could not be completed.');
    return result;
  }

  function date(value) {
    const parsed = typeof value === 'number' ? value : Date.parse(value);
    return Number.isFinite(parsed) ? UI.dt(parsed) : '—';
  }

  function renderHistory(rows) {
    if (!rows.length) {
      historyRoot.innerHTML = '<div class="gift-empty"><b>No gift codes redeemed yet</b><span>Your successful redemptions will appear here.</span></div>';
      return;
    }
    historyRoot.innerHTML = `<div class="table-scroll"><table class="dt gift-table"><thead><tr><th>Gift code</th><th>Amount</th><th>Redeemed</th></tr></thead><tbody>${rows.map(row => `
      <tr><td><code>${esc(row.code || 'Gift code')}</code></td><td class="money">${naira(row.amount)}</td><td>${date(row.redeemed_at || row.created_at)}</td></tr>`).join('')}
      </tbody></table></div>`;
  }

  async function loadHistory() {
    historyRoot.innerHTML = '<div class="gift-empty">Loading your redemptions…</div>';
    try {
      const rows = Store.live
        ? (await api('/api/network?view=gift_history')).redemptions || []
        : Store.giftHistory();
      renderHistory(rows);
    } catch (error) {
      historyRoot.innerHTML = `<div class="gift-empty gift-empty--error">${esc(error.message || 'Redemption history is unavailable.')}</div>`;
    }
  }

  form?.addEventListener('submit', async event => {
    event.preventDefault();
    const code = String(input.value || '').trim().toUpperCase();
    if (!code) { showNotice('Enter a gift code first.', 'error'); return; }
    if (Store.impersonating?.()) { showNotice('Gift-code redemption is disabled during administrator preview.', 'error'); return; }

    button.disabled = true;
    const originalText = button.textContent;
    button.textContent = 'Checking code…';
    notice.hidden = true;
    try {
      const result = Store.live
        ? await api('/api/network', 'POST', { action: 'redeem', code })
        : await Store.redeemCode(code);
      const amount = Number(result.amount) || 0;
      showNotice(result.message || `${naira(amount)} has been credited to your wallet.`, 'success');
      input.value = '';
      if (Store.live) await Store.hydrate().catch(() => {});
      await loadHistory();
      UI.toast(`${naira(amount)} credited from your gift code.`, 'ok');
    } catch (error) {
      showNotice(error.message || 'That gift code could not be redeemed.', 'error');
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  });

  $('#refreshGiftHistory')?.addEventListener('click', loadHistory);
  document.addEventListener('DOMContentLoaded', loadHistory);
})();
