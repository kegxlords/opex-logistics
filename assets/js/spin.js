(function () {
  'use strict';

  const $ = selector => document.querySelector(selector);
  const DEFAULT_PRIZES = [30, 50, 65, 90, 125, 180, 250, 300];
  const COLORS = ['#19313A', '#12665F', '#FFB020', '#22515C', '#28744E', '#FF8A00', '#304552', '#D5A32C', '#16645B', '#344958', '#E79A16', '#235349', '#196A73', '#D98517', '#315243', '#B98624'];
  const INK = ['#FFFFFF', '#FFFFFF', '#182127', '#FFFFFF', '#FFFFFF', '#182127', '#FFFFFF', '#182127', '#FFFFFF', '#FFFFFF', '#182127', '#FFFFFF', '#FFFFFF', '#182127', '#FFFFFF', '#182127'];
  let state = { prizes: DEFAULT_PRIZES, eligible_spins: 0, opportunities: [], history: [] };
  let busy = false;
  let rotation = 0;
  let spinTimer = null;

  function svgNode(name, attrs) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', name);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
    return node;
  }

  function pointAt(cx, cy, radius, degrees) {
    const radians = degrees * Math.PI / 180;
    return { x: cx + radius * Math.cos(radians), y: cy + radius * Math.sin(radians) };
  }

  function drawWheel(prizes, resetRotation) {
    const svg = $('#spinWheel');
    if (!svg) return;
    const safePrizes = Array.isArray(prizes) && prizes.length >= 2 ? prizes : DEFAULT_PRIZES;
    svg.replaceChildren();
    const cx = 160, cy = 160, radius = 146, step = 360 / safePrizes.length;

    safePrizes.forEach((amount, index) => {
      const start = -90 + index * step;
      const end = start + step;
      const p1 = pointAt(cx, cy, radius, start);
      const p2 = pointAt(cx, cy, radius, end);
      const largeArc = step > 180 ? 1 : 0;
      const path = svgNode('path', {
        d: `M ${cx} ${cy} L ${p1.x.toFixed(3)} ${p1.y.toFixed(3)} A ${radius} ${radius} 0 ${largeArc} 1 ${p2.x.toFixed(3)} ${p2.y.toFixed(3)} Z`,
        fill: COLORS[index % COLORS.length],
        stroke: '#F2F5F7',
        'stroke-opacity': '.65',
        'stroke-width': '1.5'
      });
      svg.appendChild(path);

      const middle = start + step / 2;
      const labelPoint = pointAt(cx, cy, Math.min(105, radius * .72), middle);
      let textAngle = ((middle + 90) % 360 + 360) % 360;
      if (textAngle > 90 && textAngle < 270) textAngle = (textAngle + 180) % 360;
      const label = svgNode('text', {
        x: labelPoint.x.toFixed(2),
        y: labelPoint.y.toFixed(2),
        fill: INK[index % INK.length],
        'font-size': safePrizes.length > 12 ? '9' : safePrizes.length > 8 ? '10' : '12',
        'font-family': 'IBM Plex Mono, monospace',
        'font-weight': '600',
        'text-anchor': 'middle',
        'dominant-baseline': 'middle',
        transform: `rotate(${textAngle.toFixed(2)} ${labelPoint.x.toFixed(2)} ${labelPoint.y.toFixed(2)})`
      });
      label.textContent = `₦${Number(amount).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
      svg.appendChild(label);
    });

    svg.appendChild(svgNode('circle', { cx, cy, r: 148, fill: 'none', stroke: '#FFB020', 'stroke-width': '5' }));
    svg.setAttribute('aria-label', `Prize wheel with ${safePrizes.length} prize segments`);
    if (resetRotation) {
      rotation = 0;
      svg.style.transition = 'none';
      svg.style.transform = 'rotate(0deg)';
      requestAnimationFrame(() => { svg.style.transition = ''; });
    }
  }

  function parseAmounts(raw) {
    if (Array.isArray(raw) && raw.length >= 2) return raw.map(Number);
    return DEFAULT_PRIZES;
  }

  function renderHistory(rows) {
    const target = $('#spinHistory');
    if (!rows || !rows.length) {
      target.innerHTML = '<div class="spin-empty"><b>No wins recorded yet</b><span>Your completed spins will appear here.</span></div>';
      return;
    }
    target.innerHTML = rows.map(row => `<div class="spin-history-row">
      <span class="spin-history-icon" aria-hidden="true">₦</span>
      <span class="spin-history-copy"><b>${UI.naira(row.prize_amount)}</b><small>${UI.dt(row.spun_at || row.created_at)}</small></span>
      <span class="spin-history-tag">CREDITED</span>
    </div>`).join('');
  }

  function render(data) {
    state = Object.assign({}, state, data || {});
    state.prizes = parseAmounts(state.prizes);
    state.opportunities = Array.isArray(state.opportunities) ? state.opportunities : [];
    state.history = Array.isArray(state.history) ? state.history : [];
    $('#eligibleCount').textContent = String(Number(state.eligible_spins || 0));
    $('#spinCountCaption').textContent = Number(state.eligible_spins || 0) === 1 ? '1 spin ready' : 'spins earned from successful referrals';
    $('#prizeList').innerHTML = state.prizes.map((amount, index) => `<span class="prize-chip"><i style="--chip:${COLORS[index % COLORS.length]}"></i>${UI.naira(amount)}</span>`).join('');
    drawWheel(state.prizes, false);
    renderHistory(state.history);

    const button = $('#spinButton');
    if (!busy) {
      button.disabled = !Store.live || Number(state.eligible_spins || 0) < 1 || !state.opportunities.length;
      button.textContent = !Store.live ? 'Secure spin service unavailable' : button.disabled ? 'No spins available' : 'Spin for a reward';
    }
    if (!Number(state.eligible_spins || 0)) {
      $('#spinEligibility').textContent = 'Share your referral link. A spin appears after a direct referral deposit is confirmed successful.';
      $('#spinResult').textContent = 'No spins are waiting. Pending or rejected deposits do not qualify.';
    } else {
      $('#spinEligibility').textContent = `${Number(state.eligible_spins).toLocaleString()} eligible spin${Number(state.eligible_spins) === 1 ? '' : 's'} available. Each spin can be used once.`;
    }
  }

  async function api(path, method = 'GET', payload = null) {
    if (!Store.live || !Store.sb) throw new Error('Secure Spin & Win is unavailable without the member account service.');
    const { data, error } = await Store.sb.auth.getSession();
    if (error) throw new Error(error.message);
    const token = data.session?.access_token;
    if (!token) throw new Error('Your session has expired. Please sign in again.');
    const response = await fetch(path, {
      method,
      headers: Object.assign({ Authorization: `Bearer ${token}` }, payload ? { 'Content-Type': 'application/json' } : {}),
      body: payload ? JSON.stringify(payload) : undefined
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.success === false) throw new Error(result.error || `Server request failed (${response.status}).`);
    return result;
  }

  function targetRotation(index, count) {
    const step = 360 / count;
    const desired = ((360 - ((index + .5) * step)) % 360 + 360) % 360;
    const current = ((rotation % 360) + 360) % 360;
    return rotation + 1800 + ((desired - current + 360) % 360);
  }

  async function spin() {
    if (busy || !state.opportunities.length) return;
    const opportunity = state.opportunities[0];
    const button = $('#spinButton');
    busy = true;
    button.disabled = true;
    button.innerHTML = '<i class="spin"></i> Locking result…';
    $('#spinResult').textContent = 'The server is securing your result. Keep this page open while the wheel settles.';

    try {
      const response = await api('/api/spin', 'POST', { action: 'spin', opportunity_id: opportunity.id });
      const result = response.result;
      const prizes = parseAmounts(result.prizes);
      const prizeIndex = Number(result.prize_index);
      if (!Number.isInteger(prizeIndex) || prizeIndex < 0 || prizeIndex >= prizes.length) {
        throw new Error('The server returned an invalid wheel position. Refresh and check your spin history.');
      }
      if (JSON.stringify(prizes) !== JSON.stringify(state.prizes)) {
        state.prizes = prizes;
        drawWheel(prizes, true);
      }
      $('#spinResult').textContent = 'Prize locked. The wheel is landing on your server-confirmed result…';
      const svg = $('#spinWheel');
      rotation = targetRotation(prizeIndex, prizes.length);
      svg.style.transform = `rotate(${rotation}deg)`;
      window.clearTimeout(spinTimer);
      spinTimer = window.setTimeout(async () => {
        const announcement = `You won ${UI.naira(result.prize_amount)}. The reward has been added to your available wallet balance.`;
        try { render(await api('/api/spin')); }
        catch (refreshError) {
          state.opportunities = state.opportunities.filter(item => item.id !== opportunity.id);
          state.eligible_spins = Math.max(0, Number(state.eligible_spins || 0) - (result.replayed ? 0 : 1));
          state.history.unshift({ id: opportunity.id, prize_amount: result.prize_amount, spun_at: result.spun_at });
          render(state);
        }
        $('#spinResult').textContent = announcement;
        busy = false;
        button.disabled = !state.opportunities.length || !state.eligible_spins;
        button.textContent = button.disabled ? 'No spins available' : 'Spin for a reward';
      }, 5200);
    } catch (error) {
      busy = false;
      button.disabled = !state.opportunities.length || !state.eligible_spins;
      button.textContent = button.disabled ? 'No spins available' : 'Spin for a reward';
      $('#spinResult').textContent = error.message || 'Could not complete this spin. Refresh and try again.';
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    if (!await UI.guard()) return;
    UI.mountHeader({ title: 'Spin & Win', back: 'dashboard.html' });
    UI.mountNav('spin.html');
    $('#spinButton').addEventListener('click', spin);
    try {
      if (!Store.live) throw new Error('Spin & Win requires a secure active account service.');
      render(await api('/api/spin'));
    } catch (error) {
      $('#eligibleCount').textContent = '—';
      $('#spinCountCaption').textContent = 'Eligibility unavailable';
      $('#spinResult').textContent = error.message || 'Spin service unavailable. Please try again later.';
      $('#spinButton').disabled = true;
      $('#spinButton').textContent = 'Spin service unavailable';
      $('#spinHistory').innerHTML = '<div class="spin-empty">Spin eligibility could not be loaded.</div>';
    }
    UI.bootOff();
  });
})();
