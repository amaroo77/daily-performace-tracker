(function (global) {
  'use strict';

  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  /**
   * Returns local YYYY-MM-DD string from a Date object (never uses UTC toISOString).
   */
  function toLocalDateStr(date = new Date()) {
    const y = date.getFullYear();
    const m = pad2(date.getMonth() + 1);
    const d = pad2(date.getDate());
    return `${y}-${m}-${d}`;
  }

  /**
   * Parses YYYY-MM-DD into a local Date at midnight (00:00:00 local time).
   */
  function parseLocalDate(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d, 0, 0, 0, 0);
  }

  function addDays(dateStr, deltaDays) {
    const d = parseLocalDate(dateStr);
    d.setDate(d.getDate() + deltaDays);
    return toLocalDateStr(d);
  }

  function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
  }

  function daysInYear(year) {
    return isLeapYear(year) ? 366 : 365;
  }

  function formatDisplayDate(dateStr) {
    const d = parseLocalDate(dateStr);
    const weekday = WEEKDAYS_LONG[d.getDay()];
    const day = d.getDate();
    const month = d.toLocaleString('en-US', { month: 'long' });
    const year = d.getFullYear();
    return `${weekday}, ${day} ${month} ${year}`;
  }

  function formatShortDate(dateStr) {
    const d = parseLocalDate(dateStr);
    return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
  }

  function getWeekday(dateStr) {
    return parseLocalDate(dateStr).getDay(); // 0=Sun..6=Sat
  }

  function generateId(prefix) {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
    }
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function round1(num) {
    return Math.round(num * 10) / 10;
  }

  function formatPct(val) {
    if (val === null || val === undefined || Number.isNaN(val)) return 'N/A';
    return `${Math.round(val)}%`;
  }

  /**
   * Consistent 6-tier performance color gradient (or custom user color if explicitly set):
   * 0%: Grey | 1-20%: Very dark red | 21-40%: Red/orange | 41-60%: Yellow | 61-80%: Light green | 81-100%: Strong green
   */
  function getPerformanceColor(percentage, customColor = null) {
    if (customColor && typeof customColor === 'string' && customColor !== 'auto') {
      return customColor;
    }
    const p = Number(percentage);
    if (Number.isNaN(p) || p <= 0) return 'var(--perf-0)';
    if (p <= 20) return 'var(--perf-1)';
    if (p <= 40) return 'var(--perf-2)';
    if (p <= 60) return 'var(--perf-3)';
    if (p <= 80) return 'var(--perf-4)';
    return 'var(--perf-5)';
  }

  function downloadJsonFile(filename, dataObj) {
    const json = JSON.stringify(dataObj, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function getWeekBounds(dateStr, weekStartsOn = 1) {
    const d = parseLocalDate(dateStr);
    const day = d.getDay();
    const diff = (day - weekStartsOn + 7) % 7;
    const start = new Date(d);
    start.setDate(d.getDate() - diff);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    return {
      start: toLocalDateStr(start),
      end: toLocalDateStr(end)
    };
  }

  function getMonthBounds(year, monthIndex) {
    const start = new Date(year, monthIndex, 1);
    const end = new Date(year, monthIndex + 1, 0);
    return {
      start: toLocalDateStr(start),
      end: toLocalDateStr(end)
    };
  }

  global.AppUtils = {
    MONTHS_SHORT,
    WEEKDAYS_LONG,
    WEEKDAYS_SHORT,
    toLocalDateStr,
    parseLocalDate,
    addDays,
    isLeapYear,
    daysInYear,
    formatDisplayDate,
    formatShortDate,
    getWeekday,
    generateId,
    escapeHtml,
    round1,
    formatPct,
    getPerformanceColor,
    downloadJsonFile,
    getWeekBounds,
    getMonthBounds
  };
})(window);
