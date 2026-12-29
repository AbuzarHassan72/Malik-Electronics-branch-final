const rozState = {
  tab: 'all',
  scope: 'branch',
  start: '',
  end: '',
  categoryId: '',
  search: '',
  lastData: null,
};

function fmtIsoDate(d) {
  const o = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return o.toISOString().slice(0, 10);
}

function typeBadgeHTML(ev) {
  const lbl = escapeHtml(ev.label || 'Entry');
  if (ev.event_type === 'sale') return `<span class="roz-type-badge roz-type-sale">${lbl}</span>`;
  if (ev.event_type === 'purchase') return `<span class="roz-type-badge roz-type-purchase">${lbl}</span>`;
  if (ev.event_type === 'stock_in') return `<span class="roz-type-badge roz-type-stock">${lbl}</span>`;
  if (ev.event_type === 'branch_transfer') return `<span class="roz-type-badge roz-type-transfer">${lbl}</span>`;
  if (ev.event_type === 'location_move') return `<span class="roz-type-badge roz-type-move">${lbl}</span>`;
  if (ev.is_destructive) return `<span class="roz-type-badge roz-type-del">${lbl}</span>`;
  return `<span class="roz-type-badge roz-type-audit">${lbl}</span>`;
}

function qtyBadgeHTML(ev) {
  if (ev.event_type === 'branch_transfer') {
    const q = ev.transfer_qty || ev.qty_in || ev.qty_out || 0;
    const suffix = ev.qty_in ? 'received' : (ev.qty_out ? 'sent' : 'moved');
    return `<span class="roz-qty-pill roz-qty-tr">${q} ${suffix}</span>`;
  }
  if (ev.event_type === 'location_move') {
    const q = ev.move_qty || 0;
    return `<span class="roz-qty-pill roz-qty-move">${q} moved</span>`;
  }
  if (ev.qty_in > 0) {
    return `<span class="roz-qty-pill roz-qty-in">Added ${ev.qty_in}</span>`;
  }
  if (ev.qty_out > 0) {
    return `<span class="roz-qty-pill roz-qty-out">Sold ${ev.qty_out}</span>`;
  }
  return '<span class="roz-qty-pill roz-qty-na">Log</span>';
}

function renderMoneyCell(value, ev, unlocked) {
  const isFinancial = ['sale', 'purchase', 'stock_in', 'branch_transfer'].includes(ev.event_type);
  if (!isFinancial) return '<span style="color:#94a3b8;font-size:0.78rem;">N/A</span>';
  if (!unlocked || value === null || value === undefined) {
    return '<span class="roz-locked-pill">Locked</span>';
  }
  return UI.currencyHTML(value);
}

