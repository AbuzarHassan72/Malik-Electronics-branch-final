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

function badgeForEvent(ev) {
  if (ev.event_type === 'sale') {
    return '<span class="badge success">SALE</span>';
  }
  if (ev.event_type === 'purchase') {
    return '<span class="badge info">PURCHASE</span>';
  }
  if (ev.event_type === 'stock_in') {
    return '<span class="badge info" style="background:#dbeafe;color:#1e40af;">STOCK IN</span>';
  }
  if (ev.event_type === 'branch_transfer') {
    return `<span class="badge warning" style="background:#fef3c7;color:#92400e;">${escapeHtml(ev.label || 'TRANSFER')}</span>`;
  }
  if (ev.event_type === 'location_move') {
    return '<span class="badge" style="background:#f3e8ff;color:#6b21a8;">MOVE</span>';
  }
  return `<span class="badge ${ev.is_destructive ? 'danger' : 'warning'}">${escapeHtml(ev.label || 'AUDIT')}</span>`;
}

function renderRozKPIs(s, unlocked) {
  const wrap = document.getElementById('roz-kpis');
  if (!wrap || !s) return;

  const cards = [
    ['Total Records', s.total_events || 0, false],
    ['Total Stock IN', `+${s.total_units_in || 0}`, false],
    ['Total Stock OUT', `-${s.total_units_out || 0}`, false],
    ['Net Units (IN - OUT)', s.net_units || 0, false],
    [`Sales (${s.sales_count || 0})`, unlocked ? UI.currencyHTML(s.sales_amount || 0) : 'Rs ****', true],
    [`Stock In (${s.purchase_count || 0})`, `${s.purchase_units || 0} units`, false],
    ['Branch Transfers', `${s.transfer_count || 0} (${s.transfer_units || 0} u)`, false],
    ['Deletions / Reversals', s.deletion_count || 0, false],
  ];

  wrap.innerHTML = cards.map(([label, val, isMoney]) => `
    <div class="kpi-box ${isMoney ? 'price-safe-box' : ''}">
      <div class="label">${label}</div>
      <div class="value">${val}</div>
    </div>
  `).join('');

  const sub = document.getElementById('roz-range-subtitle');
  if (sub) {
    const searchNote = rozState.search ? ` | Search: "${rozState.search}"` : '';
    sub.textContent = s.first_date
      ? `Showing records from ${s.first_date} to ${s.last_date} (${s.total_events} total entries)${searchNote}.`
      : `No records found for selected filters${searchNote}.`;
  }
}

