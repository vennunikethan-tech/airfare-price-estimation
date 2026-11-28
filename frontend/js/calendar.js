/**
 * ============================================================================
 * AIRFAREQ — Dynamic Departure Date Calendar (calendar.js)
 * ============================================================================
 *
 * Hello student developer! This file implements a custom, accessible,
 * high-tech aviation date picker.
 *
 * Key Educational Concepts Implemented Here:
 *   1. Dynamic Browser Date: We always call `new Date()` to determine today's
 *      exact local date from the user's machine. We NEVER hardcode any year or date.
 *   2. Date Normalization: We zero-out hours/minutes (`setHours(0, 0, 0, 0)`)
 *      so that date comparisons only evaluate calendar days, avoiding timezone bugs.
 *   3. Calendar Grid Mathematics:
 *      - Days in a month: `new Date(year, month + 1, 0).getDate()` gives the
 *        last day of any month (e.g., 28, 29, 30, or 31).
 *      - First day of the week: `new Date(year, month, 1).getDay()` tells us if
 *        the 1st of the month falls on Sunday (0), Monday (1), etc.
 *   4. Past Date Disabling: Any calendar cell where `date < today` is marked
 *      with the CSS class `.disabled` and user clicks are ignored.
 *   5. Double Input Binding:
 *      - Display Input (e.g. "Sat, 05 Dec 2026"): Human-friendly for the user.
 *      - Hidden Input (e.g. "2026-12-05"): Standard ISO format for FastAPI and PostgreSQL.
 * ============================================================================
 */

class AirfareqCalendar {
  /**
   * Constructs a new dynamic calendar instance.
   * @param {Object} config - Configuration object with DOM element IDs
   */
  constructor(config) {
    this.displayInput = document.getElementById(config.inputDisplayId);
    this.hiddenInput = document.getElementById(config.inputHiddenId);
    this.toggleBtn = document.getElementById(config.toggleBtnId);
    this.dropdown = document.getElementById(config.dropdownId);
    this.defaultOffsetDays = config.defaultOffsetDays || 7;

    // Month names for dropdown and human-friendly display
    this.monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];

    // Day of week abbreviations
    this.dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    // 1. Calculate Today's Date dynamically from the user's device
    this.today = new Date();
    this.today.setHours(0, 0, 0, 0); // Strip time for accurate day-level comparison

    // 2. Set the initial selected date (+7 days advance by default for realistic flight planning)
    this.selectedDate = new Date(this.today);
    this.selectedDate.setDate(this.today.getDate() + this.defaultOffsetDays);

    // 3. Keep track of which month and year the user is currently looking at in the calendar
    this.viewYear = this.selectedDate.getFullYear();
    this.viewMonth = this.selectedDate.getMonth();

