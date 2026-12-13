(function (global) {
  'use strict';

  const { toLocalDateStr, formatDisplayDate, formatPct, getPerformanceColor, escapeHtml } = global.AppUtils;
  const { evaluateDate } = global.AppEngine;
  const { renderYearHeatmap } = global.AppHeatmap;

  function renderHistory(container, state, actions, params = {}) {
    const todayStr = toLocalDateStr();
    const currentYear = new Date().getFullYear();
    const selectedDate = params.date || state.selectedHistoryDate || todayStr;
    const selectedYear = params.year || state.selectedHistoryYear || Number(selectedDate.slice(0, 4)) || currentYear;

    state.selectedHistoryDate = selectedDate;
    state.selectedHistoryYear = selectedYear;

    const yearSet = new Set([currentYear - 2, currentYear - 1, currentYear, currentYear + 1, 2024, 2028, selectedYear]);
    for (const r of state.dailyRecords) {
      yearSet.add(Number(r.date.slice(0, 4)));
    }
    const years = Array.from(yearSet).sort((a, b) => b - a);

    const rec = state.dailyRecordsMap.get(selectedDate) || null;
    const evalRes = evaluateDate(selectedDate, state.categories, state.habits, rec);
    const activeCats = evalRes.categorySummaries.filter((c) => c.scheduledCount > 0);
    const liveHabitIds = new Set(state.habits.map((h) => h.id));

    const detailHtml = activeCats.length > 0
      ? activeCats.map((cat) => {
          const rows = cat.items.map((item) => {
            const r = item.record;
            const col = r ? getPerformanceColor(r.percentage, r.color) : 'var(--perf-0)';
            const optText = r ? escapeHtml(r.selectedLabel) : 'Unselected (0%)';
            const pctVal = r ? `${r.percentage}%` : '0%';
            const canEditInline = liveHabitIds.has(item.habitId);

            return `
              <tr>
                <td>
                  <div style="display:flex; align-items:center; gap:8px;">
                    <span class="score-swatch" style="background:${col};"></span>
                    <strong>${escapeHtml(item.habitName)}</strong>
                  </div>
                </td>
                <td>${optText}</td>
                <td><span class="badge">${pctVal}</span></td>
                <td style="text-align:right;">
                  ${canEditInline ? `<button type="button" class="btn btn-xs" data-hist-score="${escapeHtml(item.habitId)}">Change</button>` : '<span class="form-hint">Archived</span>'}
                </td>
              </tr>
            `;
          }).join('');

          return `
            <div style="margin-bottom: 18px;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 8px;">
                <h4 style="margin:0; font-size:0.96rem;">${escapeHtml(cat.categoryName)}</h4>
                <span class="badge">${formatPct(cat.score)}</span>
              </div>
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Habit</th>
                    <th>Selected Option</th>
                    <th>Score</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>${rows}</tbody>
              </table>
            </div>
          `;
        }).join('')
      : `<p class="form-hint">No habits were scheduled or recorded on this date.</p>`;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Performance History</h1>
          <p class="page-subtitle">Yearly contribution heatmap and daily record editor</p>
        </div>
        <div class="header-actions">
          <button class="btn btn-sm" id="hist-prev-year">&larr; ${selectedYear - 1}</button>
          <select class="select" id="hist-year-select" style="width: auto; padding: 6px 10px;" aria-label="Select year">
            ${years.map((y) => `<option value="${y}"${y === selectedYear ? ' selected' : ''}>${y}</option>`).join('')}
          </select>
          <button class="btn btn-sm" id="hist-next-year">${selectedYear + 1} &rarr;</button>
        </div>
      </div>

      <section class="card" style="margin-bottom: 20px;">
        ${renderYearHeatmap({
          year: selectedYear,
          categories: state.categories,
          habits: state.habits,
          dailyRecordsMap: state.dailyRecordsMap,
          selectedDate
        })}
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${escapeHtml(formatDisplayDate(selectedDate))}</h2>
            <p class="card-subtitle">
              Overall: <strong>${evalRes.overallScore !== null ? formatPct(evalRes.overallScore) : 'N/A'}</strong>
              • ${evalRes.recordedCount}/${evalRes.scheduledCount} recorded
            </p>
          </div>
          <div class="header-actions">
            <button class="btn btn-primary btn-sm" id="hist-edit-day">Open in Daily Checklist</button>
          </div>
        </div>
        ${detailHtml}
      </section>
    `;

    container.querySelector('#hist-prev-year').addEventListener('click', () => {
      actions.navigate('history', { year: selectedYear - 1, date: `${selectedYear - 1}-01-01` });
    });
    container.querySelector('#hist-next-year').addEventListener('click', () => {
      actions.navigate('history', { year: selectedYear + 1, date: `${selectedYear + 1}-01-01` });
    });
    container.querySelector('#hist-year-select').addEventListener('change', (e) => {
      const y = Number(e.target.value);
      actions.navigate('history', { year: y, date: y === currentYear ? todayStr : `${y}-01-01` });
    });
    container.querySelector('#hist-edit-day').addEventListener('click', () => {
      actions.navigate('checklist', { date: selectedDate });
    });

    container.querySelectorAll('[data-hm-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = btn.getAttribute('data-hm-date');
        renderHistory(container, state, actions, { date: d, year: selectedYear });
      });
    });

    container.querySelectorAll('[data-hist-score]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const habitId = btn.getAttribute('data-hist-score');
        global.AppViews?.openCellScoringPopup?.(habitId, selectedDate, state, actions, () => {
          renderHistory(container, state, actions, { date: selectedDate, year: selectedYear });
        });
      });
    });
  }

  global.AppViews = global.AppViews || {};
  global.AppViews.history = renderHistory;
})(window);
