/**
 * ============================================================================
 * AIRFAREQ — Core Application Engine & Global Controller (app.js)
 * ============================================================================
 *
 * Hello student developer! This file is the central nervous system of the
 * AIRFAREQ frontend. It handles:
 *   1. Dashboard tab switching (Citizen, Travel Agent, Analyst, Administrator).
 *   2. Setting default dates on datepickers (+7 days from today).
 *   3. Swapping origin and destination airports with a single click.
 *   4. Currency formatting for Indian Rupees (INR ₹) and flight durations.
 *   5. Global feedback mechanisms: Toast notifications and Modal dialogs.
 *
 * It is structured as a single clean JavaScript object called `App`.
 * ============================================================================
 */

const App = {
  // Keeps track of the currently visible dashboard view
  currentDashboard: 'citizen',

  // Supported airport cities and airline names in our ML training dataset
  supportedCities: ['Delhi', 'Mumbai', 'Bangalore', 'Kolkata', 'Hyderabad', 'Chennai'],
  supportedAirlines: ['SpiceJet', 'AirAsia', 'Vistara', 'GO_FIRST', 'Indigo', 'Air_India'],

  /**
   * Called once when the web page finishes loading in the browser.
   */
  init() {
    this.setupTheme();
    this.setupNavigation();
    this.setupDatePickers();
    this.setupCitySwapButtons();
    
    // Initialize the interactive India Route Map on Citizen Dashboard
    if (window.FlightRouteMap) {
      const initialTheme = this.getCurrentTheme();
      window.FlightRouteMap.init('india-route-map', initialTheme);
      const src = document.getElementById('citizen-source')?.value || 'Delhi';
      const dst = document.getElementById('citizen-destination')?.value || 'Mumbai';
      window.FlightRouteMap.updateRoute(src, dst);
    }

    // Set default dashboard to Citizen on initial visit
    this.switchDashboard('citizen');

    // Close the mobile dropdown menu if user clicks outside of it
    document.addEventListener('click', (e) => {
      const dropdown = document.querySelector('.dashboard-dropdown');
      if (dropdown && !dropdown.contains(e.target)) {
        document.getElementById('dashboard-menu')?.classList.remove('show');
      }
    });

    console.log("✈ AIRFAREQ Core Application Engine successfully initialized.");
  },

  /**
   * Determines active theme from localStorage or system preference and sets up toggle button.
   */
  setupTheme() {
    let savedTheme = localStorage.getItem('airfareq_theme');
    if (!savedTheme) {
      // Respect user's OS preference if no manual theme has been saved yet
      const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
      savedTheme = prefersLight ? 'light' : 'dark';
    }

    this.applyTheme(savedTheme);

    const toggleBtn = document.getElementById('btn-theme-toggle');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        const current = this.getCurrentTheme();
        const nextTheme = current === 'dark' ? 'light' : 'dark';
        this.applyTheme(nextTheme);

        // Subtle Anime.js pulse on theme switch
        if (window.anime) {
          window.anime({
            targets: toggleBtn,
            rotate: '+=180',
            duration: 350,
            easing: 'easeOutQuad'
          });
        }
      });
    }
  },

  /**
   * Applies the selected theme ('light' or 'dark') across HTML, Map, and Charts.
   * @param {string} theme - 'light' or 'dark'
   */
  applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('airfareq_theme', theme);

    // Update Sun / Moon icons
    const sunIcon = document.getElementById('theme-icon-sun');
    const moonIcon = document.getElementById('theme-icon-moon');
    if (sunIcon && moonIcon) {
      if (theme === 'dark') {
        sunIcon.style.display = 'block'; // Show sun to switch to light
        moonIcon.style.display = 'none';
      } else {
        sunIcon.style.display = 'none';
        moonIcon.style.display = 'block'; // Show moon to switch to dark
      }
    }

    // Update SVG India Route Map theme smoothly
    if (window.FlightRouteMap) {
      window.FlightRouteMap.setTheme(theme);
    }

    // Update Chart.js global defaults for crisp text contrast in both themes
    if (window.Chart) {
      window.Chart.defaults.color = theme === 'light' ? '#334155' : '#94a3b8';
      window.Chart.defaults.borderColor = theme === 'light' ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.06)';
    }
  },

  /**
   * Returns current active theme ('dark' or 'light').
   */
  getCurrentTheme() {
    return document.documentElement.getAttribute('data-theme') || 'dark';
  },

  /**
   * Sets up event listeners for both desktop 1-click buttons and mobile dropdown.
   */
  setupNavigation() {
    // 1. Desktop 1-Click Navigation Tabs
    document.querySelectorAll('.nav-tab-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const target = btn.getAttribute('data-dashboard');
        if (target) {
          this.switchDashboard(target);
        }
      });
    });

    // 2. Mobile Dropdown Toggle Button
    const switchBtn = document.getElementById('btn-switch-dashboard');
    const menu = document.getElementById('dashboard-menu');
    if (switchBtn && menu) {
      switchBtn.addEventListener('click', (e) => {
        e.stopPropagation(); // Prevents outside click from immediately closing it
        menu.classList.toggle('show');
      });
    }

    // 3. Mobile Dropdown Links
    document.querySelectorAll('.dropdown-item').forEach(item => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        const target = item.getAttribute('data-dashboard');
        if (target) {
          this.switchDashboard(target);
          menu?.classList.remove('show');
        }
      });
    });
  },

  /**
   * Switches the active view between the four dashboards without reloading the page!
   * @param {string} name - 'citizen', 'agent', 'analyst', or 'admin'
   */
  switchDashboard(name) {
    this.currentDashboard = name;

    // Step A: Hide all views, then show the target view
    document.querySelectorAll('.dashboard-view').forEach(view => {
      view.classList.remove('active');
    });
    const targetView = document.getElementById(`view-${name}`);
    if (targetView) {
      targetView.classList.add('active');
    }

    // Step B: Update active state on Desktop Navigation Tabs
    document.querySelectorAll('.nav-tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-dashboard') === name);
    });

    // Step C: Update active state on Mobile Dropdown Items
    document.querySelectorAll('.dropdown-item').forEach(item => {
      item.classList.toggle('active', item.getAttribute('data-dashboard') === name);
    });

    // Step D: Update the status pill in the top header
    const badgeMap = {
      citizen: 'Citizen Portal',
      agent: 'Travel Agent Suite',
      analyst: 'Airline Analyst Intelligence',
      admin: 'Administrator Console'
    };
    const pill = document.getElementById('active-dashboard-name');
    if (pill) {
      pill.textContent = badgeMap[name] || name;
    }

    // Step E: Automatically refresh data when entering a dashboard
    if (name === 'analyst' && window.AnalystDashboard) {
      window.AnalystDashboard.loadData();
    } else if (name === 'admin' && window.AdminDashboard) {
      window.AdminDashboard.loadAll();
    } else if (name === 'agent' && window.AgentDashboard) {
      window.AgentDashboard.loadHistory();
    }

    // Smoothly scroll back to the top of the newly selected dashboard
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  /**
   * Initializes the dynamic interactive departure date calendars for both Citizen and Agent dashboards.
   * Uses the client browser's live current date (never hardcoded) and disables past dates.
   */
  setupDatePickers() {
    if (window.AirfareqCalendar) {
      // 1. Citizen Dashboard Dynamic Calendar (+7 days advance by default)
      window.citizenCalendar = new window.AirfareqCalendar({
        inputDisplayId: 'citizen-date-display',
        inputHiddenId: 'citizen-date',
        toggleBtnId: 'btn-citizen-calendar-toggle',
        dropdownId: 'citizen-calendar-dropdown',
        defaultOffsetDays: 7
      });

      // 2. Travel Agent Suite Dynamic Calendar (+7 days advance by default)
      window.agentCalendar = new window.AirfareqCalendar({
        inputDisplayId: 'agent-date-display',
        inputHiddenId: 'agent-date',
        toggleBtnId: 'btn-agent-calendar-toggle',
        dropdownId: 'agent-calendar-dropdown',
        defaultOffsetDays: 7
      });
    }
  },

  /**
   * Makes the ⇄ swap button work for quickly reversing Origin & Destination.
   */
  setupCitySwapButtons() {
    const setupSwap = (swapBtnId, srcId, destId, isCitizen = false) => {
      const btn = document.getElementById(swapBtnId);
      const src = document.getElementById(srcId);
      const dest = document.getElementById(destId);
      if (btn && src && dest) {
        btn.addEventListener('click', () => {
          const temp = src.value;
          src.value = dest.value;
          dest.value = temp;
          // If citizen swap, update the interactive India flight route map immediately!
          if (isCitizen && window.FlightRouteMap) {
            window.FlightRouteMap.updateRoute(src.value, dest.value);
          }
        });
      }
    };

    setupSwap('btn-citizen-swap', 'citizen-source', 'citizen-destination', true);
    setupSwap('btn-agent-swap', 'agent-source', 'agent-destination', false);
  },

  /**
   * Formats numbers into standard Indian Rupee notation (e.g. ₹5,955).
   * @param {number} val 
   * @returns {string}
   */
  formatINR(val) {
    if (val === null || val === undefined || isNaN(val)) return '₹0';
    return '₹' + Number(val).toLocaleString('en-IN', { maximumFractionDigits: 0 });
  },

  /**
   * Converts decimal hours (e.g. 2.25) into human-readable format (2h 15m).
   * @param {number} hours 
   * @returns {string}
   */
  formatDuration(hours) {
    if (!hours || isNaN(hours)) return '0h 0m';
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return `${h}h ${m}m`;
  },

  /**
   * Displays non-intrusive floating feedback messages in the bottom-right corner.
   * @param {string} message - Message text to display
   * @param {string} type - 'success', 'error', 'warning', or 'info'
   */
  showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<span>${message}</span>`;
    container.appendChild(toast);

    // Fade out and remove after 4 seconds
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(20px)';
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  },

  /**
   * Opens a modal popup window with customized title and HTML content.
   */
  openModal(title, contentHtml) {
    const backdrop = document.getElementById('modal-backdrop');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (backdrop && titleEl && bodyEl) {
      titleEl.textContent = title;
      bodyEl.innerHTML = contentHtml;
      backdrop.classList.add('show');
    }
  },

  /**
   * Closes the active modal popup.
   */
  closeModal() {
    const backdrop = document.getElementById('modal-backdrop');
    if (backdrop) {
      backdrop.classList.remove('show');
    }
  }
};

// Start the engine as soon as the HTML DOM is ready!
document.addEventListener('DOMContentLoaded', () => App.init());
