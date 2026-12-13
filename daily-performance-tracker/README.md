# Daily Performance Tracker (Offline-First)

A clean, responsive, 100% offline-first Daily Performance Tracker built with **HTML5**, **CSS3**, **Vanilla JavaScript**, and **IndexedDB**—with zero external dependencies or backend servers.

## Folder Structure

```text
daily-performance-tracker/
├── index.html                  # Main application shell
├── manifest.json               # PWA manifest for offline installation
├── sw.js                       # Service Worker for offline caching over HTTP/HTTPS
├── README.md                   # Documentation
├── css/
│   ├── variables.css           # Light/dark theme tokens & heatmap color scale
│   ├── layout.css              # Responsive desktop sidebar & mobile navigation
│   └── components.css          # Cards, modals, forms, checklist, heatmap, charts
└── js/
    ├── utils.js                # Local calendar date helpers, leap-year support, IDs
    ├── db.js                   # IndexedDB storage layer (categories, habits, dailyRecords, settings)
    ├── engine.js               # Scheduling, snapshot-preserving scoring, and analytics engine
    ├── charts.js               # Pure SVG line, bar, and comparison charts
    ├── heatmap.js              # GitHub-style yearly contribution heatmap (365/366 days)
    ├── ui.js                   # Modals, confirmation dialogs, toasts, theme helpers
    ├── app.js                  # App bootstrap & navigation router
    └── views/
        ├── dashboard.js        # Today's overview, category cards, heatmap preview
        ├── checklist.js        # Daily checklist, auto-save, Finalize/Reopen Day
        ├── history.js          # Full-year heatmap & historical day inspector
        ├── analytics.js        # Overall, Category, Habit & Historical Comparison analytics
        ├── habits.js           # Category & Habit CRUD, custom scoring & schedules
        └── settings.js         # Theme, preferences, JSON export/import/restore
```

## Running Locally

### Option 1: Direct File Open (Zero Setup)
Open `index.html` directly in any modern browser (Chrome, Edge, Firefox, Safari). All scripts use standard `<script defer>` loading and IndexedDB works locally without a server.

### Option 2: Local Static Server (Recommended for PWA / Service Worker)
Run a local static server from the `daily-performance-tracker` folder:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` in your browser.

## Using It Offline

1. **Direct File Mode (`file://`)**: Everything is bundled locally with zero CDN calls, so it works offline immediately.
2. **Local Server Mode (`http://localhost:8080`)**: When opened once over HTTP/HTTPS, `sw.js` caches all HTML, CSS, and JS files locally. You can disconnect from the internet or install it as a standalone desktop/mobile web app and continue using it offline.
3. **Persistence**: Every habit selection, category edit, and finalized day is automatically saved to **IndexedDB** (`daily_performance_tracker_db`) and persists across browser restarts.

## Backing Up and Restoring Data

1. **Export Backup**: Go to **Settings & Backup** → click **Export All Data (JSON)**. A timestamped `.json` file containing all categories, habits, daily records, and settings will download to your device.
2. **Restore Backup**: Go to **Settings & Backup** → click **Import / Restore JSON Backup** and select your `.json` file.
   - The app validates the JSON structure before modifying anything.
   - You can click **Download Current Backup First** before confirming **Replace Existing Data & Restore**.
