(function (global) {
  'use strict';

  const { formatShortDate, formatPct, escapeHtml } = global.AppUtils;
  const { computeAnalytics } = global.AppEngine;
  const { renderLineChart, renderBarChart, renderComparisonChart } = global.AppCharts;

  function renderAnalytics(container, state) {
    const data = computeAnalytics(state.categories, state.habits, state.dailyRecords, state.settings);
    const catList = data.categories.list;
    const selectedCatId = state.analyticsCategoryId && catList.some((c) => c.id === state.analyticsCategoryId)
      ? state.analyticsCategoryId
      : (catList[0]?.id || null);
    state.analyticsCategoryId = selectedCatId;
    const selectedCat = catList.find((c) => c.id === selectedCatId) || null;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Analytics</h1>
          <p class="page-subtitle">Automatically calculated from your stored records (${data.meta.trackedDays} tracked day(s))</p>
        </div>
      </div>

      ${data.meta.trackedDays === 0 ? `
        <div class="empty-state" style="margin-bottom: 20px;">
          <h3>No Recorded Days Yet</h3>
          <p>Click any cell in the Daily Checklist to start recording your habits. Charts and averages update automatically.</p>
        </div>
      ` : ''}

      <!-- A. Overall Analytics -->
      <section class="card" style="margin-bottom: 20px;">
        <div class="card-header">
          <div>
            <h2 class="card-title">A. Overall Analytics</h2>
            <p class="card-subtitle">Averages, extremes, and 30-day performance trend</p>
          </div>
        </div>
        <div class="grid-4" style="margin-bottom: 16px;">
          <div class="stat-card">
            <div class="stat-label">Daily Average</div>
            <div class="stat-value">${data.overall.dailyAvg !== null ? formatPct(data.overall.dailyAvg) : 'N/A'}</div>
            <div class="stat-meta">All tracked days</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">This Week</div>
            <div class="stat-value">${data.overall.weeklyAvg !== null ? formatPct(data.overall.weeklyAvg) : 'N/A'}</div>
            <div class="stat-meta">Current week avg</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">This Month</div>
            <div class="stat-value">${data.overall.monthlyAvg !== null ? formatPct(data.overall.monthlyAvg) : 'N/A'}</div>
            <div class="stat-meta">Current month avg</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">This Year</div>
            <div class="stat-value">${data.overall.yearlyAvg !== null ? formatPct(data.overall.yearlyAvg) : 'N/A'}</div>
            <div class="stat-meta">Current year avg</div>
          </div>
        </div>
        <div class="grid-2" style="margin-bottom: 16px;">
          <div class="stat-card">
            <div class="stat-label">Best-Performing Day</div>
            <div class="stat-value">${data.overall.bestDay ? formatPct(data.overall.bestDay.overallScore) : 'N/A'}</div>
            <div class="stat-meta">${data.overall.bestDay ? escapeHtml(formatShortDate(data.overall.bestDay.date)) : 'No tracked days'}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Lowest-Performing Day</div>
            <div class="stat-value">${data.overall.lowestDay ? formatPct(data.overall.lowestDay.overallScore) : 'N/A'}</div>
            <div class="stat-meta">${data.overall.lowestDay ? escapeHtml(formatShortDate(data.overall.lowestDay.date)) : 'No tracked days'}</div>
          </div>
        </div>
        ${renderLineChart(data.overall.trend, { title: 'Overall Performance Trend', emptyText: 'Record daily habits to view your overall trend line.' })}
      </section>

      <!-- B. Category Analytics -->
      <section class="card" style="margin-bottom: 20px;">
        <div class="card-header">
          <div>
            <h2 class="card-title">B. Category Analytics</h2>
            <p class="card-subtitle">Average performance, comparison, and category trend over time</p>
          </div>
        </div>
        <div class="grid-2" style="margin-bottom: 16px;">
          <div class="stat-card">
            <div class="stat-label">Strongest Category</div>
            <div class="stat-value" style="font-size: 1.25rem;">${data.categories.strongest ? escapeHtml(data.categories.strongest.name) : 'N/A'}</div>
            <div class="stat-meta">${data.categories.strongest ? `${data.categories.strongest.average}% average` : 'No data'}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Weakest Category</div>
            <div class="stat-value" style="font-size: 1.25rem;">${data.categories.weakest ? escapeHtml(data.categories.weakest.name) : 'N/A'}</div>
            <div class="stat-meta">${data.categories.weakest ? `${data.categories.weakest.average}% average` : 'No data'}</div>
          </div>
        </div>
        ${renderBarChart(
          catList.map((c) => ({ label: c.name, value: c.average })),
          { title: 'Category Comparison', emptyText: 'No category records yet.' }
        )}
        ${catList.length > 0 ? `
          <div class="divider"></div>
          <div class="card-header" style="margin-bottom: 8px;">
            <h3 class="card-title" style="font-size: 0.96rem;">Category Performance Over Time</h3>
            <select class="select" id="analytics-cat-select" style="width: auto; padding: 5px 10px;" aria-label="Select category for trend">
              ${catList.map((c) => `<option value="${escapeHtml(c.id)}"${c.id === selectedCatId ? ' selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
            </select>
          </div>
          ${renderLineChart(
            (selectedCat?.series || []).slice(-30).map((pt) => ({ date: pt.date, label: pt.date.slice(5), value: pt.value })),
            { title: 'Category Trend Over Time' }
          )}
        ` : ''}
      </section>

      <!-- C. Habit Analytics -->
      <section class="card" style="margin-bottom: 20px;">
        <div class="card-header">
          <div>
            <h2 class="card-title">C. Habit Analytics</h2>
            <p class="card-subtitle">Best, lowest, improving, and declining habits across tracked days</p>
          </div>
        </div>
        <div class="grid-2" style="margin-bottom: 16px;">
          <div>
            <h3 style="font-size: 0.92rem; margin: 0 0 8px;">Best-Performing Habits</h3>
            ${renderHabitList(data.habits.best, 'avg')}
          </div>
          <div>
            <h3 style="font-size: 0.92rem; margin: 0 0 8px;">Lowest-Performing Habits</h3>
            ${renderHabitList(data.habits.lowest, 'avg')}
          </div>
          <div>
            <h3 style="font-size: 0.92rem; margin: 0 0 8px;">Improving Habits</h3>
            ${renderHabitList(data.habits.improving, 'delta', 'No improving trends yet (requires 2+ tracked days).')}
          </div>
          <div>
            <h3 style="font-size: 0.92rem; margin: 0 0 8px;">Declining Habits</h3>
            ${renderHabitList(data.habits.declining, 'delta', 'No declining trends detected.')}
          </div>
        </div>
      </section>

      <!-- D. Historical Comparison -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">D. Historical Comparison</h2>
            <p class="card-subtitle">Week-over-week, month-over-month, and year-over-year</p>
          </div>
        </div>
        <div class="grid-3" style="margin-bottom: 16px;">
          ${data.comparisons.map((cmp) => {
            const delta = cmp.current !== null && cmp.previous !== null
              ? Math.round((cmp.current - cmp.previous) * 10) / 10
              : null;
            const deltaText = delta === null
              ? 'Not enough data'
              : `${delta >= 0 ? '+' : ''}${delta}% vs ${cmp.previousLabel.toLowerCase()}`;
            return `
              <div class="stat-card">
                <div class="stat-label">${escapeHtml(cmp.currentLabel)} vs ${escapeHtml(cmp.previousLabel)}</div>
                <div class="stat-value">${cmp.current !== null ? formatPct(cmp.current) : 'N/A'}</div>
                <div class="stat-meta">Previous: ${cmp.previous !== null ? formatPct(cmp.previous) : 'N/A'} • ${escapeHtml(deltaText)}</div>
              </div>
            `;
          }).join('')}
        </div>
        ${renderComparisonChart(data.comparisons)}
      </section>
    `;

    const catSelect = container.querySelector('#analytics-cat-select');
    if (catSelect) {
      catSelect.addEventListener('change', (e) => {
        state.analyticsCategoryId = e.target.value;
        renderAnalytics(container, state);
      });
    }
  }

  function renderHabitList(list, mode, emptyMsg = 'No tracked habit records yet.') {
    if (!list || list.length === 0) {
      return `<p class="form-hint">${escapeHtml(emptyMsg)}</p>`;
    }
    return `
      <table class="data-table">
        <tbody>
          ${list.map((h) => {
            const badge = mode === 'delta'
              ? `<span class="badge ${h.trendDelta >= 0 ? 'badge-success' : 'badge-danger'}">${h.trendDelta >= 0 ? '+' : ''}${h.trendDelta}%</span>`
              : `<span class="badge">${h.average}%</span>`;
            return `
              <tr>
                <td>${escapeHtml(h.name)} <span class="form-hint">(${h.count}d)</span></td>
                <td style="text-align: right;">${badge}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;
  }

  global.AppViews = global.AppViews || {};
  global.AppViews.analytics = renderAnalytics;
})(window);
