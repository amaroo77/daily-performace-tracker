(function (global) {
  'use strict';

  const DB_NAME = 'daily_performance_tracker_db';
  const DB_VERSION = 1;
  const STORES = {
    CATEGORIES: 'categories',
    HABITS: 'habits',
    DAILY_RECORDS: 'dailyRecords',
    SETTINGS: 'settings'
  };

  let dbInstance = null;

  const DEFAULT_SETTINGS = {
    id: 'app_settings',
    theme: 'light',
    weekStartsOn: 1 // 1 = Monday, 0 = Sunday
  };

  function openDB() {
    if (dbInstance) return Promise.resolve(dbInstance);
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORES.CATEGORIES)) {
          db.createObjectStore(STORES.CATEGORIES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.HABITS)) {
          const habitStore = db.createObjectStore(STORES.HABITS, { keyPath: 'id' });
          habitStore.createIndex('categoryId', 'categoryId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.DAILY_RECORDS)) {
          db.createObjectStore(STORES.DAILY_RECORDS, { keyPath: 'date' });
        }
        if (!db.objectStoreNames.contains(STORES.SETTINGS)) {
          db.createObjectStore(STORES.SETTINGS, { keyPath: 'id' });
        }
      };
      request.onsuccess = (event) => {
        dbInstance = event.target.result;
        dbInstance.onversionchange = () => {
          dbInstance.close();
          dbInstance = null;
        };
        resolve(dbInstance);
      };
      request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
    });
  }

  function runTx(storeName, mode, operation) {
    return openDB().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      let reqResult;
      try {
        const req = operation(store);
        if (req) {
          req.onsuccess = () => { reqResult = req.result; };
          req.onerror = () => reject(req.error);
        }
      } catch (err) {
        reject(err);
      }
      tx.oncomplete = () => resolve(reqResult);
      tx.onerror = () => reject(tx.error || new Error('Transaction failed'));
      tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
    }));
  }

  function getAll(storeName) {
    return runTx(storeName, 'readonly', (store) => store.getAll()).then((res) => res || []);
  }

  function getByKey(storeName, key) {
    return runTx(storeName, 'readonly', (store) => store.get(key));
  }

  function putItem(storeName, item) {
    return runTx(storeName, 'readwrite', (store) => store.put(item)).then(() => item);
  }

  function deleteItem(storeName, key) {
    return runTx(storeName, 'readwrite', (store) => store.delete(key));
  }

  async function getSettings() {
    const saved = await getByKey(STORES.SETTINGS, 'app_settings');
    return Object.assign({}, DEFAULT_SETTINGS, saved || {});
  }

  async function saveSettings(partial) {
    const current = await getSettings();
    const updated = Object.assign({}, current, partial, { id: 'app_settings' });
    await putItem(STORES.SETTINGS, updated);
    return updated;
  }

  async function exportAllData() {
    const [categories, habits, dailyRecords, settings] = await Promise.all([
      getAll(STORES.CATEGORIES),
      getAll(STORES.HABITS),
      getAll(STORES.DAILY_RECORDS),
      getSettings()
    ]);
    return {
      app: 'Daily Performance Tracker',
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      data: {
        categories,
        habits,
        dailyRecords,
        settings
      }
    };
  }

  function validateBackupPayload(payload) {
    if (!payload || typeof payload !== 'object') {
      return { valid: false, error: 'Backup file must be a JSON object.' };
    }
    const data = payload.data || payload;
    if (!Array.isArray(data.categories) || !Array.isArray(data.habits) || !Array.isArray(data.dailyRecords)) {
      return { valid: false, error: 'Backup must include categories, habits, and dailyRecords arrays.' };
    }
    for (const c of data.categories) {
      if (!c || typeof c.id !== 'string' || typeof c.name !== 'string') {
        return { valid: false, error: 'Invalid category entry in backup.' };
      }
    }
    for (const h of data.habits) {
      if (!h || typeof h.id !== 'string' || typeof h.categoryId !== 'string' || typeof h.name !== 'string') {
        return { valid: false, error: 'Invalid habit entry in backup.' };
      }
      if (!Array.isArray(h.scoringOptions)) {
        return { valid: false, error: `Habit "${h.name}" is missing scoringOptions.` };
      }
    }
    for (const r of data.dailyRecords) {
      if (!r || typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) {
        return { valid: false, error: 'Invalid dailyRecord date format in backup.' };
      }
    }
    return { valid: true, data };
  }

  async function restoreAllData(payload) {
    const check = validateBackupPayload(payload);
    if (!check.valid) {
      throw new Error(check.error);
    }
    const { categories, habits, dailyRecords, settings } = check.data;
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const storeNames = [STORES.CATEGORIES, STORES.HABITS, STORES.DAILY_RECORDS, STORES.SETTINGS];
      const tx = db.transaction(storeNames, 'readwrite');
      for (const name of storeNames) {
        tx.objectStore(name).clear();
      }
      const catStore = tx.objectStore(STORES.CATEGORIES);
      categories.forEach((c) => catStore.put(c));

      const habStore = tx.objectStore(STORES.HABITS);
      habits.forEach((h) => habStore.put(h));

      const recStore = tx.objectStore(STORES.DAILY_RECORDS);
      dailyRecords.forEach((r) => recStore.put(r));

      const setStore = tx.objectStore(STORES.SETTINGS);
      setStore.put(Object.assign({}, DEFAULT_SETTINGS, settings || {}, { id: 'app_settings' }));

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Restore transaction failed'));
    });
  }

  async function clearAllData() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const storeNames = [STORES.CATEGORIES, STORES.HABITS, STORES.DAILY_RECORDS];
      const tx = db.transaction(storeNames, 'readwrite');
      storeNames.forEach((name) => tx.objectStore(name).clear());
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Clear data failed'));
    });
  }

  global.AppDB = {
    STORES,
    DEFAULT_SETTINGS,
    openDB,
    getCategories: () => getAll(STORES.CATEGORIES),
    saveCategory: (cat) => putItem(STORES.CATEGORIES, cat),
    deleteCategory: (id) => deleteItem(STORES.CATEGORIES, id),
    getHabits: () => getAll(STORES.HABITS),
    saveHabit: (habit) => putItem(STORES.HABITS, habit),
    deleteHabit: (id) => deleteItem(STORES.HABITS, id),
    getDailyRecords: () => getAll(STORES.DAILY_RECORDS),
    getDailyRecord: (date) => getByKey(STORES.DAILY_RECORDS, date),
    saveDailyRecord: (rec) => putItem(STORES.DAILY_RECORDS, rec),
    deleteDailyRecord: (date) => deleteItem(STORES.DAILY_RECORDS, date),
    getSettings,
    saveSettings,
    exportAllData,
    validateBackupPayload,
    restoreAllData,
    clearAllData
  };
})(window);
