/**
 * AIRFAREQ — Citizen Dashboard Controller
 */

const CitizenDashboard = {
  lastSearchResults: null,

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

  async handleSearch(e) {
    e.preventDefault();
    const source = document.getElementById('citizen-source').value;
    const dest = document.getElementById('citizen-destination').value;
    const depDate = document.getElementById('citizen-date').value;
    const cls = document.getElementById('citizen-class').value;

    if (source === dest) {
      App.showToast("Origin and destination airports must be different.", "error");
      return;
    }

    const searchBtn = document.getElementById('citizen-search-btn');
    const originalText = searchBtn.innerHTML;
    searchBtn.disabled = true;
    searchBtn.innerHTML = `<div class="spinner"></div> Computing Fares...`;

    try {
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

      const data = await resp.json();
      this.lastSearchResults = data;
      this.renderResults(data);
      App.showToast("Airfare estimates generated successfully!", "success");

    } catch (err) {
      console.error("Citizen search error:", err);
      App.showToast(err.message, "error");
    } finally {
      searchBtn.disabled = false;
      searchBtn.innerHTML = originalText;
    }
  },

  renderResults(data) {
    const resultsContainer = document.getElementById('citizen-results');
    if (!resultsContainer) return;

    resultsContainer.style.display = 'block';

    // Meta Badge
    const metaContainer = document.getElementById('citizen-search-meta');
    if (metaContainer) {
      const searchIdHtml = data.search_id ? `<span>•</span><span>💾 Stored in PostgreSQL: <strong>Search #${data.search_id}</strong></span>` : '';
      metaContainer.innerHTML = `
        <div class="search-meta-badge">
          <span>✈ Route: <strong>${data.search_parameters.source_city} → ${data.search_parameters.destination_city}</strong> (${data.search_parameters.route_distance_km} km)</span>
          <span>•</span>
          <span>📅 Advance Window: <strong>${data.search_parameters.days_left} days</strong></span>
          <span>•</span>
          <span>Cabin: <strong>${data.search_parameters.class_type}</strong></span>
          ${searchIdHtml}
          <span>•</span>
          <span>Latency: <strong>${data.execution_latency_ms} ms</strong></span>
        </div>
      `;
    }

    // Cheapest Banner
    const bannerContainer = document.getElementById('citizen-cheapest-banner');
    if (bannerContainer && data.cheapest_flight) {
      const cheap = data.cheapest_flight;
      bannerContainer.innerHTML = `
        <div class="cheapest-banner">
          <div class="cheapest-info">
            <h4>🌟 Recommended Lowest Airfare</h4>
            <div class="cheapest-airline-title">${cheap.airline.replace('_', ' ')} — Flight ${cheap.flight}</div>
            <p style="color: #cbd5e1; font-size: 0.9rem;">
              Non-stop / Direct flight (${cheap.duration_formatted}) • Departs ${cheap.departure_time.replace('_', ' ')} • Arrives ${cheap.arrival_time.replace('_', ' ')}
            </p>
          </div>
          <div style="text-align: right;">
            <div style="font-size: 0.8rem; text-transform: uppercase; color: #a7f3d0; font-weight: 700;">Estimated Fare</div>
            <div class="cheapest-price">${App.formatINR(data.cheapest_fare)}</div>
          </div>
        </div>
      `;
    }

    // Airline Cards Grid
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
                <span>Fastest Travel Time</span>
                <strong style="color: #fff;">${App.formatDuration(airline.fastest_duration)}</strong>
              </div>

              <div class="flight-meta-row">
                <span>Scheduled Options</span>
                <span class="badge ${airline.flights.some(f => f.stops === 'zero') ? 'badge-zero-stop' : 'badge-stop'}">
                  ${airline.flights.length} Flight${airline.flights.length > 1 ? 's' : ''}
                </span>
              </div>

              <div class="flight-meta-row">
                <span>Price Range</span>
                <span style="color: var(--text-secondary);">${App.formatINR(airline.min_fare)} — ${App.formatINR(airline.max_fare)}</span>
              </div>
            </div>

            <button class="btn-expand-flights" onclick="CitizenDashboard.showFlightDetails('${airline.airline}')">
              View Detailed Itineraries (${airline.flights.length}) →
            </button>
          </div>
        `;
      }).join('');
    }

    // Scroll smoothly to results
    resultsContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  },

  showFlightDetails(airlineName) {
    if (!this.lastSearchResults) return;
    const group = this.lastSearchResults.airlines.find(a => a.airline === airlineName);
    if (!group) return;

    const html = `
      <div style="margin-bottom: 1rem; color: var(--text-secondary); font-size: 0.9rem;">
        Representative flight schedules operating on this route based on empirical airline scheduling:
      </div>
      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr>
              <th>Flight</th>
              <th>Stops</th>
              <th>Departure</th>
              <th>Arrival</th>
              <th>Duration</th>
              <th>Est. Fare</th>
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
                <td><strong style="color: var(--brand-sky);">${App.formatINR(f.predicted_fare)}</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    App.openModal(`${group.display_name} — Flight Itineraries`, html);
  }
};

document.addEventListener('DOMContentLoaded', () => CitizenDashboard.init());
