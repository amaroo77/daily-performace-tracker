(function (global) {
  'use strict';

  const { WEEKDAYS_SHORT, generateId, getPerformanceColor, escapeHtml } = global.AppUtils;
  const { computeAnalytics } = global.AppEngine;
  const { openModal, confirmDialog, showToast } = global.AppUI;

  const COLOR_CHOICES = [
    { value: 'auto', label: 'Auto' },
    { value: '#16a34a', label: 'Strong Green' },
    { value: '#4ade80', label: 'Light Green' },
    { value: '#eab308', label: 'Yellow' },
    { value: '#ea580c', label: 'Orange/Red' },
    { value: '#7f1d1d', label: 'Dark Red' },
    { value: '#9ca3af', label: 'Grey' }
  ];

  function formatScheduleSummary(sched) {
    if (!sched || sched.type === 'daily') return 'Every day';
    if (sched.type === 'weekly') {
      const days = (sched.days || []).slice().sort((a, b) => a - b);
      if (days.length === 7) return 'Every day';
      if (days.length === 0) return 'No weekdays selected';
      return days.map((d) => WEEKDAYS_SHORT[d]).join(', ');
    }
    if (sched.type === 'range') {
      const s = sched.startDate || 'Any';
      const e = sched.endDate || 'Ongoing';
      return `Range: ${s} to ${e}`;
    }
    return 'Every day';
  }

  function cloneHabitAsTemplate(sourceHabit) {
    return {
      name: `${sourceHabit.name} (Copy)`,
      categoryId: sourceHabit.categoryId,
      description: sourceHabit.description || '',
      active: sourceHabit.active !== false,
      schedule: {
        type: sourceHabit.schedule?.type || 'daily',
        days: Array.isArray(sourceHabit.schedule?.days) ? [...sourceHabit.schedule.days] : [0, 1, 2, 3, 4, 5, 6],
        startDate: sourceHabit.schedule?.startDate || '',
        endDate: sourceHabit.schedule?.endDate || ''
      },
      scoringOptions: (sourceHabit.scoringOptions || []).map((o) => ({
        id: generateId('opt'),
        label: o.label,
        percentage: o.percentage,
        color: o.color || 'auto'
      }))
    };
  }

  function renderHabits(container, state, actions) {
    const analytics = computeAnalytics(state.categories, state.habits, state.dailyRecords, state.settings);
    const catAvgMap = new Map(analytics.categories.list.map((c) => [c.id, c.average]));

    const categoriesHtml = state.categories.map((cat) => {
      const catHabits = state.habits.filter((h) => h.categoryId === cat.id);
      const histAvg = catAvgMap.has(cat.id) ? `${catAvgMap.get(cat.id)}%` : 'N/A';

      const habitsRows = catHabits.length > 0
        ? catHabits.map((h) => `
            <div class="habit-check-card" style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:12px;">
              <div>
                <div style="display:flex; align-items:center; gap:8px;">
                  <strong>${escapeHtml(h.name)}</strong>
                  ${h.active === false ? '<span class="badge badge-warning">Paused</span>' : '<span class="badge badge-success">Active</span>'}
                </div>
                ${h.description ? `<div class="form-hint">${escapeHtml(h.description)}</div>` : ''}
                <div class="form-hint" style="margin-top:4px;">
                  Schedule: ${escapeHtml(formatScheduleSummary(h.schedule))} • ${h.scoringOptions.length} scoring option(s)
                </div>
              </div>
              <div class="header-actions">
                <button class="btn btn-sm" data-copy-habit="${escapeHtml(h.id)}" title="Duplicate this habit's options and schedule">Copy</button>
                <button class="btn btn-sm" data-toggle-habit="${escapeHtml(h.id)}">${h.active === false ? 'Resume' : 'Pause'}</button>
                <button class="btn btn-sm" data-edit-habit="${escapeHtml(h.id)}">Edit</button>
                <button class="btn btn-sm btn-danger-outline" data-del-habit="${escapeHtml(h.id)}">Delete</button>
              </div>
            </div>
          `).join('')
        : `<p class="form-hint" style="margin: 4px 0;">No habits in this category yet.</p>`;

      return `
        <section class="card">
          <div class="card-header">
            <div>
              <div style="display:flex; align-items:center; gap:8px;">
                <h2 class="card-title">${escapeHtml(cat.name)}</h2>
                ${cat.active === false ? '<span class="badge badge-warning">Inactive</span>' : ''}
              </div>
              <p class="card-subtitle">${catHabits.length} habit(s) • Historical Avg: ${histAvg}</p>
            </div>
            <div class="header-actions">
              <button class="btn btn-primary btn-sm" data-add-habit="${escapeHtml(cat.id)}">+ Add Habit</button>
              <button class="btn btn-sm" data-toggle-cat="${escapeHtml(cat.id)}">${cat.active === false ? 'Enable' : 'Disable'}</button>
              <button class="btn btn-sm" data-rename-cat="${escapeHtml(cat.id)}">Rename</button>
              <button class="btn btn-sm btn-danger-outline" data-del-cat="${escapeHtml(cat.id)}">Delete</button>
            </div>
          </div>
          <div class="stack-md">${habitsRows}</div>
        </section>
      `;
    }).join('');

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Habit Management</h1>
          <p class="page-subtitle">Organize categories, custom scoring options, and independent habit schedules</p>
        </div>
        <div class="header-actions">
          <button class="btn btn-primary" id="hm-add-cat-btn">+ New Category</button>
          ${state.categories.length > 0 ? `<button class="btn" id="hm-add-habit-btn">+ New Habit</button>` : ''}
        </div>
      </div>

      ${state.categories.length > 0 ? `<div class="stack-lg">${categoriesHtml}</div>` : `
        <div class="empty-state">
          <h3>No Categories Yet</h3>
          <p>Create a category first (for example: Solat, Zikir, Quran, Homework, Workout), then add habits inside it.</p>
          <button class="btn btn-primary" id="hm-empty-add-cat">+ Create First Category</button>
        </div>
      `}
    `;

    const addCatTrigger = () => openCategoryModal(null, state, actions, () => renderHabits(container, state, actions));
    container.querySelector('#hm-add-cat-btn').addEventListener('click', addCatTrigger);
    const emptyBtn = container.querySelector('#hm-empty-add-cat');
    if (emptyBtn) emptyBtn.addEventListener('click', addCatTrigger);

    const topAddHabit = container.querySelector('#hm-add-habit-btn');
    if (topAddHabit) {
      topAddHabit.addEventListener('click', () => {
        openHabitModal(null, state.categories[0].id, state, actions, () => renderHabits(container, state, actions));
      });
    }

    container.querySelectorAll('[data-add-habit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openHabitModal(null, btn.getAttribute('data-add-habit'), state, actions, () => renderHabits(container, state, actions));
      });
    });

    container.querySelectorAll('[data-rename-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = state.categories.find((c) => c.id === btn.getAttribute('data-rename-cat'));
        if (cat) openCategoryModal(cat, state, actions, () => renderHabits(container, state, actions));
      });
    });

    container.querySelectorAll('[data-toggle-cat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cat = state.categories.find((c) => c.id === btn.getAttribute('data-toggle-cat'));
        if (!cat) return;
        const updated = Object.assign({}, cat, { active: cat.active === false });
        await global.AppDB.saveCategory(updated);
        await actions.refreshData();
        showToast(updated.active ? 'Category enabled.' : 'Category disabled.');
        renderHabits(container, state, actions);
      });
    });

    container.querySelectorAll('[data-del-cat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const catId = btn.getAttribute('data-del-cat');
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
        const habitsToDel = state.habits.filter((h) => h.categoryId === catId);
        for (const h of habitsToDel) {
          await global.AppDB.deleteHabit(h.id);
        }
        await global.AppDB.deleteCategory(catId);
        await actions.refreshData();
        showToast('Category deleted. Historical records preserved.');
        renderHabits(container, state, actions);
      });
    });

    container.querySelectorAll('[data-copy-habit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const h = state.habits.find((x) => x.id === btn.getAttribute('data-copy-habit'));
        if (h) {
          const template = cloneHabitAsTemplate(h);
          openHabitModal(null, h.categoryId, state, actions, () => renderHabits(container, state, actions), template);
        }
      });
    });

    container.querySelectorAll('[data-edit-habit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const h = state.habits.find((x) => x.id === btn.getAttribute('data-edit-habit'));
        if (h) openHabitModal(h, h.categoryId, state, actions, () => renderHabits(container, state, actions));
      });
    });

    container.querySelectorAll('[data-toggle-habit]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const h = state.habits.find((x) => x.id === btn.getAttribute('data-toggle-habit'));
        if (!h) return;
        const updated = Object.assign({}, h, { active: h.active === false });
        await global.AppDB.saveHabit(updated);
        await actions.refreshData();
        showToast(updated.active ? 'Habit resumed.' : 'Habit paused.');
        renderHabits(container, state, actions);
      });
    });

    container.querySelectorAll('[data-del-habit]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const h = state.habits.find((x) => x.id === btn.getAttribute('data-del-habit'));
        if (!h) return;
        const ok = await confirmDialog({
          title: 'Delete Habit',
          message: `Delete "${h.name}"? Historical daily records for this habit will be preserved.`,
          confirmText: 'Delete Habit',
          danger: true
        });
        if (!ok) return;
        await global.AppDB.deleteHabit(h.id);
        await actions.refreshData();
        showToast('Habit deleted. Historical records preserved.');
        renderHabits(container, state, actions);
      });
    });
  }

  function openCategoryModal(existingCat, state, actions, onDone) {
    openModal({
      title: existingCat ? 'Rename Category' : 'New Category',
      bodyHtml: `
        <form id="cat-form">
          <div class="form-group">
            <label class="form-label" for="cat-name-input">Category Name</label>
            <input type="text" id="cat-name-input" class="input" required placeholder="e.g., Solat, Zikir, Homework, Workout" value="${existingCat ? escapeHtml(existingCat.name) : ''}" />
          </div>
          <div id="cat-form-error" class="form-hint" style="color: var(--danger);"></div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn" id="cat-cancel">Cancel</button>
        <button type="button" class="btn btn-primary" id="cat-save">${existingCat ? 'Save Changes' : 'Create Category'}</button>
      `,
      onMount: ({ bodyEl, footerEl, close }) => {
        const input = bodyEl.querySelector('#cat-name-input');
        const errEl = bodyEl.querySelector('#cat-form-error');
        setTimeout(() => input.focus(), 20);

        const submit = async () => {
          const name = input.value.trim();
          if (!name) {
            errEl.textContent = 'Category name is required.';
            return;
          }
          const cat = existingCat
            ? Object.assign({}, existingCat, { name })
            : {
                id: generateId('cat'),
                name,
                createdAt: new Date().toISOString(),
                active: true
              };
          await global.AppDB.saveCategory(cat);
          await actions.refreshData();
          close();
          showToast(existingCat ? 'Category updated.' : 'Category created.');
          onDone();
        };

        footerEl.querySelector('#cat-cancel').addEventListener('click', close);
        footerEl.querySelector('#cat-save').addEventListener('click', submit);
        bodyEl.querySelector('#cat-form').addEventListener('submit', (e) => {
          e.preventDefault();
          submit();
        });
      }
    });
  }

  function openHabitModal(existingHabit, defaultCategoryId, state, actions, onDone, templateHabit = null) {
    const initialSource = existingHabit || templateHabit;

    let draftOptions = initialSource && initialSource.scoringOptions?.length
      ? initialSource.scoringOptions.map((o) => Object.assign({ color: 'auto' }, o))
      : [
          { id: generateId('opt'), label: 'Completed fully', percentage: 100, color: 'auto' },
          { id: generateId('opt'), label: 'Partially completed', percentage: 50, color: 'auto' },
          { id: generateId('opt'), label: 'Not performed', percentage: 0, color: 'auto' }
        ];

    const sched = initialSource?.schedule || { type: 'daily', days: [0, 1, 2, 3, 4, 5, 6], startDate: '', endDate: '' };
    const selectedDays = new Set(Array.isArray(sched.days) ? sched.days : [0, 1, 2, 3, 4, 5, 6]);
    const catMap = new Map(state.categories.map((c) => [c.id, c.name]));

    const showTemplatePicker = !existingHabit && state.habits.length > 0;

    openModal({
      title: existingHabit ? 'Edit Habit' : (templateHabit ? 'Copy Habit' : 'New Habit'),
      bodyHtml: `
        <form id="habit-form">
          ${showTemplatePicker ? `
            <div class="form-group">
              <label class="form-label" for="hab-copy-from">Copy from Existing Habit (Optional)</label>
              <select id="hab-copy-from" class="select">
                <option value="">-- Start fresh or select a habit to copy --</option>
                ${state.habits.map((h) => `<option value="${escapeHtml(h.id)}">${escapeHtml(catMap.get(h.categoryId) || 'Category')}: ${escapeHtml(h.name)}</option>`).join('')}
              </select>
            </div>
          ` : ''}

          <div class="form-group">
            <label class="form-label" for="hab-name">Habit Name</label>
            <input type="text" id="hab-name" class="input" required placeholder="e.g., Subuh, Morning Zikir, Calculus Tutorial" value="${initialSource ? escapeHtml(initialSource.name) : ''}" />
          </div>

          <div class="grid-2">
            <div class="form-group">
              <label class="form-label" for="hab-cat">Category</label>
              <select id="hab-cat" class="select">
                ${state.categories.map((c) => `<option value="${escapeHtml(c.id)}"${c.id === (initialSource?.categoryId || defaultCategoryId) ? ' selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="hab-active">Status</label>
              <select id="hab-active" class="select">
                <option value="true"${initialSource?.active !== false ? ' selected' : ''}>Active</option>
                <option value="false"${initialSource?.active === false ? ' selected' : ''}>Paused</option>
              </select>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="hab-desc">Description (Optional)</label>
            <input type="text" id="hab-desc" class="input" placeholder="Optional notes or target" value="${initialSource ? escapeHtml(initialSource.description || '') : ''}" />
          </div>

          <div class="divider"></div>

          <div class="form-group">
            <label class="form-label" for="hab-sched-type">Schedule</label>
            <select id="hab-sched-type" class="select">
              <option value="daily"${sched.type === 'daily' ? ' selected' : ''}>Every day</option>
              <option value="weekly"${sched.type === 'weekly' ? ' selected' : ''}>Selected weekdays</option>
              <option value="range"${sched.type === 'range' ? ' selected' : ''}>Custom date range</option>
            </select>
          </div>

          <div id="sched-weekly-box" class="form-group" style="display: ${sched.type === 'weekly' ? 'flex' : 'none'};">
            <span class="form-label">Select Weekdays</span>
            <div class="weekday-pills">
              ${WEEKDAYS_SHORT.map((lbl, idx) => `
                <button type="button" class="weekday-pill${selectedDays.has(idx) ? ' selected' : ''}" data-wd="${idx}">${lbl}</button>
              `).join('')}
            </div>
          </div>

          <div id="sched-range-box" class="grid-2" style="display: ${sched.type === 'range' ? 'grid' : 'none'};">
            <div class="form-group">
              <label class="form-label" for="hab-start-date">Start Date</label>
              <input type="date" id="hab-start-date" class="input" value="${escapeHtml(sched.startDate || '')}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="hab-end-date">End Date</label>
              <input type="date" id="hab-end-date" class="input" value="${escapeHtml(sched.endDate || '')}" />
            </div>
          </div>

          <div class="divider"></div>

          <div class="form-group">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span class="form-label">Custom Scoring Options (0–100%)</span>
              <button type="button" class="btn btn-sm" id="add-opt-btn">+ Add Option</button>
            </div>
            <span class="form-hint">Percentages automatically map to the colour gradient unless you pick a custom colour.</span>
            <div id="options-editor-list" style="margin-top: 8px;"></div>
          </div>

          <div id="hab-form-error" class="form-hint" style="color: var(--danger);"></div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn" id="hab-cancel">Cancel</button>
        <button type="button" class="btn btn-primary" id="hab-save">${existingHabit ? 'Save Habit' : 'Create Habit'}</button>
      `,
      onMount: ({ bodyEl, footerEl, close }) => {
        const nameInput = bodyEl.querySelector('#hab-name');
        const descInput = bodyEl.querySelector('#hab-desc');
        const activeSelect = bodyEl.querySelector('#hab-active');
        const schedSelect = bodyEl.querySelector('#hab-sched-type');
        const weeklyBox = bodyEl.querySelector('#sched-weekly-box');
        const rangeBox = bodyEl.querySelector('#sched-range-box');
        const startInput = bodyEl.querySelector('#hab-start-date');
        const endInput = bodyEl.querySelector('#hab-end-date');
        const optsListEl = bodyEl.querySelector('#options-editor-list');
        const errEl = bodyEl.querySelector('#hab-form-error');

        if (templateHabit) {
          setTimeout(() => { nameInput.focus(); nameInput.select(); }, 20);
        }

        const syncScheduleVisibility = () => {
          weeklyBox.style.display = schedSelect.value === 'weekly' ? 'flex' : 'none';
          rangeBox.style.display = schedSelect.value === 'range' ? 'grid' : 'none';
        };
        schedSelect.addEventListener('change', syncScheduleVisibility);

        const syncWeekdayPills = () => {
          bodyEl.querySelectorAll('[data-wd]').forEach((pill) => {
            const wd = Number(pill.getAttribute('data-wd'));
            pill.classList.toggle('selected', selectedDays.has(wd));
          });
        };

        bodyEl.querySelectorAll('[data-wd]').forEach((pill) => {
          pill.addEventListener('click', () => {
            const wd = Number(pill.getAttribute('data-wd'));
            if (selectedDays.has(wd)) selectedDays.delete(wd);
            else selectedDays.add(wd);
            syncWeekdayPills();
          });
        });

        function renderOptionsEditor() {
          optsListEl.innerHTML = draftOptions.map((opt, idx) => {
            const colVal = opt.color || 'auto';
            const previewCol = getPerformanceColor(opt.percentage, colVal);
            return `
              <div class="option-editor-row" data-opt-idx="${idx}">
                <input type="text" class="input opt-label-input" placeholder="Option description" value="${escapeHtml(opt.label)}" />
                <input type="number" class="input opt-pct-input" min="0" max="100" step="1" placeholder="%" value="${opt.percentage}" />
                <select class="select opt-color-select" style="padding: 8px 4px; border-left: 6px solid ${previewCol};" title="Option colour">
                  ${COLOR_CHOICES.map((c) => `<option value="${c.value}"${colVal === c.value ? ' selected' : ''}>${c.label}</option>`).join('')}
                </select>
                <div class="row-actions">
                  <button type="button" class="icon-btn opt-up" title="Move up" ${idx === 0 ? 'disabled' : ''}>&uarr;</button>
                  <button type="button" class="icon-btn opt-down" title="Move down" ${idx === draftOptions.length - 1 ? 'disabled' : ''}>&darr;</button>
                  <button type="button" class="icon-btn opt-del" title="Delete option" ${draftOptions.length <= 1 ? 'disabled' : ''}>&times;</button>
                </div>
              </div>
            `;
          }).join('');

          optsListEl.querySelectorAll('.option-editor-row').forEach((row) => {
            const idx = Number(row.getAttribute('data-opt-idx'));
            const colSelect = row.querySelector('.opt-color-select');
            row.querySelector('.opt-label-input').addEventListener('input', (e) => {
              draftOptions[idx].label = e.target.value;
            });
            row.querySelector('.opt-pct-input').addEventListener('input', (e) => {
              draftOptions[idx].percentage = e.target.value === '' ? '' : Number(e.target.value);
              colSelect.style.borderLeftColor = getPerformanceColor(draftOptions[idx].percentage, draftOptions[idx].color);
            });
            colSelect.addEventListener('change', (e) => {
              draftOptions[idx].color = e.target.value;
              colSelect.style.borderLeftColor = getPerformanceColor(draftOptions[idx].percentage, draftOptions[idx].color);
            });
            row.querySelector('.opt-up').addEventListener('click', () => {
              if (idx > 0) {
                const tmp = draftOptions[idx - 1];
                draftOptions[idx - 1] = draftOptions[idx];
                draftOptions[idx] = tmp;
                renderOptionsEditor();
              }
            });
            row.querySelector('.opt-down').addEventListener('click', () => {
              if (idx < draftOptions.length - 1) {
                const tmp = draftOptions[idx + 1];
                draftOptions[idx + 1] = draftOptions[idx];
                draftOptions[idx] = tmp;
                renderOptionsEditor();
              }
            });
            row.querySelector('.opt-del').addEventListener('click', () => {
              if (draftOptions.length > 1) {
                draftOptions.splice(idx, 1);
                renderOptionsEditor();
              }
            });
          });
        }

        renderOptionsEditor();

        const copySelect = bodyEl.querySelector('#hab-copy-from');
        if (copySelect) {
          copySelect.addEventListener('change', () => {
            const src = state.habits.find((h) => h.id === copySelect.value);
            if (!src) return;
            const tpl = cloneHabitAsTemplate(src);
            nameInput.value = tpl.name;
            descInput.value = tpl.description;
            activeSelect.value = tpl.active ? 'true' : 'false';
            schedSelect.value = tpl.schedule.type;
            selectedDays.clear();
            tpl.schedule.days.forEach((d) => selectedDays.add(d));
            startInput.value = tpl.schedule.startDate;
            endInput.value = tpl.schedule.endDate;
            draftOptions = tpl.scoringOptions;
            syncScheduleVisibility();
            syncWeekdayPills();
            renderOptionsEditor();
            showToast(`Copied settings from "${src.name}".`);
          });
        }

        bodyEl.querySelector('#add-opt-btn').addEventListener('click', () => {
          draftOptions.push({ id: generateId('opt'), label: '', percentage: 50, color: 'auto' });
          renderOptionsEditor();
        });

        footerEl.querySelector('#hab-cancel').addEventListener('click', close);
        footerEl.querySelector('#hab-save').addEventListener('click', async () => {
          errEl.textContent = '';
          const name = nameInput.value.trim();
          const categoryId = bodyEl.querySelector('#hab-cat').value;
          const active = activeSelect.value === 'true';
          const description = descInput.value.trim();
          const schedType = schedSelect.value;

          if (!name) {
            errEl.textContent = 'Habit name is required.';
            return;
          }

          let schedule = { type: schedType, days: [0, 1, 2, 3, 4, 5, 6], startDate: null, endDate: null };
          if (schedType === 'weekly') {
            if (selectedDays.size === 0) {
              errEl.textContent = 'Select at least one weekday.';
              return;
            }
            schedule.days = Array.from(selectedDays).sort((a, b) => a - b);
          } else if (schedType === 'range') {
            const startDate = startInput.value || null;
            const endDate = endInput.value || null;
            if (!startDate && !endDate) {
              errEl.textContent = 'Provide at least a start date or end date for a custom range.';
              return;
            }
            if (startDate && endDate && startDate > endDate) {
              errEl.textContent = 'Start date cannot be after end date.';
              return;
            }
            schedule.startDate = startDate;
            schedule.endDate = endDate;
          }

          if (draftOptions.length === 0) {
            errEl.textContent = 'At least one scoring option is required.';
            return;
          }
          const cleanOptions = [];
          for (const opt of draftOptions) {
            const lbl = String(opt.label || '').trim();
            const pct = Number(opt.percentage);
            if (!lbl) {
              errEl.textContent = 'Every scoring option must have a description.';
              return;
            }
            if (opt.percentage === '' || Number.isNaN(pct) || pct < 0 || pct > 100) {
              errEl.textContent = `Percentage for "${lbl}" must be between 0 and 100.`;
              return;
            }
            cleanOptions.push({
              id: opt.id || generateId('opt'),
              label: lbl,
              percentage: Math.round(pct * 100) / 100,
              color: opt.color || 'auto'
            });
          }

          const habitObj = existingHabit
            ? Object.assign({}, existingHabit, {
                categoryId,
                name,
                description,
                active,
                schedule,
                scoringOptions: cleanOptions
              })
            : {
                id: generateId('hab'),
                categoryId,
                name,
                description,
                schedule,
                scoringOptions: cleanOptions,
                active,
                createdAt: new Date().toISOString()
              };

          await global.AppDB.saveHabit(habitObj);
          await actions.refreshData();
          close();
          showToast(existingHabit ? 'Habit updated.' : 'Habit created.');
          onDone();
        });
      }
    });
  }

  global.AppViews = global.AppViews || {};
  global.AppViews.habits = renderHabits;
  global.AppViews.habitModals = {
    openCategoryModal,
    openHabitModal
  };
})(window);
