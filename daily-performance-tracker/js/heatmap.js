(function (global) {
  'use strict';

  const {
    MONTHS_SHORT,
    toLocalDateStr,
    daysInYear,
    formatShortDate,
    escapeHtml
  } = global.AppUtils;

  const { evaluateDate } = global.AppEngine;

  function getHeatmapCellClass(evalRes) {
    if (!evalRes || evalRes.scheduledCount === 0 || evalRes.overallScore === null) {
      return 'hm-blank';
    }
    const s = evalRes.overallScore;
    if (s <= 0) return 'hm-zero';
    if (s <= 20) return 'hm-l1';
    if (s <= 40) return 'hm-l2';
    if (s <= 60) return 'hm-l3';
    if (s <= 80) return 'hm-l4';
    return 'hm-l5';
  }

  /**
   * Renders a full-year GitHub-style contribution heatmap (365 or 366 days).
   */
  function renderYearHeatmap({ year, categories, habits, dailyRecordsMap, selectedDate }) {
    const totalDays = daysInYear(year);
    const jan1 = new Date(year, 0, 1);
    const startPad = jan1.getDay();
    const todayStr = toLocalDateStr();

    const cells = [];
    for (let i = 0; i < startPad; i++) {
      cells.push('<span class="hm-cell hm-pad" aria-hidden="true"></span>');
    }

    const monthStartCols = new Map();
    for (let dayIdx = 0; dayIdx < totalDays; dayIdx++) {
      const d = new Date(year, 0, 1 + dayIdx);
      const dateStr = toLocalDateStr(d);
      const colIdx = Math.floor((startPad + dayIdx) / 7);
      if (d.getDate() === 1 && !monthStartCols.has(d.getMonth())) {
        monthStartCols.set(d.getMonth(), colIdx);
      }

      const rec = dailyRecordsMap.get(dateStr) || null;
      let cls = 'hm-blank';
      let titleText = `${formatShortDate(dateStr)}: No record`;

      if (rec) {
        const evalRes = evaluateDate(dateStr, categories, habits, rec);
        cls = getHeatmapCellClass(evalRes);
        if (evalRes.overallScore !== null) {
          titleText = `${formatShortDate(dateStr)} • ${evalRes.overallScore}% (${evalRes.recordedCount}/${evalRes.scheduledCount} recorded)`;
        }
      } else if (dateStr === todayStr) {
        const evalRes = evaluateDate(dateStr, categories, habits, null);
        if (evalRes.scheduledCount > 0) {
          cls = 'hm-zero';
          titleText = `${formatShortDate(dateStr)} • Today: 0% (0/${evalRes.scheduledCount} recorded)`;
        }
      }

      const selectedCls = selectedDate === dateStr ? ' hm-selected' : '';
      cells.push(
        `<button type="button" class="hm-cell ${cls}${selectedCls}" data-hm-date="${dateStr}" title="${escapeHtml(titleText)}" aria-label="${escapeHtml(titleText)}"></button>`
      );
    }

    const totalCols = Math.ceil((startPad + totalDays) / 7);
    const monthLabels = [];
    for (let col = 0; col < totalCols; col++) {
      let label = '';
      for (const [mIdx, mCol] of monthStartCols.entries()) {
        if (mCol === col) {
          label = MONTHS_SHORT[mIdx];
          break;
        }
      }
      monthLabels.push(`<span class="heatmap-month-label">${label}</span>`);
    }

    return `
      <div class="heatmap-wrapper">
        <div class="heatmap-container">
          <div class="heatmap-months">${monthLabels.join('')}</div>
          <div class="heatmap-body">
            <div class="heatmap-weekdays" aria-hidden="true">
              <span></span>
              <span>Mon</span>
              <span></span>
              <span>Wed</span>
              <span></span>
              <span>Fri</span>
              <span></span>
            </div>
            <div class="heatmap-grid">${cells.join('')}</div>
          </div>
        </div>
      </div>
      <div class="heatmap-legend">
        <span>${totalDays} days in ${year}${totalDays === 366 ? ' (Leap Year)' : ''}</span>
        <div class="legend-scale">
          <span>Blank</span>
          <span class="legend-box" style="background: var(--hm-empty); border-color: var(--hm-empty-border);" title="No scheduled habits / no record"></span>
          <span>0%</span>
          <span class="legend-box" style="background: var(--hm-zero);" title="0%"></span>
          <span>1–100%</span>
          <span class="legend-box" style="background: var(--hm-l1);" title="1–20%"></span>
          <span class="legend-box" style="background: var(--hm-l2);" title="21–40%"></span>
          <span class="legend-box" style="background: var(--hm-l3);" title="41–60%"></span>
          <span class="legend-box" style="background: var(--hm-l4);" title="61–80%"></span>
          <span class="legend-box" style="background: var(--hm-l5);" title="81–100%"></span>
        </div>
      </div>
    `;
  }

  global.AppHeatmap = {
    renderYearHeatmap
  };
})(window);
