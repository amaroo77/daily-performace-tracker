(function (global) {
  'use strict';

  const { escapeHtml } = global.AppUtils;

  function renderEmptyChart(message) {
    return `<div class="form-hint" style="padding: 24px 0; text-align: center;">${escapeHtml(message)}</div>`;
  }

  /**
   * Renders a clean SVG Line Chart for values 0..100.
   */
  function renderLineChart(points, options = {}) {
    if (!points || points.length === 0) {
      return renderEmptyChart(options.emptyText || 'No finalized data yet.');
    }
    const width = 640;
    const height = 220;
    const padL = 38;
    const padR = 16;
    const padT = 16;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const gridLines = [0, 25, 50, 75, 100].map((v) => {
      const y = padT + plotH - (v / 100) * plotH;
      return `
        <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="var(--border)" stroke-dasharray="3 3" />
        <text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="var(--text-muted)">${v}%</text>
      `;
    }).join('');

    const coords = points.map((pt, idx) => {
      const x = points.length === 1
        ? padL + plotW / 2
        : padL + (idx / (points.length - 1)) * plotW;
      const y = padT + plotH - (Math.max(0, Math.min(100, pt.value)) / 100) * plotH;
      return { x, y, pt };
    });

    const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const areaD = coords.length > 1
      ? `${pathD} L ${coords[coords.length - 1].x.toFixed(1)} ${padT + plotH} L ${coords[0].x.toFixed(1)} ${padT + plotH} Z`
      : '';

    const dots = coords.map((c) => `
      <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4" fill="var(--accent)" stroke="var(--bg-surface)" stroke-width="1.5">
        <title>${escapeHtml(c.pt.date || c.pt.label)}: ${c.pt.value}%</title>
      </circle>
    `).join('');

    const step = Math.max(1, Math.ceil(points.length / 6));
    const xLabels = coords
      .filter((_, i) => i % step === 0 || i === coords.length - 1)
      .map((c) => `
        <text x="${c.x.toFixed(1)}" y="${height - 10}" text-anchor="middle" font-size="10" fill="var(--text-muted)">${escapeHtml(c.pt.label || c.pt.date)}</text>
      `).join('');

    return `
      <div class="chart-box">
        <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(options.title || 'Performance trend chart')}">
          ${gridLines}
          ${areaD ? `<path d="${areaD}" fill="var(--accent)" opacity="0.12"></path>` : ''}
          ${coords.length > 1 ? `<path d="${pathD}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"></path>` : ''}
          ${dots}
          ${xLabels}
        </svg>
      </div>
    `;
  }

  /**
   * Renders a clean SVG Bar Chart for categories or items (0..100).
   */
  function renderBarChart(items, options = {}) {
    if (!items || items.length === 0) {
      return renderEmptyChart(options.emptyText || 'No data available.');
    }
    const width = 640;
    const height = 230;
    const padL = 38;
    const padR = 16;
    const padT = 20;
    const padB = 42;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const gridLines = [0, 25, 50, 75, 100].map((v) => {
      const y = padT + plotH - (v / 100) * plotH;
      return `
        <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="var(--border)" stroke-dasharray="3 3" />
        <text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="var(--text-muted)">${v}%</text>
      `;
    }).join('');

    const slotW = plotW / items.length;
    const barW = Math.min(44, Math.max(14, slotW * 0.56));

    const bars = items.map((item, idx) => {
      const val = Math.max(0, Math.min(100, item.value));
      const h = (val / 100) * plotH;
      const x = padL + idx * slotW + (slotW - barW) / 2;
      const y = padT + plotH - h;
      const label = item.label.length > 12 ? `${item.label.slice(0, 11)}…` : item.label;
      return `
        <g>
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="var(--accent)">
            <title>${escapeHtml(item.label)}: ${val}%</title>
          </rect>
          <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="600" fill="var(--text-primary)">${val}%</text>
          <text x="${(x + barW / 2).toFixed(1)}" y="${height - 14}" text-anchor="middle" font-size="10" fill="var(--text-muted)">${escapeHtml(label)}</text>
        </g>
      `;
    }).join('');

    return `
      <div class="chart-box">
        <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(options.title || 'Bar chart')}">
          ${gridLines}
          ${bars}
        </svg>
      </div>
    `;
  }

  /**
   * Renders a grouped comparison bar chart (Current vs Previous).
   */
  function renderComparisonChart(comparisons) {
    const valid = comparisons.filter((c) => c.current !== null || c.previous !== null);
    if (valid.length === 0) {
      return renderEmptyChart('Finalize days across periods to compare historical performance.');
    }
    const width = 640;
    const height = 230;
    const padL = 38;
    const padR = 16;
    const padT = 26;
    const padB = 42;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const gridLines = [0, 25, 50, 75, 100].map((v) => {
      const y = padT + plotH - (v / 100) * plotH;
      return `
        <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="var(--border)" stroke-dasharray="3 3" />
        <text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="var(--text-muted)">${v}%</text>
      `;
    }).join('');

    const slotW = plotW / comparisons.length;
    const barW = 28;
    const gap = 8;

    const groups = comparisons.map((c, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const curVal = c.current ?? 0;
      const prevVal = c.previous ?? 0;
      const curH = (curVal / 100) * plotH;
      const prevH = (prevVal / 100) * plotH;
      const prevX = cx - barW - gap / 2;
      const curX = cx + gap / 2;

      return `
        <g>
          <rect x="${prevX.toFixed(1)}" y="${(padT + plotH - prevH).toFixed(1)}" width="${barW}" height="${prevH.toFixed(1)}" rx="4" fill="var(--border-strong)">
            <title>${escapeHtml(c.previousLabel)}: ${c.previous !== null ? `${c.previous}%` : 'N/A'}</title>
          </rect>
          <text x="${(prevX + barW / 2).toFixed(1)}" y="${(padT + plotH - prevH - 5).toFixed(1)}" text-anchor="middle" font-size="10" fill="var(--text-muted)">${c.previous !== null ? `${c.previous}%` : 'N/A'}</text>

          <rect x="${curX.toFixed(1)}" y="${(padT + plotH - curH).toFixed(1)}" width="${barW}" height="${curH.toFixed(1)}" rx="4" fill="var(--accent)">
            <title>${escapeHtml(c.currentLabel)}: ${c.current !== null ? `${c.current}%` : 'N/A'}</title>
          </rect>
          <text x="${(curX + barW / 2).toFixed(1)}" y="${(padT + plotH - curH - 5).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="600" fill="var(--text-primary)">${c.current !== null ? `${c.current}%` : 'N/A'}</text>

          <text x="${cx.toFixed(1)}" y="${height - 14}" text-anchor="middle" font-size="11" font-weight="500" fill="var(--text-secondary)">${escapeHtml(c.label)}</text>
        </g>
      `;
    }).join('');

    return `
      <div class="chart-box">
        <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Historical period comparison chart">
          <g transform="translate(${padL}, 10)">
            <rect x="0" y="-8" width="10" height="10" rx="2" fill="var(--border-strong)"></rect>
            <text x="15" y="1" font-size="10" fill="var(--text-muted)">Previous Period</text>
            <rect x="110" y="-8" width="10" height="10" rx="2" fill="var(--accent)"></rect>
            <text x="125" y="1" font-size="10" fill="var(--text-muted)">Current Period</text>
          </g>
          ${gridLines}
          ${groups}
        </svg>
      </div>
    `;
  }

  global.AppCharts = {
    renderLineChart,
    renderBarChart,
    renderComparisonChart
  };
})(window);
