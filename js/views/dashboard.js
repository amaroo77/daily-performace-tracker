(function (global) {
  'use strict';

  const { toLocalDateStr, formatDisplayDate, formatPct, getPerformanceColor, escapeHtml } = global.AppUtils;
  const { evaluateDate, computeAnalytics } = global.AppEngine;
  const { renderYearHeatmap } = global.AppHeatmap;
  const { openModal } = global.AppUI;

  function renderDashboard(container, state, actions) {
    const todayStr = toLocalDateStr();
    const todayRec = state.dailyRecordsMap.get(todayStr) || null;
    const evalRes = evaluateDate(todayStr, state.categories, state.habits, todayRec);
    const currentYear = new Date().getFullYear();
    const analytics = computeAnalytics(state.categories, state.habits, state.dailyRecords, state.settings);

    const hasCategories = state.categories.length > 0;

    const categoryCardsHtml = evalRes.categorySummaries.length > 0
      ? evalRes.categorySummaries.map((cat) => {
          const pctText = cat.scheduledCount > 0 ? formatPct(cat.score) : 'N/A';
          const barWidth = cat.scheduledCount > 0 && cat.score !== null ? Math.max(0, Math.min(100, cat.score)) : 0;
          return `
            <div class="card card-clickable" data-dash-cat="${escapeHtml(cat.categoryId)}" role="button" tabindex="0">
              <div class="card-header" style="margin-bottom: 10px;">
                <div>
                  <h3 class="card-title">${escapeHtml(cat.categoryName)}</h3>
                  <div class="card-subtitle">${cat.scheduledCount} scheduled • ${cat.recordedCount} recorded</div>
                </div>
                <span class="stat-value" style="font-size: 1.25rem; margin: 0;">${pctText}</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width: ${barWidth}%;${cat.scheduledCount === 0 ? ' opacity: 0.2;' : ''}"></div>
              </div>
            </div>
          `;
        }).join('')
      : '';

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Daily Performance Tracker</h1>
          <p class="page-subtitle">${escapeHtml(formatDisplayDate(todayStr))}</p>
        </div>
        <div class="header-actions">
          <button class="btn btn-primary" id="dash-go-checklist">Open Daily Checklist</button>
        </div>
      </div>

      ${!hasCategories ? `
        <div class="empty-state" style="margin-bottom: 24px;">
          <h3>Welcome to Your Offline Daily Tracker</h3>
          <p>Start by creating your own categories (e.g., Solat, Zikir, Homework, Workout) and habits with custom scoring options.</p>
          <button class="btn btn-primary" id="dash-go-habits">Create First Category &amp; Habit</button>
        </div>
      ` : ''}

      <div class="grid-4" style="margin-bottom: 20px;">
        <div class="stat-card">
          <div class="stat-label">Today's Overall</div>
          <div class="stat-value">${evalRes.overallScore !== null ? formatPct(evalRes.overallScore) : 'N/A'}</div>
          <div class="stat-meta">Auto-calculated across categories</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Scheduled Today</div>
          <div class="stat-value">${evalRes.scheduledCount}</div>
          <div class="stat-meta">${evalRes.categorySummaries.filter((c) => c.scheduledCount > 0).length} active categories</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Recorded Today</div>
          <div class="stat-value">${evalRes.recordedCount}</div>
          <div class="stat-meta">${Math.max(0, evalRes.scheduledCount - evalRes.recordedCount)} unselected (0%)</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Tracked Days</div>
          <div class="stat-value">${analytics.meta.trackedDays}</div>
          <div class="stat-meta">All-time avg: ${analytics.overall.dailyAvg !== null ? formatPct(analytics.overall.dailyAvg) : 'N/A'}</div>
        </div>
      </div>

      ${evalRes.categorySummaries.length > 0 ? `
        <section style="margin-bottom: 24px;">
          <div class="card-header" style="margin-bottom: 12px;">
            <h2 class="card-title" style="font-size: 1.1rem;">Today's Category Performance</h2>
            <span class="form-hint">Click any category to inspect its habits</span>
          </div>
          <div class="grid-2">
            ${categoryCardsHtml}
          </div>
        </section>
      ` : ''}

      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${currentYear} Contribution Heatmap</h2>
            <p class="card-subtitle">Click any square to inspect or edit that day's performance</p>
          </div>
          <button class="btn btn-sm" id="dash-go-history">Full History</button>
        </div>
        ${renderYearHeatmap({
          year: currentYear,
          categories: state.categories,
          habits: state.habits,
          dailyRecordsMap: state.dailyRecordsMap,
          selectedDate: todayStr
        })}
      </section>
    `;

    container.querySelector('#dash-go-checklist')?.addEventListener('click', () => actions.navigate('checklist', { date: todayStr }));
    container.querySelector('#dash-go-habits')?.addEventListener('click', () => actions.navigate('habits'));
    container.querySelector('#dash-go-history')?.addEventListener('click', () => actions.navigate('history'));

    container.querySelectorAll('[data-dash-cat]').forEach((card) => {
      const openCatModal = () => {
        const catId = card.getAttribute('data-dash-cat');
        const catSum = evalRes.categorySummaries.find((c) => c.categoryId === catId);
        if (!catSum) return;
        const catHist = analytics.categories.list.find((c) => c.id === catId);

        const itemsHtml = catSum.items.length > 0
          ? catSum.items.map((item) => {
              const rec = item.record;
              const col = rec ? getPerformanceColor(rec.percentage, rec.color) : 'var(--perf-0)';
              const statusText = rec
                ? `${rec.percentage}% — ${escapeHtml(rec.selectedLabel)}`
                : '0% — Unselected';
              return `
                <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:10px 0; border-bottom:1px solid var(--border);">
                  <div style="display:flex; align-items:center; gap:8px;">
                    <span class="score-swatch" style="background:${col};"></span>
                    <div>
                      <div style="font-weight:600;">${escapeHtml(item.habitName)}</div>
                      ${item.description ? `<div class="form-hint">${escapeHtml(item.description)}</div>` : ''}
                    </div>
                  </div>
                  <span class="badge">${statusText}</span>
                </div>
              `;
            }).join('')
          : '<p class="form-hint">No habits scheduled in this category today.</p>';

        openModal({
          title: catSum.categoryName,
          bodyHtml: `
            <div class="grid-2" style="margin-bottom: 14px;">
              <div class="stat-card">
                <div class="stat-label">Today</div>
                <div class="stat-value" style="font-size:1.3rem;">${catSum.scheduledCount > 0 ? formatPct(catSum.score) : 'N/A'}</div>
              </div>
              <div class="stat-card">
                <div class="stat-label">Historical Avg</div>
                <div class="stat-value" style="font-size:1.3rem;">${catHist ? formatPct(catHist.average) : 'N/A'}</div>
              </div>
            </div>
            <div>${itemsHtml}</div>
          `,
          footerHtml: `
            <button type="button" class="btn" id="cat-modal-close">Close</button>
            <button type="button" class="btn btn-primary" id="cat-modal-checklist">Open in Checklist</button>
          `,
          onMount: ({ footerEl, close }) => {
            footerEl.querySelector('#cat-modal-close').addEventListener('click', close);
            footerEl.querySelector('#cat-modal-checklist').addEventListener('click', () => {
              close();
              actions.navigate('checklist', { date: todayStr });
            });
          }
        });
      };

      card.addEventListener('click', openCatModal);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openCatModal();
        }
      });
    });

    container.querySelectorAll('[data-hm-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = btn.getAttribute('data-hm-date');
        actions.navigate('history', { date: d, year: Number(d.slice(0, 4)) });
      });
    });
  }

  global.AppViews = global.AppViews || {};
  global.AppViews.dashboard = renderDashboard;
})(window);
