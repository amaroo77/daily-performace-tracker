(function (global) {
  'use strict';

  const { escapeHtml } = global.AppUtils;

  function showToast(message, isError = false) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = `toast${isError ? ' toast-error' : ''}`;
    el.textContent = message;
    root.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3000);
  }

  function openModal({ title, bodyHtml, footerHtml = '', onMount = null }) {
    const root = document.getElementById('modal-root');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    const footerEl = document.getElementById('modal-footer');

    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    footerEl.innerHTML = footerHtml;
    root.hidden = false;

    if (typeof onMount === 'function') {
      onMount({ root, bodyEl, footerEl, close: closeModal });
    }
  }

  function closeModal() {
    const root = document.getElementById('modal-root');
    if (root) root.hidden = true;
  }

  function confirmDialog({ title, message, confirmText = 'Confirm', danger = false }) {
    return new Promise((resolve) => {
      openModal({
        title,
        bodyHtml: `<p style="margin: 0; color: var(--text-secondary);">${escapeHtml(message)}</p>`,
        footerHtml: `
          <button type="button" class="btn" id="confirm-cancel-btn">Cancel</button>
          <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="confirm-ok-btn">${escapeHtml(confirmText)}</button>
        `,
        onMount: ({ footerEl, close }) => {
          footerEl.querySelector('#confirm-cancel-btn').addEventListener('click', () => {
            close();
            resolve(false);
          });
          footerEl.querySelector('#confirm-ok-btn').addEventListener('click', () => {
            close();
            resolve(true);
          });
        }
      });
    });
  }

  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    const label = document.getElementById('sidebar-theme-label');
    if (label) {
      label.textContent = t === 'dark' ? 'Light Mode' : 'Dark Mode';
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const closeBtn = document.getElementById('modal-close-btn');
    const root = document.getElementById('modal-root');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (root) {
      root.addEventListener('click', (e) => {
        if (e.target === root) closeModal();
      });
    }
  });

  global.AppUI = {
    showToast,
    openModal,
    closeModal,
    confirmDialog,
    applyTheme
  };
})(window);
