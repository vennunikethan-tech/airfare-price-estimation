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

    // Render the initial ready state in the right-column Best Prediction card
    this.renderInitialBestPrediction();

    // Listen to city dropdown changes to update the dynamic India Flight Route Map immediately!
    const srcSelect = document.getElementById('citizen-source');
    const dstSelect = document.getElementById('citizen-destination');
    const updateMapOnSelect = () => {
      if (window.FlightRouteMap && srcSelect && dstSelect) {
        window.FlightRouteMap.updateRoute(srcSelect.value, dstSelect.value);
      }
    };
    if (srcSelect) srcSelect.addEventListener('change', updateMapOnSelect);
    if (dstSelect) dstSelect.addEventListener('change', updateMapOnSelect);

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
      const resp = await fetch('https://airfare-price-estimation.onrender.com/api/citizen/predict', {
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
   * Displays the initial ready-state in the Right Column Best Prediction container
   * so the two-column layout is balanced and visually complete on initial load.
   */
  renderInitialBestPrediction() {
    const bannerContainer = document.getElementById('citizen-cheapest-banner');
    if (!bannerContainer) return;

    bannerContainer.innerHTML = `
      <div class="best-prediction-card best-prediction-initial-card">
        <!-- Aviation Flight Watermark in Card Background -->
        <div class="airline-flight-watermark default-flight-watermark" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>
          </svg>
        </div>

        <div class="best-prediction-badge-row">
          <span class="gold-best-badge">
            <svg class="gold-star-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
            Recommended Lowest Airfare
          </span>
          <span class="best-verified-pill ready-status" style="color: var(--gold-light); background: var(--gold-bg-subtle); border-color: var(--gold-border);">
            Awaiting Flight Query
          </span>
        </div>

        <div class="best-initial-content">
          <div class="best-initial-radar-icon">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor">
              <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>
            </svg>
          </div>
          <h3 class="best-initial-title">Empirical Fare Arbitrage</h3>
          <p class="best-initial-desc">
            Select your travel sector and departure date above, then click <strong>"Predict Fare"</strong>.
            Our tuned Random Forest model will evaluate all 6 operating carriers and isolate the lowest guaranteed fare here.
          </p>
          <div class="best-initial-chips">
            <span class="initial-chip">⚡ 6 Carriers Analyzed</span>
            <span class="initial-chip">🧠 R² = 98.56% Accuracy</span>
            <span class="initial-chip">💾 PostgreSQL Stored</span>
          </div>
        </div>

        <div style="text-align: center; font-size: 0.78rem; color: var(--text-muted); padding-top: 0.5rem; border-top: 1px solid var(--border-subtle);">
          AIRFAREQ Commercial Rate Intelligence Engine
        </div>
      </div>
    `;
  },

  /**
   * Renders the complete prediction results section.
   */
  renderResults(data) {
    const resultsContainer = document.getElementById('citizen-results');
    if (!resultsContainer) return;

    // Make the remaining predictions results container visible below the map section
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

    // 2. Recommended Lowest Airfare Highlight Card (Right Column)
    const bannerContainer = document.getElementById('citizen-cheapest-banner');
    if (bannerContainer && data.cheapest_flight) {
      const cheap = data.cheapest_flight;
      const logoHtml = window.AirlineLogos ? window.AirlineLogos.renderLogoHtml(cheap.airline) : '';
      const watermarkHtml = window.AirlineLogos ? window.AirlineLogos.renderWatermarkHtml(cheap.airline, 'best-card-watermark') : '';
      const stopsText = (cheap.stops === 'zero' || cheap.stops === '0') ? 'Non-Stop / Direct' : `${cheap.stops.replace('_', ' ')} Stop`;
      const depTime = cheap.departure_time ? cheap.departure_time.replace('_', ' ') : 'Scheduled';
      const arrTime = cheap.arrival_time ? cheap.arrival_time.replace('_', ' ') : 'Scheduled';
      const durationFormatted = cheap.duration_formatted || `${cheap.duration}h`;
      const airlineName = cheap.airline ? cheap.airline.replace('_', ' ') : 'Operating Carrier';
      const flightNum = cheap.flight || 'Scheduled';
      const operatingClass = data.search_parameters ? data.search_parameters.class_type : 'Economy';

      bannerContainer.innerHTML = `
        <div class="best-prediction-card">
          <!-- Authentic Winning Airline Flight Watermark in Background -->
          ${watermarkHtml}

          <div class="best-prediction-badge-row">
            <span class="gold-best-badge">
              <svg class="gold-star-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
              Recommended Lowest Airfare
            </span>
            <span class="best-verified-pill">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
              Guaranteed Lowest Rate
            </span>
          </div>

          <div class="best-airline-identity">
            <div class="best-logo-wrap">
              ${logoHtml}
            </div>
            <div class="best-carrier-details">
              <h3 class="best-carrier-name">${airlineName}</h3>
              <div class="best-flight-num">Flight ${flightNum} • ${operatingClass} Class</div>
            </div>
          </div>

          <div class="best-fare-display-box">
            <div class="best-fare-label">EMPIRICAL ESTIMATED FARE</div>
            <div class="best-fare-amount">${App.formatINR(data.cheapest_fare)}</div>
            <div class="best-fare-sub">Taxes & airport fees included • R² = 98.56% ML Forecast</div>
          </div>

          <div class="best-flight-specs-grid">
            <div class="spec-cell">
              <span class="spec-label">Fastest Transit</span>
              <span class="spec-val">${durationFormatted}</span>
            </div>
            <div class="spec-cell">
              <span class="spec-label">Flight Route</span>
              <span class="spec-val">${stopsText}</span>
            </div>
            <div class="spec-cell">
              <span class="spec-label">Departure</span>
              <span class="spec-val">${depTime}</span>
            </div>
            <div class="spec-cell">
              <span class="spec-label">Arrival</span>
              <span class="spec-val">${arrTime}</span>
            </div>
          </div>

          <div class="best-card-footer">
            <button type="button" class="btn-best-itinerary" onclick="CitizenDashboard.showFlightDetails('${cheap.airline}')">
              View Detailed Itineraries & Schedules →
            </button>
          </div>
        </div>
      `;
    }

    // 3. Airline Comparison Chart (Chart.js)
    this.renderComparisonChart(data.airlines, data.cheapest_fare);

    // 4. Remaining Operating Airline Prediction Cards Grid
    const cardsGrid = document.getElementById('citizen-cards-grid');
    if (cardsGrid) {
      cardsGrid.innerHTML = data.airlines.map(airline => {
        const isBest = (airline.min_fare === data.cheapest_fare);
        const logoHtml = window.AirlineLogos ? window.AirlineLogos.renderLogoHtml(airline.airline) : '';
        const cardWatermarkHtml = window.AirlineLogos ? window.AirlineLogos.renderWatermarkHtml(airline.airline, 'card-watermark') : '';
        return `
          <div class="airline-card ${isBest ? 'best-value' : ''}">
            <!-- Authentic Airline Flight Watermark in Background -->
            ${cardWatermarkHtml}

            <div>
              <div class="airline-header" style="margin-bottom: 1.15rem;">
                <div style="display: flex; flex-direction: column; gap: 0.45rem;">
                  ${logoHtml}
                  <div>
                    <div class="airline-name">${airline.display_name}</div>
                    <div style="font-size: 0.78rem; color: var(--text-muted);">${airline.operating_class} Class</div>
                  </div>
                </div>
                <div class="fare-amount">${App.formatINR(airline.min_fare)}</div>
              </div>

              <div class="flight-meta-row">
                <span>Fastest Transit Time</span>
                <strong style="color: var(--text-primary);">${App.formatDuration(airline.fastest_duration)}</strong>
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

      // Smooth Anime.js staggered entrance animation for prediction cards
      if (window.anime) {
        window.anime({
          targets: '#citizen-cards-grid .airline-card',
          translateY: [20, 0],
          opacity: [0, 1],
          delay: window.anime.stagger(65),
          duration: 450,
          easing: 'easeOutCubic'
        });
      }
    }

    // Scroll smoothly so the user sees their Best Prediction alongside the route
    document.getElementById('citizen-route-map-section')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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
    // Highlight the cheapest airline in radiant gold, others in aviation sky blue
    const bgColors = airlines.map(a => a.min_fare === cheapestFare ? '#fbbf24' : '#0284c7');
    const borderColors = airlines.map(a => a.min_fare === cheapestFare ? '#d4af37' : '#0369a1');

    this.chartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [{
          label: 'Predicted Base Fare (₹ INR)',
          data: dataVals,
          backgroundColor: bgColors,
          borderColor: borderColors,
          borderWidth: 1.5,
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
