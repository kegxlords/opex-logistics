/* ============================================================
   Tranex — VIP package catalogue
   Uses the existing Store.rent flow and purchase rules unchanged.
   ============================================================ */
(function () {
  'use strict';
  const { icon, esc, naira, toast, confirmSheet, imgWithFallback } = UI;
  const CFG = window.PINNACLE;
  const unitImg = unit => imgWithFallback(unit.image_url || CFG.IMAGES.units[unit.slug], Store.facade(unit.slug, unit.name.length * 7), unit.name);

  function paintUnits() {
    const root = document.getElementById('units');
    if (!root) return;
    const list = Store.units();
    const count = document.getElementById('packageCount');
    if (count) count.textContent = String(list.length);

    if (!list.length) {
      root.innerHTML = `<div class="card"><div class="empty">
        <div class="empty-art">${icon('building')}</div>
        <b>No packages available</b>
        <p>Management has not released a package yet. Check back shortly.</p>
      </div></div>`;
      return;
    }

    root.innerHTML = list.map(unit => {
      const purchaseLimit = Number(unit.purchase_limit || 0);
      const limited = purchaseLimit > 0 && purchaseLimit < 2147483647;
      const left = limited ? Math.max(0, purchaseLimit - Store.ownedCount(unit.id)) : null;
      const live = unit.status === 'live';
      const capped = live && limited && !left;
      const duration = Number(unit.duration_days || 0);
      const daily = Number(unit.daily_yield || 0);
      const total = daily * duration;
      return `<article class="unit rise ${capped ? 'unit--capped' : ''}">
        <div class="unit-img">${unitImg(unit)}<span class="ribbon">${esc(unit.tier || unit.name)}</span></div>
        <div class="unit-body">
          <div class="unit-top">
            <h3 class="unit-name">${esc(unit.name)}</h3>
            <span class="tag tag--${live ? 'live' : 'soon'}">${live ? 'Live' : 'Upcoming'}</span>
          </div>
          <div class="unit-specs"><span class="chip">${icon('clock')} ${duration}-day cycle</span></div>
          <div class="unit-econ">
            <div class="econ"><span class="k">Package amount</span><span class="v c-blue">${naira(unit.price)}</span></div>
            <div class="econ"><span class="k">Daily earnings</span><span class="v c-green">${naira(daily)}</span></div>
            <div class="econ"><span class="k">Cycle</span><span class="v">${duration} days</span></div>
            <div class="econ"><span class="k">Total earnings</span><span class="v c-pink">${naira(total)}</span></div>
          </div>
          <div class="unit-foot">
            <span class="limit">${live ? (limited ? `<b>${left}</b> of ${purchaseLimit} available` : 'Available') : 'Opens soon'}</span>
            <button class="btn btn--${live && !capped ? 'primary' : 'ghost'} btn--sm" type="button" data-rent="${unit.id}" ${(!live || capped) ? 'disabled' : ''}>
              ${live ? (capped ? 'Limit reached' : 'Choose package') : 'Upcoming'}
            </button>
          </div>
        </div>
      </article>`;
    }).join('');

    root.querySelectorAll('[data-rent]').forEach(button => button.addEventListener('click', () => rentFlow(button.dataset.rent)));
    [...root.querySelectorAll('.unit')].forEach((element, index) => { element.style.animationDelay = (0.04 * index) + 's'; });
  }

  function rentFlow(id) {
    const unit = Store.unit(id);
    const wallet = Store.wallet();
    if (!unit) return;
    const duration = Number(unit.duration_days || 0);
    const daily = Number(unit.daily_yield || 0);
    const total = daily * duration;
    confirmSheet({
      title: 'Confirm package',
      confirmText: 'Choose ' + unit.name + ' for ' + naira(unit.price),
      kind: 'primary',
      body: `
        <div style="display:flex;gap:12px;align-items:center;margin-bottom:14px">
          <div class="lease-thumb">${unitImg(unit)}</div>
          <div><b class="dsp" style="font-size:15px">${esc(unit.name)}</b>
            <div class="c-muted" style="font-size:12px;font-weight:600">${esc(unit.tier || unit.name)} · ${duration}-day cycle</div></div>
        </div>
        <div class="total-box">
          <div class="kv"><span class="k">Package amount</span><span class="v">${naira(unit.price)}</span></div>
          <div class="kv"><span class="k">Daily earnings</span><span class="v c-green">${naira(daily)}</span></div>
          <div class="kv"><span class="k">Cycle</span><span class="v">${duration} days</span></div>
          <div class="kv"><span class="k">Total earnings</span><span class="v c-pink">${naira(total)}</span></div>
          <div class="kv grand"><span class="k">Balance after package</span><span class="v">${naira(Math.max(0, wallet.balance - wallet.locked - unit.price))}</span></div>
        </div>
        <p class="c-muted" style="font-size:12px;font-weight:600">Daily earnings are scheduled every 24 hours for ${duration} days. Track this package in your account.</p>`,
      onConfirm: async () => {
        const result = await Store.rent(id);
        toast(result.unit.name + ' selected', 'ok', {
          sub: 'Daily earnings scheduled · view your account for progress',
          undo: () => { Store.undo(); paintUnits(); toast('Package selection reversed', 'info'); }
        });
        paintUnits();
      }
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const session = await UI.guard();
    if (!session) return;
    Store.sweep();
    UI.mountHeader({ title: 'Packages' });
    UI.mountNav('packages.html');
    paintUnits();
    UI.bootOff();
  });
})();
