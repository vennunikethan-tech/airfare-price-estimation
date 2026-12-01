/**
 * ============================================================================
 * AIRFAREQ — Airline Analyst Dashboard Controller (analyst.js)
 * ============================================================================
 *
 * Hello student developer! This file drives the Market Analytics workspace:
 *   1. Fetches statistical aggregations from FastAPI: `/api/analytics/overview`.
 *   2. Backend executes fast SQL queries on indexed SQLite (airfareq.db),
 *      which contains the full 300,153 records from Cleaned_Airfare_Dataset_With_Dates.csv.
 *   3. Populates 5 KPI summary cards:
 *      - Total Filtered Volume
 *      - Average Market Price
 *      - Floor (Min) Price
 *      - Ceiling (Max) Price
 *      - Average Transit Duration
 *   4. Visualizes market patterns across 6 interactive Chart.js charts:
 *      - Carrier Fare Distribution
 *      - Top Route Pricing Trajectory
 *      - Cabin Class Volume & Price Ratio
 *      - Intermediate Stops Fare Sensitivity
 *      - Flight Duration Intervals vs Airfare
 *      - Departure Time Window Pricing Curves
 *   5. Allows interactive multi-parameter filtering by City, Carrier, Cabin, Stops.
 * ============================================================================
 */

const AnalystDashboard = {
  charts: {},

  /**
   * Initializes event listeners when the page loads.
   */
  init() {
    const filterForm = document.getElementById('analyst-filter-form');
    if (filterForm) {
      filterForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.loadData();
      });
    }

    const resetBtn = document.getElementById('btn-reset-analyst-filters');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        document.getElementById('analyst-source').value = 'all';
        document.getElementById('analyst-dest').value = 'all';
        document.getElementById('analyst-airline').value = 'all';
        document.getElementById('analyst-class').value = 'all';
        document.getElementById('analyst-stops').value = 'all';
        this.loadData();
      });
    }
  },

  /**
   * Reads filter dropdown values and requests aggregated analytics from the backend.
   */
  async loadData() {
    const src = document.getElementById('analyst-source')?.value || 'all';
    const dest = document.getElementById('analyst-dest')?.value || 'all';
    const air = document.getElementById('analyst-airline')?.value || 'all';
    const cls = document.getElementById('analyst-class')?.value || 'all';
    const stops = document.getElementById('analyst-stops')?.value || 'all';

    const params = new URLSearchParams({
      source_city: src,
      destination_city: dest,
      airline: air,
      class_type: cls,
      stops: stops
    });

    const btn = document.getElementById('btn-apply-analyst-filters');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<div class="spinner"></div> Updating...`;
    }

    try {
      const resp = await fetch(`https://airfare-price-estimation.onrender.com/api/analytics/overview?${params.toString()}`);
      if (!resp.ok) throw new Error("Could not retrieve market analytics.");

      const data = await resp.json();
      this.renderKPIs(data.kpis);
      this.renderCharts(data);

      App.showToast(`Analytics refreshed (${Number(data.kpis.total_records).toLocaleString()} records analyzed)`, "info");
    } catch (err) {
      console.error("Analyst load error:", err);
      App.showToast(err.message, "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `Apply Filters`;
      }
    }
  },

  /**
   * Injects numerical values into the 5 top-level KPI cards.
   */
  renderKPIs(kpis) {
    document.getElementById('kpi-total-records').textContent = Number(kpis.total_records).toLocaleString();
    document.getElementById('kpi-avg-fare').textContent = App.formatINR(kpis.avg_price);
    document.getElementById('kpi-min-fare').textContent = App.formatINR(kpis.min_price);
    document.getElementById('kpi-max-fare').textContent = App.formatINR(kpis.max_price);
    document.getElementById('kpi-avg-duration').textContent = `${kpis.avg_duration} hrs`;
  },

  /**
   * Renders and updates all 6 Chart.js canvas elements.
   */
  renderCharts(data) {
    this.renderAirlinesChart(data.airline_fares);
    this.renderRoutesChart(data.route_fares);
    this.renderClassChart(data.class_distribution);
    this.renderStopsChart(data.stops_distribution);
    this.renderDurationChart(data.duration_distribution);
    this.renderDepartureChart(data.departure_time_distribution);
  },

  /**
   * Helper to destroy existing Chart.js instances before re-drawing.
   */
  destroyChart(id) {
    if (this.charts[id]) {
      this.charts[id].destroy();
      delete this.charts[id];
    }
  },

  // 1. Airline Fare Distribution Chart
  renderAirlinesChart(items) {
    const ctx = document.getElementById('chart-airline-fares')?.getContext('2d');
    if (!ctx) return;
    this.destroyChart('airline');

    this.charts['airline'] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: items.map(i => i.airline.replace('_', ' ')),
        datasets: [
          {
            label: 'Average Fare (₹)',
            data: items.map(i => i.avg_price),
            backgroundColor: '#0066ff',
            borderRadius: 5
          },
          {
            label: 'Minimum Fare (₹)',
            data: items.map(i => i.min_price),
            backgroundColor: '#10b981',
            borderRadius: 5
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#94a3b8', font: { weight: '600' } } },
          tooltip: {
            callbacks: {
              label: (c) => ` ${c.dataset.label}: ₹${Number(c.parsed.y).toLocaleString('en-IN')}`
            }
          }
        },
        scales: {
          x: { ticks: { color: '#94a3b8', font: { weight: '600' } }, grid: { color: 'rgba(255,255,255,0.05)' } },
          y: { ticks: { color: '#94a3b8', callback: (v) => '₹' + Number(v).toLocaleString('en-IN') }, grid: { color: 'rgba(255,255,255,0.05)' } }
        }
      }
    });
  },

  // 2. Top Routes Chart (Horizontal Bar Chart)
  renderRoutesChart(items) {
    const ctx = document.getElementById('chart-route-fares')?.getContext('2d');
    if (!ctx) return;
    this.destroyChart('route');

    this.charts['route'] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: items.map(i => i.route),
        datasets: [{
          label: 'Average Route Fare (₹)',
          data: items.map(i => i.avg_price),
          backgroundColor: '#38bdf8',
          borderRadius: 5
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (c) => ` Avg Route Fare: ₹${Number(c.parsed.x).toLocaleString('en-IN')}`
            }
          }
        },
        scales: {
          x: { ticks: { color: '#94a3b8', callback: (v) => '₹' + Number(v).toLocaleString('en-IN') }, grid: { color: 'rgba(255,255,255,0.05)' } },
          y: { ticks: { color: '#94a3b8', font: { weight: '600' } }, grid: { color: 'rgba(255,255,255,0.05)' } }
        }
      }
    });
  },

  // 3. Cabin Class Comparison Doughnut Chart
  renderClassChart(items) {
    const ctx = document.getElementById('chart-class-fares')?.getContext('2d');
    if (!ctx) return;
    this.destroyChart('class');

    this.charts['class'] = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: items.map(i => `${i.class} (Avg ₹${Math.round(i.avg_price).toLocaleString('en-IN')})`),
        datasets: [{
          data: items.map(i => i.count),
          backgroundColor: ['#0066ff', '#8b5cf6'],
          borderColor: '#182238',
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { color: '#cbd5e1', font: { weight: '600' } } }
        }
      }
    });
  },

  // 4. Intermediate Stops Fare Impact Chart
  renderStopsChart(items) {
    const ctx = document.getElementById('chart-stops-fares')?.getContext('2d');
    if (!ctx) return;
    this.destroyChart('stops');

    this.charts['stops'] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: items.map(i => `${i.stops.toUpperCase()} STOP`),
        datasets: [{
          label: 'Average Fare by Stops (₹)',
          data: items.map(i => i.avg_price),
          backgroundColor: ['#10b981', '#0ea5e9', '#f59e0b'],
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: '#94a3b8', font: { weight: '600' } }, grid: { color: 'rgba(255,255,255,0.05)' } },
          y: { ticks: { color: '#94a3b8', callback: (v) => '₹' + Number(v).toLocaleString('en-IN') }, grid: { color: 'rgba(255,255,255,0.05)' } }
        }
      }
    });
  },

  // 5. Flight Duration Intervals vs Airfare Chart
  renderDurationChart(items) {
    const ctx = document.getElementById('chart-duration-fares')?.getContext('2d');
    if (!ctx) return;
    this.destroyChart('duration');

    this.charts['duration'] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: items.map(i => i.duration_bin),
        datasets: [{
          label: 'Average Fare by Duration (₹)',
          data: items.map(i => i.avg_price),
          backgroundColor: '#6366f1',
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.05)' } },
          y: { ticks: { color: '#94a3b8', callback: (v) => '₹' + Number(v).toLocaleString('en-IN') }, grid: { color: 'rgba(255,255,255,0.05)' } }
        }
      }
    });
  },

  // 6. Departure Time Window Pricing Curves Chart
  renderDepartureChart(items) {
    const ctx = document.getElementById('chart-departure-fares')?.getContext('2d');
    if (!ctx) return;
    this.destroyChart('dep');

    this.charts['dep'] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: items.map(i => i.departure_time.replace('_', ' ')),
        datasets: [{
          label: 'Average Fare by Departure Window (₹)',
          data: items.map(i => i.avg_price),
          backgroundColor: '#0ea5e9',
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: '#94a3b8', font: { weight: '600' } }, grid: { color: 'rgba(255,255,255,0.05)' } },
          y: { ticks: { color: '#94a3b8', callback: (v) => '₹' + Number(v).toLocaleString('en-IN') }, grid: { color: 'rgba(255,255,255,0.05)' } }
        }
      }
    });
  }
};

// Initialize Analyst Dashboard when DOM is loaded
document.addEventListener('DOMContentLoaded', () => AnalystDashboard.init());
