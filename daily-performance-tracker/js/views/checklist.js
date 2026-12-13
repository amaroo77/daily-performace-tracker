(function (global) {
  'use strict';

  const {
    WEEKDAYS_SHORT,
    toLocalDateStr,
    addDays,
    parseLocalDate,
    formatDisplayDate,
    formatPct,
    getPerformanceColor,
    escapeHtml
  } = global.AppUtils;

  const { isHabitScheduledOnDate, evaluateDate, buildUpdatedDailyRecord } = global.AppEngine;
  const { openModal, confirmDialog, showToast } = global.AppUI;

  const DAYS_WINDOW = 14;

  function renderChecklist(container, state, actions, params = {}) {
    const todayStr = toLocalDateStr();
    const anchorDate = params.date || state.checklistAnchorDate || todayStr;
    state.checklistAnchorDate = anchorDate;
    state.collapsedCategories = state.collapsedCategories || new Set();

    // Build date columns: latest date first (anchorDate, anchorDate - 1, ...)
    const dates = [];
    for (let i = 0; i < DAYS_WINDOW; i++) {
      dates.push(addDays(anchorDate, -i));
    }

    // Evaluate anchorDate for header summary & category badges
    const anchorRec = state.dailyRecordsMap.get(anchorDate) || null;
    const anchorEval = evaluateDate(anchorDate, state.categories, state.habits, anchorRec);
    const catEvalMap = new Map(anchorEval.categorySummaries.map((c) => [c.categoryId, c]));

    const activeCategories = state.categories.filter((c) => c.active !== false);

    // Date header cells
    const dateHeadersHtml = dates.map((dStr) => {
      const d = parseLocalDate(dStr);
      const wd = WEEKDAYS_SHORT[d.getDay()];
      const dayNum = d.getDate();
      const isToday = dStr === todayStr;
      return `
        <th class="checklist-date-th${isToday ? ' is-today' : ''}" title="${escapeHtml(formatDisplayDate(dStr))}">
          <span class="date-th-wd">${wd}</span>
          <span class="date-th-day">${dayNum}</span>
        </th>
      `;
    }).join('');

    // Build category sections & habit rows
    const bodyRowsHtml = activeCategories.map((cat) => {
      const isCollapsed = state.collapsedCategories.has(cat.id);
      const catSum = catEvalMap.get(cat.id);
      const catScoreText = catSum && catSum.scheduledCount > 0 ? formatPct(catSum.score) : 'N/A';

      // Collect habits in this category + any historical habits recorded in dates window
      const catHabits = state.habits.filter((h) => h.categoryId === cat.id && h.active !== false);

      const catHeaderRow = `
        <tr class="checklist-cat-row">
          <td class="checklist-cat-sticky">
            <div class="checklist-cat-bar">
              <button type="button" class="checklist-cat-toggle" data-toggle-collapse="${escapeHtml(cat.id)}" aria-expanded="${!isCollapsed}">
                <span>${isCollapsed ? '&#9654;' : '&#9660;'}</span>
                <span>${escapeHtml(cat.name)}</span>
              </button>
              <span class="badge">${catScoreText}</span>
            </div>
          </td>
          <td colspan="${dates.length}" class="checklist-cat-actions-cell">
            <div class="checklist-cat-inline-actions">
              <button type="button" class="btn btn-xs" data-inline-add-habit="${escapeHtml(cat.id)}">+ Habit</button>
              <button type="button" class="btn btn-xs btn-ghost" data-inline-rename-cat="${escapeHtml(cat.id)}">Rename</button>
              <button type="button" class="btn btn-xs btn-ghost" style="color:var(--danger);" data-inline-del-cat="${escapeHtml(cat.id)}">Delete</button>
            </div>
          </td>
        </tr>
      `;

      if (isCollapsed) {
        return catHeaderRow;
      }

      if (catHabits.length === 0) {
        return catHeaderRow + `
          <tr>
            <td class="checklist-col-habit checklist-habit-name-cell form-hint">No active habits</td>
            <td colspan="${dates.length}" class="form-hint" style="padding: 8px 12px;">Click "+ Habit" above to add a habit to ${escapeHtml(cat.name)}.</td>
          </tr>
        `;
      }

      const habitRows = catHabits.map((habit) => {
        const cellsHtml = dates.map((dStr) => {
          const isToday = dStr === todayStr;
          const dayRec = state.dailyRecordsMap.get(dStr);
          const habitRec = dayRec?.habitRecords?.find((r) => r.habitId === habit.id) || null;
          const scheduled = isHabitScheduledOnDate(habit, dStr, cat);

          if (!scheduled && !habitRec) {
            return `<td class="checklist-cell-td${isToday ? ' is-today' : ''}"><span class="perf-cell-unscheduled" title="Not scheduled">&mdash;</span></td>`;
          }

          if (habitRec) {
            const bg = getPerformanceColor(habitRec.percentage, habitRec.color);
            const tip = `${habit.name} • ${dStr}: ${habitRec.selectedLabel} (${habitRec.percentage}%)`;
            return `
              <td class="checklist-cell-td${isToday ? ' is-today' : ''}">
                <button
                  type="button"
                  class="perf-cell-btn"
                  style="background: ${bg};"
                  data-cell-habit="${escapeHtml(habit.id)}"
                  data-cell-date="${dStr}"
                  title="${escapeHtml(tip)}"
                  aria-label="${escapeHtml(tip)}"
                ></button>
              </td>
            `;
          }

          const tip = `${habit.name} • ${dStr}: Unselected (0%) — Click to record`;
          return `
            <td class="checklist-cell-td${isToday ? ' is-today' : ''}">
              <button
                type="button"
                class="perf-cell-btn is-unselected"
                style="background: var(--perf-0);"
                data-cell-habit="${escapeHtml(habit.id)}"
                data-cell-date="${dStr}"
                title="${escapeHtml(tip)}"
                aria-label="${escapeHtml(tip)}"
              ></button>
            </td>
          `;
        }).join('');

        return `
          <tr>
            <td class="checklist-col-habit checklist-habit-name-cell" title="${escapeHtml(habit.name)}">${escapeHtml(habit.name)}</td>
            ${cellsHtml}
          </tr>
        `;
      }).join('');

      return catHeaderRow + habitRows;
    }).join('');

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Daily Checklist</h1>
          <p class="page-subtitle">
            Showing ${DAYS_WINDOW} days ending <strong>${escapeHtml(formatDisplayDate(anchorDate))}</strong> •
            Overall: <strong>${anchorEval.overallScore !== null ? formatPct(anchorEval.overallScore) : 'N/A'}</strong>
          </p>
        </div>
        <div class="header-actions">
          <button type="button" class="btn btn-sm" id="chk-newer-btn" ${anchorDate >= todayStr ? 'disabled' : ''}>&larr; Newer</button>
          <input type="date" class="input" id="chk-jump-date" value="${anchorDate}" style="width: auto; padding: 5px 10px;" aria-label="Jump to date" />
          <button type="button" class="btn btn-sm" id="chk-older-btn">Older &rarr;</button>
          <button type="button" class="btn btn-sm" id="chk-today-btn">Today</button>
          <button type="button" class="btn btn-primary btn-sm" id="chk-add-cat-btn">+ Category</button>
        </div>
      </div>

      ${activeCategories.length > 0 ? `
        <div class="card checklist-matrix-card" style="margin-bottom: 14px;">
          <div class="checklist-scroll">
            <table class="checklist-table">
              <thead>
                <tr>
                  <th class="checklist-col-habit">Habit</th>
                  ${dateHeadersHtml}
                </tr>
              </thead>
              <tbody>
                ${bodyRowsHtml}
              </tbody>
            </table>
          </div>
        </div>
        <div class="perf-legend">
          <span>Score gradient:</span>
          <span class="perf-legend-item"><span class="perf-legend-dot" style="background: var(--perf-0);"></span> 0%</span>
          <span class="perf-legend-item"><span class="perf-legend-dot" style="background: var(--perf-1);"></span> 1–20%</span>
          <span class="perf-legend-item"><span class="perf-legend-dot" style="background: var(--perf-2);"></span> 21–40%</span>
          <span class="perf-legend-item"><span class="perf-legend-dot" style="background: var(--perf-3);"></span> 41–60%</span>
          <span class="perf-legend-item"><span class="perf-legend-dot" style="background: var(--perf-4);"></span> 61–80%</span>
          <span class="perf-legend-item"><span class="perf-legend-dot" style="background: var(--perf-5);"></span> 81–100%</span>
          <span class="perf-legend-item">• Click any cell to score; changes save automatically.</span>
        </div>
      ` : `
        <div class="empty-state">
          <h3>No Categories Yet</h3>
          <p>Create your first category and habits to start tracking your daily performance.</p>
          <button type="button" class="btn btn-primary" id="chk-empty-add-cat">+ Create Category</button>
        </div>
      `}
    `;

    // Date navigation
    container.querySelector('#chk-newer-btn')?.addEventListener('click', () => {
      const next = addDays(anchorDate, 7);
      actions.navigate('checklist', { date: next > todayStr ? todayStr : next });
    });
    container.querySelector('#chk-older-btn')?.addEventListener('click', () => {
      actions.navigate('checklist', { date: addDays(anchorDate, -7) });
    });
    container.querySelector('#chk-today-btn')?.addEventListener('click', () => {
      actions.navigate('checklist', { date: todayStr });
    });
    container.querySelector('#chk-jump-date')?.addEventListener('change', (e) => {
      if (e.target.value) {
        actions.navigate('checklist', { date: e.target.value });
      }
    });

    // Category & Habit inline modals
    const modals = global.AppViews?.habitModals;
    const addCatHandler = () => modals?.openCategoryModal(null, state, actions, () => renderChecklist(container, state, actions, { date: anchorDate }));
    container.querySelector('#chk-add-cat-btn')?.addEventListener('click', addCatHandler);
    container.querySelector('#chk-empty-add-cat')?.addEventListener('click', addCatHandler);

    container.querySelectorAll('[data-toggle-collapse]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const catId = btn.getAttribute('data-toggle-collapse');
        if (state.collapsedCategories.has(catId)) {
          state.collapsedCategories.delete(catId);
        } else {
          state.collapsedCategories.add(catId);
        }
        renderChecklist(container, state, actions, { date: anchorDate });
      });
    });

    container.querySelectorAll('[data-inline-add-habit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const catId = btn.getAttribute('data-inline-add-habit');
        modals?.openHabitModal(null, catId, state, actions, () => renderChecklist(container, state, actions, { date: anchorDate }));
      });
    });

    container.querySelectorAll('[data-inline-rename-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = state.categories.find((c) => c.id === btn.getAttribute('data-inline-rename-cat'));
        if (cat) modals?.openCategoryModal(cat, state, actions, () => renderChecklist(container, state, actions, { date: anchorDate }));
      });
    });

    container.querySelectorAll('[data-inline-del-cat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const catId = btn.getAttribute('data-inline-del-cat');
        const cat = state.categories.find((c) => c.id === catId);
        if (!cat) return;
        const count = state.habits.filter((h) => h.categoryId === catId).length;
        const ok = await confirmDialog({
          title: 'Delete Category',
          message: `Delete "${cat.name}" and its ${count} habit(s)? Historical performance records will be preserved.`,
          confirmText: 'Delete Category',
          danger: true
        });
        if (!ok) return;
        for (const h of state.habits.filter((x) => x.categoryId === catId)) {
          await global.AppDB.deleteHabit(h.id);
        }
        await global.AppDB.deleteCategory(catId);
        await actions.refreshData();
        showToast('Category deleted. Historical records preserved.');
        renderChecklist(container, state, actions, { date: anchorDate });
      });
    });

    // Cell click -> Scoring popup
    container.querySelectorAll('[data-cell-habit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const habitId = btn.getAttribute('data-cell-habit');
        const dateStr = btn.getAttribute('data-cell-date');
        openCellScoringPopup(habitId, dateStr, state, actions, () => {
          renderChecklist(container, state, actions, { date: anchorDate });
        });
      });
    });
  }

  function openCellScoringPopup(habitId, dateStr, state, actions, onSaved) {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) return;
    const cat = state.categories.find((c) => c.id === habit.categoryId);
    const dayRec = state.dailyRecordsMap.get(dateStr) || null;
    const currentHabitRec = dayRec?.habitRecords?.find((r) => r.habitId === habitId) || null;

    const optionsHtml = (habit.scoringOptions || []).map((opt) => {
      const isSelected = currentHabitRec && currentHabitRec.selectedOptionId === opt.id;
      const swatchColor = getPerformanceColor(opt.percentage, opt.color);
      return `
        <button type="button" class="score-option-btn${isSelected ? ' selected' : ''}" data-pick-opt="${escapeHtml(opt.id)}">
          <span class="score-swatch" style="background: ${swatchColor};"></span>
          <span class="score-option-label">${escapeHtml(opt.label)}</span>
          <span class="score-pct-pill">${opt.percentage}%</span>
        </button>
      `;
    }).join('');

    openModal({
      title: habit.name,
      bodyHtml: `
        <div style="margin-bottom: 12px;">
          <div class="form-hint">${cat ? escapeHtml(cat.name) + ' • ' : ''}${escapeHtml(formatDisplayDate(dateStr))}</div>
          ${habit.description ? `<div class="form-hint" style="margin-top: 2px;">${escapeHtml(habit.description)}</div>` : ''}
        </div>
        <div class="scoring-options-list">
          ${optionsHtml || '<p class="form-hint">No scoring options configured for this habit.</p>'}
        </div>
      `,
      footerHtml: `
        ${currentHabitRec ? '<button type="button" class="btn btn-sm" id="cell-clear-btn">Clear Selection (0%)</button>' : ''}
        <button type="button" class="btn btn-sm" id="cell-close-btn">Close</button>
      `,
      onMount: ({ bodyEl, footerEl, close }) => {
        footerEl.querySelector('#cell-close-btn').addEventListener('click', close);

        const saveSelection = async (opt) => {
          const existingList = dayRec?.habitRecords || [];
          const nextList = existingList.filter((r) => r.habitId !== habit.id);
          if (opt) {
            nextList.push({
              habitId: habit.id,
              habitName: habit.name,
              categoryId: habit.categoryId,
              categoryName: cat ? cat.name : 'Category',
              selectedOptionId: opt.id,
              selectedLabel: opt.label,
              percentage: Number(opt.percentage),
              color: opt.color || 'auto'
            });
          }

          if (nextList.length === 0) {
            await global.AppDB.deleteDailyRecord(dateStr);
          } else {
            const updatedRec = buildUpdatedDailyRecord(dateStr, state.categories, state.habits, nextList);
            await global.AppDB.saveDailyRecord(updatedRec);
          }
          await actions.refreshData();
          close();
          onSaved();
        };

        bodyEl.querySelectorAll('[data-pick-opt]').forEach((optBtn) => {
          optBtn.addEventListener('click', () => {
            const optId = optBtn.getAttribute('data-pick-opt');
            const opt = habit.scoringOptions.find((o) => o.id === optId);
            if (opt) saveSelection(opt);
          });
        });

        const clearBtn = footerEl.querySelector('#cell-clear-btn');
        if (clearBtn) {
          clearBtn.addEventListener('click', () => saveSelection(null));
        }
      }
    });
  }

  global.AppViews = global.AppViews || {};
  global.AppViews.checklist = renderChecklist;
  global.AppViews.openCellScoringPopup = openCellScoringPopup;
})(window);