function renderRozResults(data) {
  const wrap = document.getElementById('roz-results');
  const events = data?.events || [];
  const daily = data?.daily_summary || [];
  const unlocked = Boolean(data?.can_view_prices);

  const title = document.getElementById('roz-results-title');
  if (title) {
    const extra = events.length < (data?.total_matched || 0) ? `, showing latest ${events.length}` : '';
    title.textContent = `Date-Wise Roznamcha (${data?.total_matched || 0} records${extra})`;
  }

  if (!events.length) {
    wrap.innerHTML = '<div class="empty-state">No records matched your filter. Try clearing dates, changing search text, or switching to All Branches.</div>';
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
    const rows = byDate[dt].map(ev => {
      const timeStr = (ev.timestamp || '').slice(11, 16);
      let qtyCell = '-';
      if (ev.event_type === 'branch_transfer') {
        qtyCell = `<strong>${ev.qty_in ? '+' + ev.qty_in : (ev.qty_out ? '-' + ev.qty_out : ev.transfer_qty || 0)}</strong>`;
      } else if (ev.event_type === 'location_move') {
        qtyCell = `<strong>${ev.move_qty || 0}</strong>`;
      } else if (ev.qty_in) {
        qtyCell = `<span class="roz-in">+${ev.qty_in}</span>`;
      } else if (ev.qty_out) {
        qtyCell = `<span class="roz-out">-${ev.qty_out}</span>`;
      }

      const rateCell = (ev.unit_rate === null || ev.unit_rate === undefined)
        ? '-'
        : (unlocked ? UI.currencyHTML(ev.unit_rate) : 'Rs ****');
      const amtCell = (ev.total_amount === null || ev.total_amount === undefined)
        ? '-'
        : (unlocked ? UI.currencyHTML(ev.total_amount) : 'Rs ****');

      const metaParts = [ev.category_name, ev.color, ev.location].filter(Boolean).map(escapeHtml).join(' · ');

      return `
        <tr class="${ev.is_destructive ? 'roz-del-row' : ''}">
          <td>
            <strong>${escapeHtml(timeStr || '--')}</strong>
            <div style="font-size:.75rem;color:var(--muted);">${escapeHtml(ev.branch_name || '')}</div>
          </td>
          <td>
            ${badgeForEvent(ev)}
            <div style="font-size:.74rem;color:var(--muted);margin-top:3px;">${escapeHtml(ev.reference_no || '')}</div>
          </td>
          <td>
            <strong>${escapeHtml(ev.company ? ev.company + ' ' : '')}${escapeHtml(ev.model || '')}</strong>
            <div style="font-size:.77rem;color:var(--muted);">${metaParts}</div>
          </td>
          <td>${qtyCell}</td>
          <td class="price-safe-box">${rateCell}</td>
          <td class="price-safe-box"><strong>${amtCell}</strong></td>
          <td>
            ${escapeHtml(ev.party || '-')}
            ${ev.notes ? `<div style="font-size:.75rem;color:var(--muted);">${escapeHtml(ev.notes)}</div>` : ''}
          </td>
        </tr>
      `;
    }).join('');

    const salesAmtText = unlocked && d.sales_amount ? ` (Rs ${Number(d.sales_amount).toLocaleString()})` : '';
    const delBadge = d.deletions_count ? `<span style="color:#fca5a5;">Deleted/Rev: ${d.deletions_count}</span>` : '';

    return `
      <div class="roz-day-block">
        <div class="roz-day-head">
          <span>${escapeHtml(dt)}</span>
          <div class="roz-day-pills">
            <span>IN: +${d.units_in || 0}</span>
            <span>OUT: -${d.units_out || 0}</span>
            <span>Sales: ${d.sales_count || 0}${salesAmtText}</span>
            <span>Transfers: ${d.transfers_count || 0}</span>
            <span>Moves: ${d.moves_count || 0}</span>
            ${delBadge}
          </div>
        </div>
        <div class="roz-table-wrap">
          <table class="roz-table">
            <thead>
              <tr>
                <th>Time / Branch</th>
                <th>Type / Ref</th>
                <th>Item / Color / Location</th>
                <th>Qty</th>
                <th>Rate</th>
                <th>Total</th>
                <th>Party / Notes</th>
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
  if (wrap) wrap.innerHTML = '<div class="empty-state">Loading complete history...</div>';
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
    renderRozKPIs(data.summary, data.can_view_prices);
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
    'date', 'timestamp', 'branch_name', 'label', 'reference_no',
    'category_name', 'company', 'model', 'color', 'location',
    'qty_in', 'qty_out', 'unit_rate', 'total_amount', 'party', 'notes',
  ];
  const esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const csvLines = [cols.join(',')].concat(evs.map(e => cols.map(c => esc(e[c])).join(',')));
  const csv = csvLines.join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  a.download = `malik-roznamcha-${rozState.start || 'day1'}-to-${rozState.end || 'now'}.csv`;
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
      document.querySelectorAll('[data-roz-preset]').forEach(b => { b.className = 'btn-ghost small'; });
      btn.className = 'btn small';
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
    document.getElementById('roz-filter-form')?.reset();
    document.querySelectorAll('[data-roz-tab]').forEach(b => b.classList.toggle('active', b.dataset.rozTab === 'all'));
    document.querySelectorAll('[data-roz-preset]').forEach(b => {
      b.className = b.dataset.rozPreset === 'all' ? 'btn small' : 'btn-ghost small';
    });
    await loadRoznamcha();
  });

  document.getElementById('btn-roz-csv')?.addEventListener('click', exportRozCsv);
  document.getElementById('btn-roz-print')?.addEventListener('click', () => window.print());

  await loadRoznamcha();
});
