(function (global) {
  'use strict';

  const { toLocalDateStr, downloadJsonFile, escapeHtml } = global.AppUtils;
  const { confirmDialog, showToast, applyTheme } = global.AppUI;

  function renderSettings(container, state, actions) {
    const s = state.settings;

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Settings &amp; Backup</h1>
          <p class="page-subtitle">Customize appearance, preferences, and manage local IndexedDB backups</p>
        </div>
      </div>

      <div class="stack-lg">
        <section class="card">
          <h2 class="card-title" style="margin-bottom: 14px;">Appearance &amp; Preferences</h2>

          <div class="form-group">
            <label class="form-label" for="set-theme">Theme</label>
            <select id="set-theme" class="select" style="max-width: 260px;">
              <option value="light"${s.theme === 'light' ? ' selected' : ''}>Light Mode</option>
              <option value="dark"${s.theme === 'dark' ? ' selected' : ''}>Dark Mode</option>
            </select>
          </div>

          <div class="form-group" style="margin-bottom: 0;">
            <label class="form-label" for="set-week-start">First Day of Week (Analytics)</label>
            <select id="set-week-start" class="select" style="max-width: 260px;">
              <option value="1"${Number(s.weekStartsOn) === 1 ? ' selected' : ''}>Monday</option>
              <option value="0"${Number(s.weekStartsOn) === 0 ? ' selected' : ''}>Sunday</option>
            </select>
          </div>
        </section>

        <section class="card">
          <h2 class="card-title" style="margin-bottom: 6px;">Backup &amp; Restore (JSON)</h2>
          <p class="card-subtitle" style="margin-bottom: 16px;">
            Your data is stored locally in IndexedDB (${state.categories.length} categories, ${state.habits.length} habits, ${state.dailyRecords.length} daily records).
          </p>

          <div class="header-actions" style="margin-bottom: 16px;">
            <button class="btn btn-primary" id="set-export-btn">Export All Data (JSON)</button>
            <label class="btn" for="set-import-file" style="cursor: pointer;">
              Import / Restore JSON Backup
              <input type="file" id="set-import-file" accept=".json,application/json" hidden />
            </label>
          </div>

          <div id="import-preview-box" style="display:none; padding:14px; border:1px solid var(--border); border-radius:var(--radius-md); background:var(--bg-app);">
            <div id="import-preview-text" style="margin-bottom: 10px; font-size: 0.9rem;"></div>
            <div class="header-actions">
              <button class="btn btn-sm" id="import-backup-first-btn">Download Current Backup First</button>
              <button class="btn btn-sm btn-primary" id="import-confirm-btn">Replace Existing Data &amp; Restore</button>
              <button class="btn btn-sm btn-ghost" id="import-cancel-btn">Cancel</button>
            </div>
          </div>
        </section>

        <section class="card" style="border-color: var(--danger-soft);">
          <h2 class="card-title" style="color: var(--danger); margin-bottom: 6px;">Danger Zone</h2>
          <p class="card-subtitle" style="margin-bottom: 14px;">Permanently delete all categories, habits, and daily performance records from this browser.</p>
          <button class="btn btn-danger-outline" id="set-clear-all-btn">Clear All Data</button>
        </section>
      </div>
    `;

    container.querySelector('#set-theme').addEventListener('change', async (e) => {
      const theme = e.target.value;
      applyTheme(theme);
      await global.AppDB.saveSettings({ theme });
      await actions.refreshData();
      showToast(`${theme === 'dark' ? 'Dark' : 'Light'} mode enabled.`);
    });

    container.querySelector('#set-week-start').addEventListener('change', async (e) => {
      await global.AppDB.saveSettings({ weekStartsOn: Number(e.target.value) });
      await actions.refreshData();
      showToast('Week start preference saved.');
    });

    container.querySelector('#set-export-btn').addEventListener('click', async () => {
      const payload = await global.AppDB.exportAllData();
      downloadJsonFile(`daily-tracker-backup-${toLocalDateStr()}.json`, payload);
      showToast('Backup exported as JSON.');
    });

    let pendingImportPayload = null;
    const previewBox = container.querySelector('#import-preview-box');
    const previewText = container.querySelector('#import-preview-text');

    container.querySelector('#set-import-file').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const validation = global.AppDB.validateBackupPayload(parsed);
        if (!validation.valid) {
          showToast(validation.error, true);
          e.target.value = '';
          return;
        }
        pendingImportPayload = parsed;
        const d = validation.data;
        previewText.innerHTML = `
          <strong>Validated Backup Ready:</strong> ${escapeHtml(file.name)}<br/>
          Contains <strong>${d.categories.length}</strong> categories, <strong>${d.habits.length}</strong> habits, and <strong>${d.dailyRecords.length}</strong> daily records.
        `;
        previewBox.style.display = 'block';
      } catch (err) {
        showToast('Invalid JSON file: ' + err.message, true);
      }
      e.target.value = '';
    });

    container.querySelector('#import-backup-first-btn').addEventListener('click', async () => {
      const payload = await global.AppDB.exportAllData();
      downloadJsonFile(`daily-tracker-pre-restore-${toLocalDateStr()}.json`, payload);
      showToast('Current data backed up.');
    });

    container.querySelector('#import-cancel-btn').addEventListener('click', () => {
      pendingImportPayload = null;
      previewBox.style.display = 'none';
    });

    container.querySelector('#import-confirm-btn').addEventListener('click', async () => {
      if (!pendingImportPayload) return;
      const ok = await confirmDialog({
        title: 'Restore Backup',
        message: 'This will replace all existing categories, habits, and daily records with the imported backup. Continue?',
        confirmText: 'Restore Data',
        danger: true
      });
      if (!ok) return;
      await global.AppDB.restoreAllData(pendingImportPayload);
      pendingImportPayload = null;
      await actions.refreshData();
      applyTheme(state.settings.theme);
      showToast('Backup restored successfully.');
      renderSettings(container, state, actions);
    });

    container.querySelector('#set-clear-all-btn').addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Clear All Data',
        message: 'Are you sure you want to permanently delete all categories, habits, and daily records? This cannot be undone unless you have a JSON backup.',
        confirmText: 'Delete Everything',
        danger: true
      });
      if (!ok) return;
      await global.AppDB.clearAllData();
      await actions.refreshData();
      showToast('All data cleared.');
      renderSettings(container, state, actions);
    });
  }

  global.AppViews = global.AppViews || {};
  global.AppViews.settings = renderSettings;
})(window);
