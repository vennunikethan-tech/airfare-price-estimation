/**
 * ============================================================================
 * AIRFAREQ — Travel Agent Dashboard Controller (agent.js)
 * ============================================================================
 *
 * Hello student developer! This file powers the B2B Travel Agent Suite:
 *   1. Compares multiple airlines operating on a route simultaneously.
 *   2. Computes key commercial metrics:
 *      - Lowest Market Fare
 *      - Average Market Fare (Mean ticket price across all operating carriers)
 *      - Highest Market Fare
 *      - Client Savings Spread (Arbitrage variance)
 *      - Fastest Non-stop travel time
 *   3. Visualizes rate spreads using an interactive Chart.js bar chart.
 *   4. Generates a client-facing quotation PDF document using jsPDF + AutoTable.
 *   5. Retrieves and re-runs past search queries stored in PostgreSQL (airfareq_db).
 * ============================================================================
 */

const AgentDashboard = {
  chartInstance: null,
  currentSearchData: null,

  /**
   * Initializes event listeners when the page loads.
   */
  init() {
    const form = document.getElementById('agent-search-form');
    if (form) {
      form.addEventListener('submit', (e) => this.handleSearch(e));
    }

    const pdfBtn = document.getElementById('btn-download-pdf');
    if (pdfBtn) {
      pdfBtn.addEventListener('click', () => this.generatePDFReport());
    }

    this.loadHistory();
  },

  /**
   * Loads recent prediction searches from PostgreSQL via FastAPI `/api/agent/history`.
   */
  async loadHistory() {
    try {
      const resp = await fetch('/api/agent/history');
      if (!resp.ok) return;
      const data = await resp.json();
      this.renderHistory(data.history || []);
    } catch (err) {
      console.warn("Could not load agent history:", err);
    }
  },

  /**
   * Renders the PostgreSQL search history list.
   */
  renderHistory(history) {
    const container = document.getElementById('agent-history-list');
    if (!container) return;

    if (!history.length) {
      container.innerHTML = `<div style="color: var(--text-muted); font-size: 0.85rem; padding: 0.5rem 0;">No recent prediction searches stored in PostgreSQL database.</div>`;
      return;
    }

    container.innerHTML = history.slice(0, 8).map(item => {
      const searchId = item.search_id || item.id;
      return `
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.75rem 0; border-bottom: 1px solid rgba(255,255,255,0.06); font-size: 0.85rem;">
          <div>
            <div style="display: flex; align-items: center; gap: 0.5rem;">
              <span class="badge" style="background: rgba(0, 102, 255, 0.15); color: var(--brand-sky);">#${searchId}</span>
              <strong style="color: #ffffff;">${item.source_city} → ${item.destination_city}</strong>
              <span style="color: var(--text-muted);">(${item.class_type || item.travel_class}, ${item.departure_date || 'N/A'})</span>
            </div>
            <div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 0.2rem;">
              Stored in PostgreSQL • ${item.results_count || 'Multi'} flight predictions generated
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <span style="color: #34d399; font-weight: 700; font-variant-numeric: tabular-nums;">${App.formatINR(item.predicted_fare || item.cheapest_fare)}</span>
            <button class="btn-secondary" style="padding: 0.25rem 0.65rem; font-size: 0.75rem; height: auto;" 
                    onclick="AgentDashboard.viewHistoryDetail(${searchId})">
              View Results
            </button>
            <button class="btn-secondary" style="padding: 0.25rem 0.65rem; font-size: 0.75rem; height: auto;" 
                    onclick="AgentDashboard.populateAndSearch('${item.source_city}', '${item.destination_city}', '${item.class_type || item.travel_class}', '${item.departure_date}')">
              Re-run
            </button>
          </div>
        </div>
      `;
    }).join('');
  },

  /**
   * Retrieves full details for a past search from PostgreSQL: `GET /history/{search_id}`.
   */
  async viewHistoryDetail(searchId) {
    try {
      const resp = await fetch(`/history/${searchId}`);
      if (!resp.ok) {
        throw new Error("Could not retrieve search details from PostgreSQL.");
      }
      const data = await resp.json();
      const search = data.search;
      const html = `
        <div style="margin-bottom: 1rem; color: var(--text-body); font-size: 0.9rem;">
          <p><strong>Route:</strong> ${search.source_city} → ${search.destination_city} (${search.travel_class} Class)</p>
          <p><strong>Departure Date:</strong> ${search.departure_date} • <strong>Query Timestamp:</strong> ${search.created_at}</p>
          <p style="color: var(--brand-sky); margin-top: 0.35rem;"><strong>PostgreSQL Record ID:</strong> #${search.id} (Saved with ${search.results.length} airline predictions)</p>
        </div>
        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th>Airline</th>
                <th>Departure</th>
                <th>Arrival</th>
                <th>Stops</th>
                <th>Duration</th>
                <th>Predicted Fare</th>
              </tr>
            </thead>
            <tbody>
              ${search.results.map(r => `
                <tr>
                  <td><strong>${r.airline.replace('_', ' ')}</strong></td>
                  <td>${r.departure_time ? r.departure_time.replace('_', ' ') : 'N/A'}</td>
                  <td>${r.arrival_time ? r.arrival_time.replace('_', ' ') : 'N/A'}</td>
                  <td><span class="badge ${r.stops === 'zero' ? 'badge-zero-stop' : 'badge-stop'}">${r.stops}</span></td>
                  <td>${r.duration_formatted}</td>
                  <td><strong style="color: var(--brand-sky); font-variant-numeric: tabular-nums;">${App.formatINR(r.predicted_fare)}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
      App.openModal(`Search #${search.id} — Stored Prediction Results`, html);
    } catch (err) {
      App.showToast(err.message, "error");
    }
  },

  /**
   * Helper to re-populate form and trigger search for a historical query.
   */
  populateAndSearch(src, dest, cls, depDate) {
    document.getElementById('agent-source').value = src;
    document.getElementById('agent-destination').value = dest;
    document.getElementById('agent-class').value = cls;
    if (depDate) {
      if (window.agentCalendar) {
        window.agentCalendar.setDate(depDate);
      } else {
        document.getElementById('agent-date').value = depDate;
      }
    }
    document.getElementById('agent-search-form').dispatchEvent(new Event('submit'));
  },

  /**
   * Handles Agent search form submission and calls the prediction endpoint.
   */
  async handleSearch(e) {
    e.preventDefault();
    const source = document.getElementById('agent-source').value;
    const dest = document.getElementById('agent-destination').value;
    const depDate = document.getElementById('agent-date').value;
    const cls = document.getElementById('agent-class').value;

    if (source === dest) {
      App.showToast("Origin and destination cities cannot be identical.", "error");
      return;
    }

    if (!depDate) {
      App.showToast("Please select a departure date.", "error");
      return;
    }

    const todayStr = new Date().toISOString().split('T')[0];
    if (depDate < todayStr) {
      App.showToast("Departure date cannot be in the past.", "error");
      return;
    }

    const btn = document.getElementById('agent-search-btn');
    const oldText = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<div class="spinner"></div> Generating Quote...`;

    try {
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
        throw new Error(err.detail || "Failed to generate comparison.");
      }

      const data = await resp.json();
      this.currentSearchData = data;
      this.renderAgentResults(data);
      this.loadHistory(); // Refresh history list after saving new transaction to PostgreSQL
      App.showToast("Client comparison report prepared successfully!", "success");

    } catch (err) {
      console.error("Agent search error:", err);
      App.showToast(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.innerHTML = oldText;
    }
  },

  /**
   * Renders KPIs, comparison table, and interactive Chart.js chart.
   */
  renderAgentResults(data) {
    const section = document.getElementById('agent-results-section');
    if (!section) return;
    section.style.display = 'block';

    const fares = data.airlines.map(a => a.min_fare);
    const minFare = Math.min(...fares);
    const maxFare = Math.max(...fares);
    const spread = maxFare - minFare;

    // Calculate Average Market Fare across all operating carriers
    const avgFare = Math.round(fares.reduce((acc, curr) => acc + curr, 0) / fares.length);

    const cheapestAirline = data.airlines.find(a => a.min_fare === minFare);
    const expensiveAirline = data.airlines.find(a => a.min_fare === maxFare);

    let fastestDuration = 999;
    let fastestAirline = null;
    data.airlines.forEach(a => {
      if (a.fastest_duration < fastestDuration) {
        fastestDuration = a.fastest_duration;
        fastestAirline = a;
      }
    });

    // 1. Update 5 Comparative KPIs
    document.getElementById('agent-kpi-lowest').textContent = App.formatINR(minFare);
    document.getElementById('agent-kpi-lowest-sub').textContent = cheapestAirline ? cheapestAirline.display_name : '';

    const avgEl = document.getElementById('agent-kpi-average');
    if (avgEl) {
      avgEl.textContent = App.formatINR(avgFare);
      document.getElementById('agent-kpi-average-sub').textContent = `Across ${fares.length} Carriers`;
    }

    document.getElementById('agent-kpi-highest').textContent = App.formatINR(maxFare);
    document.getElementById('agent-kpi-highest-sub').textContent = expensiveAirline ? expensiveAirline.display_name : '';

    document.getElementById('agent-kpi-savings').textContent = App.formatINR(spread);
    document.getElementById('agent-kpi-savings-sub').textContent = `Client Arbitrage: ${Math.round((spread / maxFare) * 100)}% Max Variance`;

    document.getElementById('agent-kpi-fastest').textContent = App.formatDuration(fastestDuration);
    document.getElementById('agent-kpi-fastest-sub').textContent = fastestAirline ? fastestAirline.display_name : '';

    // 2. Render Flight Parity Table
    const tbody = document.getElementById('agent-comparison-table-body');
    if (tbody) {
      tbody.innerHTML = data.all_flights.map(f => {
        const isMin = (f.predicted_fare === minFare);
        const logoHtml = window.AirlineLogos ? window.AirlineLogos.renderLogoHtml(f.airline, 'compact') : '';
        return `
          <tr style="${isMin ? 'background: var(--gold-bg-subtle); border-left: 3px solid var(--gold-primary);' : ''}">
            <td>
              <div style="display: flex; align-items: center; gap: 0.65rem;">
                ${logoHtml}
                <strong>${f.airline.replace('_', ' ')}</strong>
              </div>
            </td>
            <td><code>${f.flight}</code></td>
            <td><span class="badge ${f.stops === 'zero' ? 'badge-zero-stop' : 'badge-stop'}">${f.stops}</span></td>
            <td>${f.duration_formatted}</td>
            <td>${f.departure_time.replace('_', ' ')} → ${f.arrival_time.replace('_', ' ')}</td>
            <td><strong style="color: ${isMin ? 'var(--gold-light)' : 'var(--brand-sky)'}; font-variant-numeric: tabular-nums;">${App.formatINR(f.predicted_fare)}</strong></td>
            <td>${isMin ? '<span class="gold-best-badge" style="font-size: 0.68rem; padding: 2px 7px;">★ Lowest Fare</span>' : `+ ${App.formatINR(f.predicted_fare - minFare)}`}</td>
          </tr>
        `;
      }).join('');
    }

    // 3. Render Chart.js comparison chart
    this.renderComparisonChart(data.airlines, minFare);

    section.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  },

  /**
   * Renders the Chart.js carrier comparison chart.
   */
  renderComparisonChart(airlines, minFare) {
    const canvas = document.getElementById('agent-fare-chart');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (this.chartInstance) {
      this.chartInstance.destroy();
    }

    const labels = airlines.map(a => a.display_name);
    const dataVals = airlines.map(a => a.min_fare);
    // Highlight lowest in radiant gold, others in aviation sky blue
    const bgColors = airlines.map(a => a.min_fare === minFare ? '#fbbf24' : '#0284c7');
    const borderColors = airlines.map(a => a.min_fare === minFare ? '#d4af37' : '#0369a1');

    this.chartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [{
          label: 'Estimated Base Fare (INR ₹)',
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
              label: (ctx) => ` Base Fare: ₹${Number(ctx.parsed.y).toLocaleString('en-IN')}`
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
   * Generates a clean client-facing PDF quote using jsPDF + AutoTable.
   */
  generatePDFReport() {
    if (!this.currentSearchData) {
      App.showToast("Please execute a fare search first.", "warning");
      return;
    }

    const { jsPDF } = window.jspdf;
    if (!jsPDF) {
      App.showToast("jsPDF library not loaded.", "error");
      return;
    }

    const doc = new jsPDF();
    const data = this.currentSearchData;
    const params = data.search_parameters;

    // Header Background
    doc.setFillColor(15, 23, 42); // Navy
    doc.rect(0, 0, 210, 38, 'F');

    // Title & Logo
    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.setTextColor(56, 189, 248); // Sky blue
    doc.text("AIRFAREQ", 14, 20);

    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(203, 213, 225);
    doc.text("Commercial Airfare Intelligence & Client Quotation Report", 14, 28);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 140, 28);

    // Itinerary Box
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(14, 46, 182, 30, 3, 3, 'FD');

    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text("TRAVEL SPECIFICATION & SEARCH CRITERIA", 20, 54);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(`Route: ${params.source_city} to ${params.destination_city} (${params.route_distance_km} km)`, 20, 62);
    doc.text(`Departure Date: ${params.departure_date} (${params.days_left} Days Advance Purchase)`, 20, 70);
    doc.text(`Cabin Class: ${params.class_type}`, 120, 62);
    doc.text(`Recommended Carrier: ${data.cheapest_airline ? data.cheapest_airline.replace('_', ' ') : 'N/A'} (₹${Number(data.cheapest_fare).toLocaleString('en-IN')})`, 120, 70);

    // Itineraries Table
    const tableRows = data.all_flights.map(f => [
      f.airline.replace('_', ' '),
      f.flight,
      f.stops,
      f.duration_formatted,
      `${f.departure_time} - ${f.arrival_time}`,
      `INR ${Number(f.predicted_fare).toLocaleString('en-IN')}`
    ]);

    if (doc.autoTable) {
      doc.autoTable({
        startY: 84,
        head: [['Carrier', 'Flight', 'Stops', 'Duration', 'Schedule Window', 'Estimated Fare']],
        body: tableRows,
        theme: 'striped',
        headStyles: { fillColor: [0, 102, 255], textColor: [255, 255, 255], fontStyle: 'bold' },
        styles: { fontSize: 8.5, cellPadding: 3.5 },
        columnStyles: {
          5: { fontStyle: 'bold', halign: 'right' }
        }
      });
    }

    const finalY = doc.lastAutoTable ? doc.lastAutoTable.finalY + 12 : 180;

    // Disclaimer
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text("AIRFAREQ DISCLAIMER:", 14, finalY);
    const disclaimerLines = doc.splitTextToSize(
      "Airfare estimations shown are computed via machine learning regression models (Scikit-Learn Random Forest Pipeline, R²=98.56%) trained on empirical historical patterns and advance booking windows. Quotations are intended strictly for budgeting and negotiation intelligence. Live ticketing is subject to real-time airline seat availability.",
      182
    );
    doc.text(disclaimerLines, 14, finalY + 5);

    // Save PDF
    const filename = `AIRFAREQ_Quote_${params.source_city}_to_${params.destination_city}_${params.departure_date}.pdf`;
    doc.save(filename);
    App.showToast(`Quotation PDF generated: ${filename}`, "success");
  }
};

// Initialize Agent Dashboard when DOM is ready
document.addEventListener('DOMContentLoaded', () => AgentDashboard.init());
