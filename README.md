# DataLens Studio — Client-Side CSV & JSON Data Explorer

**DataLens Studio** is a zero-upload, privacy-first browser studio for profiling, querying, visualizing, and cleaning tabular CSV, TSV, and JSON datasets. Engineers and analysts frequently need to inspect data quality, uncover correlations, and fix missing or duplicate records without spinning up a Jupyter notebook or uploading sensitive files to third-party servers — DataLens Studio solves this directly in the browser with zero external runtime dependencies.

![App Preview](./preview.png)

## Key Features

- **Privacy-First Local Ingestion:** Drag-and-drop or paste `.csv`, `.tsv`, or `.json` files with an RFC-4180 compliant parser supporting quoted fields, automatic delimiter detection (`,`, `;`, `\t`, `|`), nested JSON object flattening, and inline syntax validation.
- **Automated Data Quality Audit & Column Profiler:** Automatic schema type inference (`number`, `categorical`, `date`, `boolean`, `string`), completeness scoring, IQR 1.5x statistical outlier detection, descriptive statistics (mean, median, min, max, standard deviation), inline SVG sparkline histograms, and top-value frequency distributions.
- **Interactive SVG Visual Explorer:** Dependency-free vector charting studio supporting **Bar Charts** (Sum, Average, Count, Min, Max), **Distribution Histograms** with mean reference lines, **Scatter Plots** with OLS linear regression trendlines and live **Pearson $r$** correlation calculations, and **Time Series Area Charts** — all with hover tooltips and one-click SVG export.
- **One-Click Data Cleaning with Undo History:** Immutable cleaning transforms to remove duplicate rows, impute missing numeric values with column medians, fill missing categories with column modes, and normalize whitespace — backed by an undo stack (`Ctrl+Z`) and full dataset reset.
- **Multi-Rule Filtering, Sorting & Export:** Combine stacked conditional filter rules (`contains`, `equals`, `>`, `>=`, `<`, `<=`, `is empty`) with real-time full-text search highlighting, multi-column sorting, paginated inspection, and clean CSV / JSON export of filtered slices.
- **Adaptive Light & Dark Theme:** Responsive layout designed for desktop and tablet viewports with persistent Light/Dark mode switching.

## Tech Stack

- **Core:** Vanilla JavaScript (ES Modules), HTML5, CSS3 Custom Properties
- **Visualization:** Custom interactive SVG rendering engine (zero third-party charting libraries)
- **State & Data Engine:** Unidirectional reactive store (`src/store/state.js`), RFC-4180 parser & serializer (`src/data/parser.js`), statistical profiler (`src/data/profiler.js`), and immutable cleaning pipeline (`src/data/cleaner.js`)
- **Preloaded Sample Datasets:** Deterministic generators for SaaS Revenue, E-Commerce Fulfillment, and API Telemetry Logs (`src/data/samples.js`)

## Project Structure

```text
2026-12-01-datalens-studio/
├── index.html
├── preview.png
├── styles/
│   ├── tokens.css         # Light & dark theme design tokens
│   ├── layout.css         # Responsive shell and grid layouts
│   └── components.css     # Cards, data grid, profiler, charts, modals
└── src/
    ├── main.js            # Application bootstrap & event orchestration
    ├── store/state.js     # Reactive store with undo history & selectors
    ├── data/
    │   ├── parser.js      # RFC-4180 CSV/TSV parser, JSON flattener & exporters
    │   ├── profiler.js    # Type inference, descriptive stats, IQR & Pearson r
    │   ├── cleaner.js     # Pure immutable cleaning transforms
    │   └── samples.js     # Realistic deterministic sample datasets
    ├── charts/svgCharts.js
    └── ui/                # Modular UI views (KPI bar, charts, profiler, grid, filters, modal)
```

## Getting Started

Because DataLens Studio uses native ES Modules with zero build steps or package dependencies, you can run it locally with any static HTTP server:

1. **Clone the repository:**
   ```bash
   git clone https://github.com/WiktorSypniewski/2026-12-01-datalens-studio.git
   cd 2026-12-01-datalens-studio
   ```

2. **Start a local static server:**
   ```bash
   # Using Python 3
   python -m http.server 8000
   ```
   *(Or using Node.js: `npx serve .`)*

3. **Open in your browser:**
   Navigate to `http://localhost:8000` to start exploring the built-in datasets or drag-and-drop your own CSV/JSON file.
