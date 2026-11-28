/**
 * AIRFAREQ — Core Application Engine & Navigation
 */

const App = {
  currentDashboard: 'citizen',
  supportedCities: ['Delhi', 'Mumbai', 'Bangalore', 'Kolkata', 'Hyderabad', 'Chennai'],
  supportedAirlines: ['SpiceJet', 'AirAsia', 'Vistara', 'GO_FIRST', 'Indigo', 'Air_India'],

  init() {
    this.setupNavigation();
    this.setupDatePickers();
    this.setupCitySwapButtons();
    
    // Initialize default dashboard
    this.switchDashboard('citizen');

    // Close dropdowns on outside click
    document.addEventListener('click', (e) => {
      const dropdown = document.querySelector('.dashboard-dropdown');
      if (dropdown && !dropdown.contains(e.target)) {
        document.getElementById('dashboard-menu')?.classList.remove('show');
      }
    });

    console.log("AIRFAREQ Core Engine Initialized.");
  },

  setupNavigation() {
    const switchBtn = document.getElementById('btn-switch-dashboard');
    const menu = document.getElementById('dashboard-menu');

    if (switchBtn && menu) {
      switchBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        menu.classList.toggle('show');
      });
    }

    // Dashboard navigation links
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

  switchDashboard(name) {
    this.currentDashboard = name;

    // Update active view
    document.querySelectorAll('.dashboard-view').forEach(view => {
      view.classList.remove('active');
    });
    const targetView = document.getElementById(`view-${name}`);
    if (targetView) {
      targetView.classList.add('active');
    }

    // Update dropdown items
    document.querySelectorAll('.dropdown-item').forEach(item => {
      item.classList.toggle('active', item.getAttribute('data-dashboard') === name);
    });

    // Update header badge
    const badgeMap = {
      citizen: 'Citizen Portal',
      agent: 'Travel Agent Suite',
      admin: 'Administrator Console',
      analyst: 'Airline Analyst Intelligence'
    };
    const pill = document.getElementById('active-dashboard-name');
    if (pill) {
      pill.textContent = badgeMap[name] || name;
    }

    // Trigger on-switch handlers
    if (name === 'analyst' && window.AnalystDashboard) {
      window.AnalystDashboard.loadData();
    } else if (name === 'admin' && window.AdminDashboard) {
      window.AdminDashboard.loadAll();
    } else if (name === 'agent' && window.AgentDashboard) {
      window.AgentDashboard.loadHistory();
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  setupDatePickers() {
    // Default departure date to +7 days
    const today = new Date();
    const defaultDate = new Date();
    defaultDate.setDate(today.getDate() + 7);

    const dateStr = defaultDate.toISOString().split('T')[0];
    const minDateStr = today.toISOString().split('T')[0];

    const citizenDate = document.getElementById('citizen-date');
    if (citizenDate) {
      citizenDate.value = dateStr;
      citizenDate.min = minDateStr;
    }

    const agentDate = document.getElementById('agent-date');
    if (agentDate) {
      agentDate.value = dateStr;
      agentDate.min = minDateStr;
    }
  },

  setupCitySwapButtons() {
    const setupSwap = (swapBtnId, srcId, destId) => {
      const btn = document.getElementById(swapBtnId);
      const src = document.getElementById(srcId);
      const dest = document.getElementById(destId);
      if (btn && src && dest) {
        btn.addEventListener('click', () => {
          const temp = src.value;
          src.value = dest.value;
          dest.value = temp;
        });
      }
    };

    setupSwap('btn-citizen-swap', 'citizen-source', 'citizen-destination');
    setupSwap('btn-agent-swap', 'agent-source', 'agent-destination');
  },

  formatINR(val) {
    if (val === null || val === undefined || isNaN(val)) return '₹0';
    return '₹' + Number(val).toLocaleString('en-IN', { maximumFractionDigits: 0 });
  },

  formatDuration(hours) {
    if (!hours || isNaN(hours)) return '0h 0m';
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return `${h}h ${m}m`;
  },

  showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <span>${message}</span>
    `;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(20px)';
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  },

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

  closeModal() {
    const backdrop = document.getElementById('modal-backdrop');
    if (backdrop) {
      backdrop.classList.remove('show');
    }
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());