    // Initialize DOM elements and event handlers
    this.init();
  }

  /**
   * Initializes the calendar elements, selectors, and event listeners.
   */
  init() {
    if (!this.dropdown || !this.displayInput || !this.hiddenInput) {
      console.warn("Calendar: Required DOM elements not found for calendar instance.");
      return;
    }

    // Grab inner calendar controls
    this.monthSelect = this.dropdown.querySelector('.cal-month-select');
    this.yearSelect = this.dropdown.querySelector('.cal-year-select');
    this.prevBtn = this.dropdown.querySelector('.cal-prev-btn');
    this.nextBtn = this.dropdown.querySelector('.cal-next-btn');
    this.daysGrid = this.dropdown.querySelector('.cal-days-grid');
    this.presetButtons = this.dropdown.querySelectorAll('.cal-shortcut-btn');

    // Populate the Month and Year dropdowns
    this.populateSelectors();

    // Initial render of the days grid
    this.render();

    // Set initial date in the input fields
    this.applySelectedDate(this.selectedDate);

    // Bind event listeners for user interactions
    this.bindEvents();
  }

  /**
   * Populates the Month and Year dropdowns dynamically based on today's current year.
   */
  populateSelectors() {
    // Populate Months (0 to 11)
    if (this.monthSelect) {
      this.monthSelect.innerHTML = this.monthNames
        .map((name, idx) => `<option value="${idx}">${name}</option>`)
        .join('');
    }

    // Populate Years dynamically (Current Year up to +5 years in the future)
    if (this.yearSelect) {
      const currentYear = this.today.getFullYear();
      let yearOptions = '';
      for (let y = currentYear; y <= currentYear + 5; y++) {
        yearOptions += `<option value="${y}">${y}</option>`;
      }
      this.yearSelect.innerHTML = yearOptions;
    }
  }

  /**
   * Sets up all event listeners for clicks, navigation, and outside-clicks.
   */
  bindEvents() {
    // Toggle calendar visibility when clicking the display input or the calendar icon button
    const openHandler = (e) => {
      e.stopPropagation();
      this.toggle();
    };

    if (this.displayInput) this.displayInput.addEventListener('click', openHandler);
    if (this.toggleBtn) this.toggleBtn.addEventListener('click', openHandler);

    // Month dropdown changed
    if (this.monthSelect) {
      this.monthSelect.addEventListener('change', (e) => {
        this.viewMonth = parseInt(e.target.value, 10);
        this.render();
      });
    }

    // Year dropdown changed
    if (this.yearSelect) {
      this.yearSelect.addEventListener('change', (e) => {
        this.viewYear = parseInt(e.target.value, 10);
        this.render();
      });
    }

    // Previous Month navigation button clicked
    if (this.prevBtn) {
      this.prevBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.navigateMonth(-1);
      });
    }

    // Next Month navigation button clicked
    if (this.nextBtn) {
      this.nextBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.navigateMonth(1);
      });
    }

    // Quick Preset buttons (Today, Tomorrow, +7 Days)
    this.presetButtons.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const preset = btn.getAttribute('data-preset');
        const targetDate = new Date(this.today);

        if (preset === 'today') {
          // targetDate is already today
        } else if (preset === 'tomorrow') {
          targetDate.setDate(this.today.getDate() + 1);
        } else if (preset === '+7days') {
          targetDate.setDate(this.today.getDate() + 7);
        }

        this.selectDate(targetDate);
        this.close();
      });
    });

    // Close the calendar if user clicks anywhere outside of it
    document.addEventListener('click', (e) => {
      if (this.isOpen() && !this.dropdown.contains(e.target) && e.target !== this.displayInput && e.target !== this.toggleBtn) {
        this.close();
      }
    });

    // Prevent clicks inside the calendar from bubbling up to document
    this.dropdown.addEventListener('click', (e) => {
      e.stopPropagation();
    });
  }

  /**
   * Navigates forward or backward by the specified number of months.
   * @param {number} delta - (-1 for previous month, +1 for next month)
   */
  navigateMonth(delta) {
    let newMonth = this.viewMonth + delta;
    let newYear = this.viewYear;

    if (newMonth < 0) {
      newMonth = 11;
      newYear--;
    } else if (newMonth > 11) {
      newMonth = 0;
      newYear++;
    }

    // Don't allow navigating into months prior to today's month & year
    const isPastMonth = (newYear < this.today.getFullYear()) || 
      (newYear === this.today.getFullYear() && newMonth < this.today.getMonth());

    if (isPastMonth) {
      return; // Cannot navigate to past months
    }

    this.viewMonth = newMonth;
    this.viewYear = newYear;
    this.render();
  }

  /**
   * Renders the complete month calendar grid and updates controls.
   */
  render() {
    // 1. Sync dropdown selects with current view
    if (this.monthSelect) this.monthSelect.value = this.viewMonth;
    if (this.yearSelect) this.yearSelect.value = this.viewYear;

    // 2. Disable the "Previous Month" button if we are looking at the current month & year
    const isCurrentMonthAndYear = (this.viewYear === this.today.getFullYear() && this.viewMonth === this.today.getMonth());
    if (this.prevBtn) {
      this.prevBtn.disabled = isCurrentMonthAndYear;
      this.prevBtn.style.opacity = isCurrentMonthAndYear ? '0.3' : '1';
      this.prevBtn.style.cursor = isCurrentMonthAndYear ? 'not-allowed' : 'pointer';
    }

    if (!this.daysGrid) return;
    this.daysGrid.innerHTML = '';

    // 3. Calendar Math
    // Number of days in the current viewing month (e.g. 31 in January)
    const daysInMonth = new Date(this.viewYear, this.viewMonth + 1, 0).getDate();

    // Day of the week for the 1st day of the month (0 = Sunday, 1 = Monday, etc.)
    const firstDayIndex = new Date(this.viewYear, this.viewMonth, 1).getDay();

    // Number of days in the previous month (to render inactive trailing days)
    const prevMonthDays = new Date(this.viewYear, this.viewMonth, 0).getDate();

    // 4. Render trailing days from the previous month (greyed out and disabled)
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const dayNum = prevMonthDays - i;
      const cell = document.createElement('div');
      cell.className = 'cal-day other-month disabled';
      cell.textContent = dayNum;
      this.daysGrid.appendChild(cell);
    }

    // 5. Render days of the current month
    for (let day = 1; day <= daysInMonth; day++) {
      const cellDate = new Date(this.viewYear, this.viewMonth, day);
      cellDate.setHours(0, 0, 0, 0);

      const cell = document.createElement('div');
      cell.className = 'cal-day';
      cell.textContent = day;

      // Check A: Is this date in the past? (Before today)
      const isPast = cellDate < this.today;
      if (isPast) {
        cell.classList.add('disabled');
        cell.title = "Past dates cannot be selected for departure";
      } else {
        // If it's valid, allow the user to click it!
        cell.addEventListener('click', () => {
          this.selectDate(cellDate);
          this.close();
        });
      }

      // Check B: Is this date Today?
      if (cellDate.getTime() === this.today.getTime()) {
        cell.classList.add('today');
        cell.title = "Today";
      }

      // Check C: Is this date the currently selected departure date?
      if (cellDate.getTime() === this.selectedDate.getTime()) {
        cell.classList.add('selected');
      }

      this.daysGrid.appendChild(cell);
    }

    // 6. Fill remaining empty slots in the 7-column grid with leading days of next month
    const totalCells = firstDayIndex + daysInMonth;
    const remainingSlots = (7 - (totalCells % 7)) % 7;
    for (let nextDay = 1; nextDay <= remainingSlots; nextDay++) {
      const cell = document.createElement('div');
      cell.className = 'cal-day other-month disabled';
      cell.textContent = nextDay;
      this.daysGrid.appendChild(cell);
    }
  }

  /**
   * Selects a given date, updates inputs, and re-renders the grid highlight.
   * @param {Date} dateObj 
   */
  selectDate(dateObj) {
    this.selectedDate = new Date(dateObj);
    this.selectedDate.setHours(0, 0, 0, 0);

    // Keep view synced with selected date
    this.viewYear = this.selectedDate.getFullYear();
    this.viewMonth = this.selectedDate.getMonth();

    this.applySelectedDate(this.selectedDate);
    this.render();
  }

  /**
   * Applies the chosen date to both display and hidden inputs.
   * @param {Date} dateObj 
   */
  applySelectedDate(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    const isoString = `${y}-${m}-${d}`;

    // Calculate advance days from today
    const diffTime = dateObj.getTime() - this.today.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    const advanceLabel = diffDays === 0 ? "Today" : diffDays === 1 ? "+1 Day" : `+${diffDays} Days`;

    // Human-readable format: "Sat, 05 Dec 2026 (+7 Days)"
    const dayOfWeek = this.dayNames[dateObj.getDay()];
    const monthShort = this.monthNames[dateObj.getMonth()].substring(0, 3);
    const friendlyDisplay = `${dayOfWeek}, ${d} ${monthShort} ${y} (${advanceLabel})`;

    if (this.displayInput) {
      this.displayInput.value = friendlyDisplay;
    }

    if (this.hiddenInput) {
      this.hiddenInput.value = isoString;
      // Dispatch standard 'change' event in case any external listeners are waiting
      this.hiddenInput.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  /**
   * Public method: programmatically sets date from a string e.g. "2026-12-05".
   * Used when re-running a historical query from PostgreSQL history.
   * @param {string} isoDateStr - Format "YYYY-MM-DD"
   */
  setDate(isoDateStr) {
    if (!isoDateStr) return;
    const parts = isoDateStr.split('-');
    if (parts.length === 3) {
      const parsed = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      parsed.setHours(0, 0, 0, 0);

      // Guard: do not allow setting past dates
      if (parsed < this.today) {
        console.warn(`AirfareqCalendar: Cannot set date to past date (${isoDateStr}). Using today.`);
        this.selectDate(this.today);
      } else {
        this.selectDate(parsed);
      }
    }
  }

  /**
   * Returns the ISO "YYYY-MM-DD" date string for API submission.
   * @returns {string}
   */
  getValue() {
    return this.hiddenInput ? this.hiddenInput.value : '';
  }

  toggle() {
    if (this.isOpen()) {
      this.close();
    } else {
      this.open();
    }
  }

  open() {
    if (this.dropdown) {
      this.dropdown.classList.add('show');
      // Re-render to ensure current view state is fresh
      this.render();
    }
  }

  close() {
    if (this.dropdown) {
      this.dropdown.classList.remove('show');
    }
  }

  isOpen() {
    return this.dropdown && this.dropdown.classList.contains('show');
  }
}

// Make AirfareqCalendar available globally on the window object
window.AirfareqCalendar = AirfareqCalendar;
