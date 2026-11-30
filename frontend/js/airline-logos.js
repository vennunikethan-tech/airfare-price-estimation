/**
 * ============================================================================
 * AIRFAREQ — Authentic Airline Branding & Logo Mapping (airline-logos.js)
 * ============================================================================
 *
 * Hello student developer! This file manages airline identity across the app:
 *   1. It maps backend airline keys ("SpiceJet", "AirAsia", "Vistara", "GO_FIRST",
 *      "Indigo", "Air_India") to authentic vector SVG logos.
 *   2. It provides official IATA airline codes (e.g. 6E, AI, UK, SG, I5, G8).
 *   3. It provides authentic brand colors for card accents and chart highlights.
 *   4. It includes an automatic, graceful text fallback if an image ever fails to load!
 * ============================================================================
 */

const AirlineLogos = {
  // Registry of authentic Indian commercial airline branding
  registry: {
    'Indigo': {
      name: 'IndiGo',
      iata: '6E',
      logoUrl: '/static/assets/airlines/indigo.svg',
      color: '#002060',
      accentColor: '#0066FF',
      cardBg: 'rgba(0, 32, 96, 0.08)'
    },
    'Air_India': {
      name: 'Air India',
      iata: 'AI',
      logoUrl: '/static/assets/airlines/air_india.svg',
      color: '#ED1B24',
      accentColor: '#F7941D',
      cardBg: 'rgba(237, 27, 36, 0.08)'
    },
    'Vistara': {
      name: 'Vistara',
      iata: 'UK',
      logoUrl: '/static/assets/airlines/vistara.svg',
      color: '#582C4D',
      accentColor: '#C5A059',
      cardBg: 'rgba(88, 44, 77, 0.08)'
    },
    'SpiceJet': {
      name: 'SpiceJet',
      iata: 'SG',
      logoUrl: '/static/assets/airlines/spicejet.svg',
      color: '#ED1C24',
      accentColor: '#FDB813',
      cardBg: 'rgba(237, 28, 36, 0.08)'
    },
    'AirAsia': {
      name: 'AirAsia India',
      iata: 'I5',
      logoUrl: '/static/assets/airlines/airasia.svg',
      color: '#ED1B24',
      accentColor: '#FFFFFF',
      cardBg: 'rgba(237, 27, 36, 0.08)'
    },
    'GO_FIRST': {
      name: 'GO FIRST',
      iata: 'G8',
      logoUrl: '/static/assets/airlines/go_first.svg',
      color: '#004B93',
      accentColor: '#78BE20',
      cardBg: 'rgba(0, 75, 147, 0.08)'
    }
  },

  /**
   * Retrieves airline metadata for a given backend key.
   * @param {string} airlineKey - e.g. "Indigo", "Air_India"
   * @returns {Object}
   */
  get(airlineKey) {
    // Normalize key if necessary
    const key = airlineKey ? airlineKey.trim() : '';
    if (this.registry[key]) {
      return this.registry[key];
    }
    // Fallback for any unknown carrier
    const formatted = key.replace(/_/g, ' ');
    return {
      name: formatted || 'Commercial Airline',
      iata: (key.substring(0, 2)).toUpperCase() || 'FL',
      logoUrl: null,
      color: '#0066FF',
      accentColor: '#38BDF8',
      cardBg: 'rgba(0, 102, 255, 0.08)'
    };
  },

  /**
   * Renders an authentic airline logo <img> tag with an automatic text fallback.
   * If the SVG fails to load for any reason, the onerror handler displays the
   * airline's official IATA badge so the UI is never broken!
   *
   * @param {string} airlineKey - e.g. "Vistara"
   * @param {string} className - Optional CSS class
   * @returns {string} HTML string
   */
  renderLogoHtml(airlineKey, className = 'airline-brand-logo') {
    const info = this.get(airlineKey);
    const safeName = info.name;

    if (info.logoUrl) {
      return `
        <div class="airline-logo-box ${className}">
          <img src="${info.logoUrl}" 
               alt="${safeName} Logo" 
               class="airline-logo-img" 
               loading="lazy"
               onerror="this.style.display='none'; this.nextElementSibling.style.display='inline-flex';">
          <span class="airline-fallback-badge" style="display: none; background: ${info.color}; color: #fff;">
            <strong>${info.iata}</strong> ${safeName}
          </span>
        </div>
      `;
    }

    return `
      <div class="airline-logo-box ${className}">
        <span class="airline-fallback-badge" style="background: ${info.color}; color: #fff;">
          <strong>${info.iata}</strong> ${safeName}
        </span>
      </div>
    `;
  },

  /**
   * Renders a large, subtle authentic airline watermark for card backgrounds.
   * Places the authentic airline insignia in the background with graceful low opacity.
   *
   * @param {string} airlineKey - e.g. "Indigo", "Air_India"
   * @param {string} customClass - Optional custom class name
   * @returns {string} HTML markup
   */
  renderWatermarkHtml(airlineKey, customClass = '') {
    const info = this.get(airlineKey);
    if (info.logoUrl) {
      return `
        <div class="airline-flight-watermark ${customClass}" 
             style="background-image: url('${info.logoUrl}');" 
             title="${info.name} Authentic Watermark"
             aria-hidden="true">
        </div>
      `;
    }
    return `
      <div class="airline-flight-watermark text-watermark ${customClass}" aria-hidden="true">
        <span>${info.iata}</span>
      </div>
    `;
  },

  /**
   * Helper to return just the display name.
   */
  getDisplayName(airlineKey) {
    return this.get(airlineKey).name;
  },

  /**
   * Helper to return brand accent color.
   */
  getBrandColor(airlineKey) {
    return this.get(airlineKey).color;
  }
};

// Make available globally on the window object
window.AirlineLogos = AirlineLogos;