function renderRozResults(data) {
  const wrap = document.getElementById('roz-results');
  const events = data?.events || [];
  const daily = data?.daily_summary || [];
  const unlocked = Boolean(data?.can_view_prices);
  const summary = data?.summary || {};

  const title = document.getElementById('roz-results-title');
  if (title) {
    const extra = events.length < (data?.total_matched || 0) ? `, showing latest ${events.length}` : '';
    title.textContent = `Date-Wise Roznamcha (${data?.total_matched || 0} entries${extra})`;
  }

  const chip = document.getElementById('roz-range-chip');
  if (chip) {
    chip.textContent = summary.first_date_label
      ? `${summary.first_date_label} to ${summary.last_date_label}`
      : 'No matching dates';
  }

  const sub = document.getElementById('roz-range-subtitle');
  if (sub) {
    const scopeTxt = rozState.scope === 'all_branches' ? 'All Branches' : 'Current Branch';
    const searchTxt = rozState.search ? ` matching "${rozState.search}"` : '';
    sub.textContent = summary.first_date_label
      ? `${data?.total_matched || 0} entries · ${scopeTxt}${searchTxt} · ${summary.first_date_label} to ${summary.last_date_label} (PKT)`
      : `No entries found for ${scopeTxt}${searchTxt}.`;
  }

  if (!events.length) {
    wrap.innerHTML = '<div class="empty-state">No records matched your filter. Try clearing the search box, selecting All Time, or switching to All Branches Combined.</div>';
    return;
  }

  const byDate = {};
  events.forEach(ev => {
    const key = ev.date || 'Unknown';
    if (!byDate[key]) byDate[key] = [];
    byDate[key].push(ev);
  });

  const dailyMap = {};
  daily.forEach(d => { dailyMap[d.date] = d; });

  wrap.innerHTML = Object.keys(byDate).sort((a, b) => b.localeCompare(a)).map(dt => {
    const d = dailyMap[dt] || {};
    const dateHeading = d.date_label || dt;
    const rows = byDate[dt].map(ev => {
      const displayTime = ev.time_label || 'Time N/A';
      const titleText = [ev.company, ev.model].filter(Boolean).join(' ').trim() || ev.label || 'Record';
      const tags = [];
      if (ev.category_name) tags.push(`<span class="roz-tag">${escapeHtml(ev.category_name)}</span>`);
      if (ev.series) tags.push(`<span class="roz-tag">${escapeHtml(ev.series)}</span>`);
      if (ev.color) tags.push(`<span class="roz-tag">Color: ${escapeHtml(ev.color)}</span>`);
      if (ev.location && ev.event_type !== 'branch_transfer') {
        tags.push(`<span class="roz-tag loc">${escapeHtml(ev.location)}</span>`);
      }
      const actionLine = ev.action_summary ? `<div class="roz-action-note">${escapeHtml(ev.action_summary)}</div>` : '';
      const noteLine = ev.notes ? `<div class="roz-party-note">${escapeHtml(ev.notes)}</div>` : '';

      const rateSub = (unlocked && ev.unit_rate !== null && ev.unit_rate !== undefined && ['sale', 'purchase', 'stock_in', 'branch_transfer'].includes(ev.event_type) && ev.total_amount !== ev.unit_rate)
        ? `<div class="roz-rate-inline">@ ${UI.currencyHTML(ev.unit_rate)}</div>`
        : '';
      const totalCellHtml = renderMoneyCell(ev.total_amount, ev, unlocked);
      return `
        <tr class="roz-entry-row ${ev.is_destructive ? 'roz-del-row' : ''}">
          <td class="roz-c-time">
            <div class="roz-time-main">${escapeHtml(displayTime)}</div>
            <div class="roz-branch-sub">${escapeHtml(ev.branch_name || '')}</div>
          </td>
          <td class="roz-c-type">
            ${typeBadgeHTML(ev)}
            <div class="roz-ref-sub">${escapeHtml(ev.reference_no || '')}</div>
          </td>
          <td class="roz-c-item">
            <div class="roz-item-title">${escapeHtml(titleText)}</div>
            ${tags.length ? `<div class="roz-tag-list">${tags.join('')}</div>` : ''}
            ${actionLine}
          </td>
          <td class="roz-c-qty">${qtyBadgeHTML(ev)}</td>
          <td class="roz-c-rate price-safe-box" style="white-space:nowrap;">${renderMoneyCell(ev.unit_rate, ev, unlocked)}</td>
          <td class="roz-c-total price-safe-box" style="white-space:nowrap;font-weight:800;">${totalCellHtml}${rateSub}</td>
          <td class="roz-c-party">
            <div class="roz-party-main">${escapeHtml(ev.party || 'N/A')}</div>
            ${noteLine}
          </td>
        </tr>
      `;
    }).join('');

    const dayPills = [];
    if (d.units_in) dayPills.push(`<span class="roz-day-pill in">Added ${d.units_in}</span>`);
    if (d.units_out) dayPills.push(`<span class="roz-day-pill out">Out ${d.units_out}</span>`);
    if (d.sales_count) {
      const amtTxt = unlocked && d.sales_amount ? ` (Rs ${Number(d.sales_amount).toLocaleString()})` : '';
      dayPills.push(`<span class="roz-day-pill">Sales: ${d.sales_count}${amtTxt}</span>`);
    }
    if (d.transfers_count) dayPills.push(`<span class="roz-day-pill">Transfers: ${d.transfers_count}</span>`);
    if (d.moves_count) dayPills.push(`<span class="roz-day-pill">Moves: ${d.moves_count}</span>`);
    if (d.deletions_count) dayPills.push(`<span class="roz-day-pill del">Deleted/Reversed: ${d.deletions_count}</span>`);

    return `
      <div class="roz-day-block">
        <div class="roz-day-head">
          <span class="roz-day-title">${escapeHtml(dateHeading)}</span>
          <div class="roz-day-pills">${dayPills.join('')}</div>
        </div>
        <div class="roz-table-wrap">
          <table class="roz-table">
            <thead>
              <tr>
                <th>Time &amp; Branch</th>
                <th>Action &amp; Ref</th>
                <th>Product &amp; Full Details</th>
                <th>Quantity</th>
                <th>Rate</th>
                <th>Total</th>
                <th>Party &amp; Notes</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;
  }).join('');

  if (typeof UI !== 'undefined' && typeof UI.applyPricePrivacy === 'function') {
    UI.applyPricePrivacy();
  }
}

async function loadRoznamcha() {
  const wrap = document.getElementById('roz-results');
  if (wrap) wrap.innerHTML = '<div class="empty-state">Loading complete ledger...</div>';
  const q = buildQuery({
    start_date: rozState.start || undefined,
    end_date: rozState.end || undefined,
    event_type: rozState.tab,
    scope: rozState.scope,
    category_id: rozState.categoryId || undefined,
    search: rozState.search || undefined,
  });
  try {
    const data = await API.get(`/api/history/roznamcha?${q}`, { skipCache: true });
    rozState.lastData = data;
    renderRozResults(data);
  } catch (err) {
    if (wrap) {
      wrap.innerHTML = `<div class="empty-state">Failed to load history: ${escapeHtml(err.message || 'Error')}</div>`;
    }
  }
}

function exportRozCsv() {
  const evs = rozState.lastData?.events || [];
  if (!evs.length) {
    alert('No records to export.');
    return;
  }
  const cols = [
    'date_label', 'time_label', 'branch_name', 'label', 'reference_no',
    'category_name', 'company', 'series', 'model', 'color', 'location',
    'qty_in', 'qty_out', 'unit_rate', 'total_amount', 'party', 'action_summary', 'notes',
  ];
  const esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const csvLines = [cols.join(',')].concat(evs.map(e => cols.map(c => esc(e[c])).join(',')));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' }));
  a.download = `malik-roznamcha-${rozState.start || 'all'}-to-${rozState.end || 'today'}.csv`;
  a.click();
}

document.addEventListener('DOMContentLoaded', async () => {
  const user = await requireAuth();
  if (!user) return;

  const cats = await API.get('/api/categories').catch(() => []);
  UI.populateSelect(document.getElementById('roz-category'), cats, { includeAll: true, allLabel: 'All Categories' });

  document.querySelectorAll('[data-roz-tab]').forEach(btn => {
    btn.addEventListener('click', async () => {
      document.querySelectorAll('[data-roz-tab]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      rozState.tab = btn.dataset.rozTab;
      await loadRoznamcha();
    });
  });

  document.querySelectorAll('[data-roz-preset]').forEach(btn => {
    btn.addEventListener('click', async () => {
      document.querySelectorAll('[data-roz-preset]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const p = btn.dataset.rozPreset;
      const now = new Date();
      let s = '';
      let e = '';
      if (p === 'today') {
        s = e = fmtIsoDate(now);
      } else if (p === 'yesterday') {
        const y = new Date(now.getTime() - 86400000);
        s = e = fmtIsoDate(y);
      } else if (p === '7d') {
        s = fmtIsoDate(new Date(now.getTime() - 6 * 86400000));
        e = fmtIsoDate(now);
      } else if (p === 'month') {
        s = fmtIsoDate(new Date(now.getFullYear(), now.getMonth(), 1));
        e = fmtIsoDate(now);
      } else if (p === 'year') {
        s = fmtIsoDate(new Date(now.getFullYear(), 0, 1));
        e = fmtIsoDate(now);
      }
      rozState.start = s;
      rozState.end = e;
      document.getElementById('roz-start').value = s;
      document.getElementById('roz-end').value = e;
      await loadRoznamcha();
    });
  });

  document.getElementById('roz-scope')?.addEventListener('change', async (e) => {
    rozState.scope = e.target.value;
    await loadRoznamcha();
  });

  document.getElementById('roz-category')?.addEventListener('change', async (e) => {
    rozState.categoryId = e.target.value;
    await loadRoznamcha();
  });

  ['roz-start', 'roz-end'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', async () => {
      rozState.start = document.getElementById('roz-start').value;
      rozState.end = document.getElementById('roz-end').value;
      document.querySelectorAll('[data-roz-preset]').forEach(b => b.classList.remove('active'));
      await loadRoznamcha();
    });
  });

  let searchTimer = null;
  document.getElementById('roz-search')?.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      rozState.search = e.target.value.trim();
      await loadRoznamcha();
    }, 300);
  });

  document.getElementById('roz-filter-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearTimeout(searchTimer);
    rozState.search = document.getElementById('roz-search').value.trim();
    rozState.categoryId = document.getElementById('roz-category').value;
    rozState.start = document.getElementById('roz-start').value;
    rozState.end = document.getElementById('roz-end').value;
    await loadRoznamcha();
  });

  document.getElementById('btn-roz-reset')?.addEventListener('click', async () => {
    clearTimeout(searchTimer);
    rozState.start = '';
    rozState.end = '';
    rozState.search = '';
    rozState.categoryId = '';
    rozState.tab = 'all';
    rozState.scope = 'branch';
    document.getElementById('roz-filter-form')?.reset();
    document.getElementById('roz-scope').value = 'branch';
    document.querySelectorAll('[data-roz-tab]').forEach(b => b.classList.toggle('active', b.dataset.rozTab === 'all'));
    document.querySelectorAll('[data-roz-preset]').forEach(b => b.classList.toggle('active', b.dataset.rozPreset === 'all'));
    await loadRoznamcha();
  });

  document.getElementById('btn-roz-csv')?.addEventListener('click', exportRozCsv);
  document.getElementById('btn-roz-print')?.addEventListener('click', () => window.print());

  await loadRoznamcha();
});
