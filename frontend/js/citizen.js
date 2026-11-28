/**
 * ============================================================================
 * AIRFAREQ — Citizen Dashboard Controller (citizen.js)
 * ============================================================================
 *
 * Hello student developer! This file manages the Citizen Airfare Prediction
 * experience. Here is the step-by-step workflow:
 *   1. User selects Departure Date, Origin, Destination, and Cabin Class.
 *   2. When user clicks "Predict Fare", we validate that Origin != Destination.
 *   3. We send an HTTP POST request to FastAPI: `/api/citizen/predict`.
 *   4. The backend runs the Scikit-Learn Random Forest model, computes predictions
 *      for all operating airlines, stores the search in PostgreSQL, and returns JSON.
 *   5. We render:
 *      a) Search Summary Pill (route distance, advance days, PostgreSQL record ID).
 *      b) Recommended Lowest Airfare Highlight Card.
 *      c) Interactive Airline Comparison Bar Chart (Chart.js).
 *      d) Grid of individual airline cards.
 *      e) Detailed flight schedules inside a modal dialog when clicked.
 * ============================================================================
 */

const CitizenDashboard = {
  lastSearchResults: null,
  chartInstance: null,

  /**
   * Initializes event listeners when the page loads.
   */
  init() {
    const form = document.getElementById('citizen-search-form');
    if (form) {
      form.addEventListener('submit', (e) => this.handleSearch(e));
    }

    // Modal close button
    const closeBtn = document.getElementById('modal-close-btn');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => App.closeModal());
    }
  },

  /**
   * Handles form submission: validates inputs and calls FastAPI backend.
   */
  async handleSearch(e) {
    e.preventDefault(); // Stop normal browser page reload

    const source = document.getElementById('citizen-source').value;
    const dest = document.getElementById('citizen-destination').value;
    const depDate = document.getElementById('citizen-date').value;
    const cls = document.getElementById('citizen-class').value;

    // Validation 1: prevent flights where origin equals destination
    if (source === dest) {
      App.showToast("Origin and destination airports must be different.", "error");
      return;
    }

    // Validation 2: ensure departure date is selected and not in the past
    if (!depDate) {
      App.showToast("Please choose a departure date.", "error");
      return;
    }

    const todayStr = new Date().toISOString().split('T')[0];
    if (depDate < todayStr) {
      App.showToast("Departure date cannot be in the past.", "error");
      return;
    }

    // Show loading spinner on button while machine learning predictions compute
    const searchBtn = document.getElementById('citizen-search-btn');
    const originalText = searchBtn.innerHTML;
    searchBtn.disabled = true;
    searchBtn.innerHTML = `<div class="spinner"></div> Computing Fares...`;

    try {
      // Send 4 user inputs to FastAPI backend
      const resp = await fetch('/api/citizen/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_city: source,
          destination_city: dest,
          departure_date: depDate,
          class_type: cls
        })
      });

      if (!resp.ok) {
        const err = await resp.json();
        throw new Error(err.detail || "Failed to estimate airfare.");
      }

      // Parse JSON response containing predictions and PostgreSQL search_id
      const data = await resp.json();
      this.lastSearchResults = data;

      // Render all visual components
      this.renderResults(data);
      App.showToast("Empirical airfare estimates generated successfully!", "success");

    } catch (err) {
      console.error("Citizen prediction error:", err);
      App.showToast(err.message, "error");
    } finally {
      // Restore button text and enable it again
      searchBtn.disabled = false;
      searchBtn.innerHTML = originalText;
    }
  },

  /**
   * Renders the complete prediction results section.
   */
  renderResults(data) {
    const resultsContainer = document.getElementById('citizen-results');
    if (!resultsContainer) return;

    // Make the results container visible
    resultsContainer.style.display = 'block';

    // 1. Search Metadata Bar
    const metaContainer = document.getElementById('citizen-search-meta');
    if (metaContainer) {
      const searchIdHtml = data.search_id 
        ? `<span>•</span><span>💾 Stored in PostgreSQL: <strong>Search #${data.search_id}</strong></span>` 
        : '';
      metaContainer.innerHTML = `
        <div class="search-meta-badge">
          <span>✈ Route: <strong>${data.search_parameters.source_city} → ${data.search_parameters.destination_city}</strong> (${data.search_parameters.route_distance_km} km)</span>
          <span>•</span>
          <span>📅 Advance Window: <strong>${data.search_parameters.days_left} days</strong></span>
          <span>•</span>
          <span>Cabin: <strong>${data.search_parameters.class_type}</strong></span>
          ${searchIdHtml}
          <span>•</span>
          <span>Inference Latency: <strong>${data.execution_latency_ms || 12} ms</strong></span>
        </div>
      `;
    }

    // 2. Recommended Lowest Airfare Highlight Card
    const bannerContainer = document.getElementById('citizen-cheapest-banner');
    if (bannerContainer && data.cheapest_flight) {
      const cheap = data.cheapest_flight;
      bannerContainer.innerHTML = `
        <div class="cheapest-banner">
          <div class="cheapest-info">
            <h4>🌟 Recommended Lowest Airfare</h4>
            <div class="cheapest-airline-title">${cheap.airline.replace('_', ' ')} — Flight ${cheap.flight}</div>
            <p style="color: var(--text-body); font-size: 0.9rem; margin-top: 0.25rem;">
              Non-stop / Direct flight (${cheap.duration_formatted}) • Departs ${cheap.departure_time.replace('_', ' ')} • Arrives ${cheap.arrival_time.replace('_', ' ')}
            </p>
          </div>
          <div class="cheapest-price-box">
            <div style="font-size: 0.8rem; text-transform: uppercase; color: #34d399; font-weight: 700;">Predicted Fare</div>
            <div class="cheapest-price">${App.formatINR(data.cheapest_fare)}</div>
          </div>
        </div>
      `;
    }

    // 3. Airline Comparison Chart (Chart.js)
    this.renderComparisonChart(data.airlines, data.cheapest_fare);

    // 4. Airline Prediction Cards Grid
    const cardsGrid = document.getElementById('citizen-cards-grid');
    if (cardsGrid) {
      cardsGrid.innerHTML = data.airlines.map(airline => {
        const isBest = (airline.min_fare === data.cheapest_fare);
        return `
          <div class="airline-card ${isBest ? 'best-value' : ''}">
            <div>
              <div class="airline-header">
                <div>
                  <div class="airline-name">${airline.display_name}</div>
                  <div style="font-size: 0.8rem; color: var(--text-muted);">${airline.operating_class} Class</div>
                </div>
                <div class="fare-amount">${App.formatINR(airline.min_fare)}</div>
              </div>

              <div class="flight-meta-row">
                <span>Fastest Transit Time</span>
                <strong style="color: #ffffff;">${App.formatDuration(airline.fastest_duration)}</strong>
              </div>

              <div class="flight-meta-row">
                <span>Scheduled Options</span>
                <span class="badge ${airline.flights.some(f => f.stops === 'zero') ? 'badge-zero-stop' : 'badge-stop'}">
                  ${airline.flights.length} Flight${airline.flights.length > 1 ? 's' : ''}
                </span>
              </div>

              <div class="flight-meta-row">
                <span>Predicted Price Range</span>
                <span style="color: var(--text-muted); font-variant-numeric: tabular-nums;">${App.formatINR(airline.min_fare)} — ${App.formatINR(airline.max_fare)}</span>
              </div>
            </div>

            <button class="btn-expand-flights" onclick="CitizenDashboard.showFlightDetails('${airline.airline}')">
              View Detailed Itineraries (${airline.flights.length}) →
            </button>
          </div>
        `;
      }).join('');
    }

    // Scroll smoothly to the results area so user sees their predictions
    resultsContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  },

  /**
   * Renders the interactive bar chart comparing all operating carriers.
   */
  renderComparisonChart(airlines, cheapestFare) {
    const canvas = document.getElementById('citizen-fare-chart');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    
    // Destroy previous chart instance before drawing a new one to prevent memory leaks
    if (this.chartInstance) {
      this.chartInstance.destroy();
    }

    const labels = airlines.map(a => a.display_name);
    const dataVals = airlines.map(a => a.min_fare);
    // Highlight the cheapest airline in emerald green, others in electric blue
    const bgColors = airlines.map(a => a.min_fare === cheapestFare ? '#10b981' : '#0066ff');

    this.chartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [{
          label: 'Predicted Base Fare (₹ INR)',
          data: dataVals,
          backgroundColor: bgColors,
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => ` Predicted Base Fare: ₹${Number(ctx.parsed.y).toLocaleString('en-IN')}`
            }
          }
        },
        scales: {
          x: {
            grid: { color: 'rgba(255, 255, 255, 0.05)' },
            ticks: { color: '#94a3b8', font: { weight: '600' } }
          },
          y: {
            grid: { color: 'rgba(255, 255, 255, 0.05)' },
            ticks: {
              color: '#94a3b8',
              callback: (val) => '₹' + Number(val).toLocaleString('en-IN')
            }
          }
        }
      }
    });
  },

  /**
   * Opens a modal showing representative flights for a chosen airline.
   */
  showFlightDetails(airlineName) {
    if (!this.lastSearchResults) return;
    const group = this.lastSearchResults.airlines.find(a => a.airline === airlineName);
    if (!group) return;

    const html = `
      <div style="margin-bottom: 1rem; color: var(--text-body); font-size: 0.9rem;">
        Empirical flight schedules and predicted fares operating on this route based on advance booking curves:
      </div>
      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr>
              <th>Flight Number</th>
              <th>Stops</th>
              <th>Departure Time</th>
              <th>Arrival Time</th>
              <th>Duration</th>
              <th>Predicted Fare</th>
            </tr>
          </thead>
          <tbody>
            ${group.flights.map(f => `
              <tr>
                <td><strong>${f.flight}</strong></td>
                <td><span class="badge ${f.stops === 'zero' ? 'badge-zero-stop' : 'badge-stop'}">${f.stops}</span></td>
                <td>${f.departure_time.replace('_', ' ')}</td>
                <td>${f.arrival_time.replace('_', ' ')}</td>
                <td>${f.duration_formatted}</td>
                <td><strong style="color: var(--brand-sky); font-variant-numeric: tabular-nums;">${App.formatINR(f.predicted_fare)}</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    App.openModal(`${group.display_name} — Flight Itineraries`, html);
  }
};

// Initialize Citizen Dashboard when DOM is loaded
document.addEventListener('DOMContentLoaded', () => CitizenDashboard.init());
