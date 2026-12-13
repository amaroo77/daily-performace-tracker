(function (global) {
  'use strict';

  const state = {
    currentView: 'dashboard',
    viewParams: {},
    categories: [],
    habits: [],
    dailyRecords: [],
    dailyRecordsMap: new Map(),
    settings: Object.assign({}, global.AppDB.DEFAULT_SETTINGS),
    selectedChecklistDate: null,
    selectedHistoryDate: null,
    selectedHistoryYear: null,
    analyticsCategoryId: null
  };

  async function refreshData() {
    const [categories, habits, dailyRecords, settings] = await Promise.all([
      global.AppDB.getCategories(),
      global.AppDB.getHabits(),
      global.AppDB.getDailyRecords(),
      global.AppDB.getSettings()
    ]);

    state.categories = categories.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
    state.habits = habits.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
    state.dailyRecords = dailyRecords;
    state.dailyRecordsMap = new Map(dailyRecords.map((r) => [r.date, r]));
    state.settings = settings;
  }

  function closeMobileDrawer() {
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    const menuBtn = document.getElementById('mobile-menu-btn');
    if (sidebar) sidebar.classList.remove('open');
    if (backdrop) backdrop.hidden = true;
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
  }

  function openMobileDrawer() {
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    const menuBtn = document.getElementById('mobile-menu-btn');
    if (sidebar) sidebar.classList.add('open');
    if (backdrop) backdrop.hidden = false;
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'true');
  }

  function updateActiveNav(viewName) {
    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-view') === viewName);
    });
  }

  function renderCurrentView() {
    const container = document.getElementById('view-container');
    const renderer = global.AppViews?.[state.currentView];
    if (!container || typeof renderer !== 'function') return;
    updateActiveNav(state.currentView);
    renderer(container, state, actions, state.viewParams);
  }

  const actions = {
    refreshData,
    navigate(viewName, params = {}) {
      state.currentView = viewName;
      state.viewParams = params;
      closeMobileDrawer();
      renderCurrentView();
      const main = document.getElementById('main-content');
      if (main) main.scrollTop = 0;
      window.scrollTo(0, 0);
    }
  };

  async function toggleThemeQuick() {
    const next = state.settings.theme === 'dark' ? 'light' : 'dark';
    global.AppUI.applyTheme(next);
    state.settings = await global.AppDB.saveSettings({ theme: next });
    if (state.currentView === 'settings') {
      renderCurrentView();
    }
  }

  async function init() {
    await global.AppDB.openDB();
    await refreshData();
    global.AppUI.applyTheme(state.settings.theme);

    // Navigation clicks (desktop sidebar + mobile bottom nav)
    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const view = btn.getAttribute('data-view');
        actions.navigate(view, {});
      });
    });

    // Mobile drawer controls
    const menuBtn = document.getElementById('mobile-menu-btn');
    const closeBtn = document.getElementById('sidebar-close-btn');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (menuBtn) menuBtn.addEventListener('click', openMobileDrawer);
    if (closeBtn) closeBtn.addEventListener('click', closeMobileDrawer);
    if (backdrop) backdrop.addEventListener('click', closeMobileDrawer);

    // Quick theme toggles
    const sideThemeBtn = document.getElementById('sidebar-theme-btn');
    const mobileThemeBtn = document.getElementById('mobile-theme-btn');
    if (sideThemeBtn) sideThemeBtn.addEventListener('click', toggleThemeQuick);
    if (mobileThemeBtn) mobileThemeBtn.addEventListener('click', toggleThemeQuick);

    // Register Service Worker only on http/https (avoid errors on file://)
    if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    renderCurrentView();
  }

  document.addEventListener('DOMContentLoaded', () => {
    init().catch((err) => {
      console.error('Initialization failed:', err);
      const container = document.getElementById('view-container');
      if (container) {
        container.innerHTML = `
          <div class="empty-state">
            <h3>Failed to Initialize Local Database</h3>
            <p>${global.AppUtils.escapeHtml(err.message || 'IndexedDB is unavailable in this browser context.')}</p>
          </div>
        `;
      }
    });
  });

  global.App = { state, actions };
})(window);
