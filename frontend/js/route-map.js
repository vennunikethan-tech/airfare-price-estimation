/**
 * ============================================================================
 * AIRFAREQ — Pure SVG Domestic Flight Route Visualizer (route-map.js)
 * ============================================================================
 *
 * Hello student developer! This module powers the domestic route visualization
 * using pure SVG, HTML, CSS, and Vanilla JavaScript.
 *
 * Why Pure SVG instead of external mapping APIs?
 *   1. 100% Offline: Zero external CDN tile requests, zero API keys, no Google
 *      Maps / Leaflet / Mapbox or billing required.
 *   2. Infinite Resolution: Vector graphics remain tack-sharp at any zoom or
 *      screen DPI (mobile phones to 4K desktop screens).
 *   3. Instant Rendering: Renders synchronously with 0ms network latency.
 *   4. Direct CSS Theming: Colors, borders, glows, and animations respond
 *      instantly to our Light / Dark theme toggle.
 *   5. Beginner-Friendly Math: Uses simple quadratic Bézier curves to render
 *      graceful great-circle flight arcs between Indian airports.
 *
 * Supported Metro Airports in the ML Training Dataset:
 *   - Delhi (DEL)     -> Indira Gandhi International Airport
 *   - Mumbai (BOM)    -> Chhatrapati Shivaji Maharaj International Airport
 *   - Bangalore (BLR) -> Kempegowda International Airport
 *   - Kolkata (CCU)   -> Netaji Subhash Chandra Bose International Airport
 *   - Hyderabad (HYD) -> Rajiv Gandhi International Airport
 *   - Chennai (MAA)   -> Chennai International Airport
 * ============================================================================
 */

const FlightRouteMap = {
  container: null,
  currentTheme: 'dark',
  currentSource: null,
  currentDest: null,
  animationFrameId: null,

  // Precise projected coordinates for the 6 commercial hubs
  // Calibrated to viewBox="0 0 550 600" using true aspect ratio projection
  airports: {
    'Delhi': {
      code: 'DEL',
      city: 'Delhi',
      airport: 'Indira Gandhi Int\'l',
      x: 179.8,
      y: 179.8,
      labelAnchor: 'middle',
      labelDx: 0,
      labelDy: -16
    },
    'Mumbai': {
      code: 'BOM',
      city: 'Mumbai',
      airport: 'Chhatrapati Shivaji Maharaj Int\'l',
      x: 108.9,
      y: 351.4,
      labelAnchor: 'end',
      labelDx: -14,
      labelDy: 4
    },
    'Bangalore': {
      code: 'BLR',
      city: 'Bangalore',
      airport: 'Kempegowda Int\'l',
      x: 190.0,
      y: 458.2,
      labelAnchor: 'end',
      labelDx: -14,
      labelDy: 4
    },
    'Kolkata': {
      code: 'CCU',
      city: 'Kolkata',
      airport: 'Netaji Subhash Chandra Bose Int\'l',
      x: 369.8,
      y: 286.8,
      labelAnchor: 'start',
      labelDx: 14,
      labelDy: 4
    },
    'Hyderabad': {
      code: 'HYD',
      city: 'Hyderabad',
      airport: 'Rajiv Gandhi Int\'l',
      x: 202.1,
      y: 384.9,
      labelAnchor: 'start',
      labelDx: 14,
      labelDy: 4
    },
    'Chennai': {
      code: 'MAA',
      city: 'Chennai',
      airport: 'Chennai Int\'l',
      x: 231.2,
      y: 461.9,
      labelAnchor: 'start',
      labelDx: 14,
      labelDy: 4
    }
  },

  // Authentic boundary silhouette of India (Mainland + Andaman & Nicobar)
  indiaPath: "M186.8 54.2 L189.7 54.8 L191.8 53.5 L193.4 54.6 L193.8 52.9 L197.5 53.0 L199.0 49.8 L208.3 47.2 L209.2 45.3 L212.1 46.4 L217.4 45.1 L219.0 45.4 L219.8 47.6 L221.2 46.7 L223.4 51.4 L228.4 52.1 L229.3 55.3 L231.8 52.6 L235.3 54.3 L233.2 56.6 L231.8 65.0 L229.6 68.3 L224.8 69.7 L224.9 72.4 L220.2 72.9 L221.8 76.8 L219.9 77.7 L218.4 81.1 L211.6 80.4 L209.7 81.6 L213.2 87.7 L210.1 88.0 L210.6 92.4 L213.4 95.6 L218.5 95.8 L217.2 99.2 L221.0 103.6 L220.8 105.1 L218.6 107.9 L216.3 107.3 L211.1 111.3 L207.9 108.7 L207.3 104.8 L201.5 107.8 L203.1 112.4 L207.9 117.5 L206.7 120.9 L209.1 124.5 L207.0 126.3 L208.2 127.4 L207.9 129.8 L210.0 130.2 L213.3 127.3 L218.8 135.1 L221.7 136.6 L226.1 136.0 L232.4 139.8 L232.0 143.1 L245.6 149.1 L245.1 150.2 L243.6 149.6 L240.9 153.5 L234.5 158.2 L235.2 161.0 L232.5 163.7 L233.4 168.0 L230.8 169.9 L229.6 174.9 L237.0 179.9 L236.8 177.8 L237.9 177.4 L248.7 183.3 L250.5 187.4 L252.6 187.0 L259.9 192.5 L263.0 191.3 L269.4 195.7 L273.7 194.9 L274.2 198.9 L281.8 199.8 L283.9 202.0 L285.1 199.3 L288.9 199.5 L293.1 201.7 L292.8 199.9 L295.8 200.2 L297.9 198.6 L300.3 201.0 L305.8 201.9 L306.9 204.0 L306.1 207.2 L311.5 208.7 L312.5 210.6 L315.3 210.4 L315.7 212.4 L322.6 210.3 L326.4 215.8 L329.3 214.0 L334.4 214.9 L341.1 218.5 L346.8 215.5 L347.1 218.0 L351.3 219.8 L353.4 218.1 L355.7 219.2 L360.5 217.3 L362.5 219.6 L365.5 212.7 L364.6 208.3 L362.1 205.8 L363.1 199.0 L365.7 193.7 L364.3 191.4 L373.0 187.7 L376.4 189.6 L377.2 192.5 L375.1 197.7 L377.7 202.7 L374.8 205.4 L377.0 206.0 L377.0 209.0 L377.8 208.1 L381.3 211.5 L385.4 210.5 L390.0 212.0 L389.6 213.0 L393.5 213.4 L399.1 212.1 L401.8 209.8 L407.9 212.2 L424.1 211.5 L427.5 209.4 L430.3 210.8 L431.4 208.7 L429.9 206.5 L430.0 203.3 L431.4 202.8 L429.6 199.3 L423.5 199.2 L422.0 196.6 L423.4 194.2 L428.1 195.0 L433.4 191.9 L434.7 193.5 L437.0 193.6 L441.6 190.3 L440.7 187.1 L444.8 186.2 L453.2 177.9 L458.0 177.8 L467.2 173.0 L469.0 171.3 L467.7 169.0 L473.3 166.4 L474.5 166.0 L476.4 168.8 L484.0 170.5 L486.8 168.3 L488.0 169.5 L489.7 167.5 L491.4 168.0 L493.2 165.4 L497.2 164.8 L501.4 168.3 L499.5 171.1 L501.9 169.7 L506.9 176.6 L503.1 180.7 L504.7 182.1 L504.6 180.1 L508.2 178.8 L511.8 183.5 L515.2 183.3 L519.1 186.2 L518.3 188.7 L519.7 189.7 L519.2 192.1 L517.2 191.7 L511.2 197.0 L511.5 199.8 L515.4 206.3 L510.9 204.6 L511.1 203.3 L508.1 201.3 L500.2 202.9 L486.8 213.4 L482.1 215.0 L480.6 218.0 L481.8 219.3 L481.6 224.3 L482.7 224.8 L479.8 228.0 L480.4 230.5 L477.9 234.0 L473.5 237.1 L472.5 240.4 L475.2 242.0 L474.8 245.4 L469.5 253.6 L465.5 265.1 L459.6 263.7 L458.7 262.3 L454.5 263.4 L451.6 260.9 L453.4 268.1 L452.0 274.1 L452.5 278.1 L451.0 280.4 L448.2 279.7 L447.9 289.1 L449.5 293.8 L448.6 295.4 L446.7 295.1 L446.2 298.9 L445.3 298.1 L444.5 299.7 L443.8 297.5 L441.1 295.8 L440.7 298.4 L439.4 299.0 L438.0 285.5 L435.6 281.7 L435.1 276.2 L436.1 276.1 L434.0 267.5 L432.9 268.7 L431.8 267.2 L430.1 268.8 L428.6 267.2 L428.8 271.8 L425.4 275.1 L426.6 278.8 L423.0 281.6 L420.2 275.8 L419.0 276.7 L419.6 279.3 L418.4 278.6 L418.0 274.0 L415.3 269.4 L416.5 263.7 L418.9 262.8 L418.9 260.4 L422.4 261.1 L423.7 258.1 L425.4 259.8 L425.1 257.9 L427.7 259.9 L428.0 256.3 L432.1 254.8 L434.3 249.0 L433.2 246.1 L437.7 246.5 L436.5 243.7 L430.4 240.8 L423.3 242.0 L417.1 240.5 L403.2 241.6 L393.1 238.9 L393.9 233.1 L392.8 229.5 L394.0 227.1 L392.9 227.1 L393.7 226.5 L390.5 221.8 L389.0 223.3 L390.0 225.0 L388.8 226.7 L386.2 225.3 L385.1 226.0 L381.7 223.6 L380.6 218.9 L378.4 217.8 L377.5 218.7 L379.9 221.7 L377.4 220.9 L376.4 221.9 L375.6 220.5 L373.5 221.4 L374.8 219.8 L369.0 214.8 L367.9 217.4 L370.5 217.8 L371.1 219.6 L365.3 223.4 L364.1 229.5 L366.9 229.6 L371.4 235.0 L375.9 234.8 L376.4 237.7 L379.2 239.5 L377.8 241.3 L369.8 240.4 L369.0 245.2 L367.9 246.6 L366.1 244.9 L364.7 245.4 L365.3 246.8 L362.5 250.3 L367.9 255.5 L374.7 257.3 L374.1 260.2 L375.2 262.7 L372.0 264.9 L371.7 268.7 L375.8 271.5 L374.4 275.9 L379.0 276.6 L376.5 280.3 L378.6 283.3 L378.1 288.5 L380.7 295.8 L380.2 299.8 L379.4 299.1 L378.9 300.5 L380.8 305.2 L377.8 305.3 L376.8 302.7 L376.6 305.6 L374.5 304.5 L374.1 301.2 L375.4 298.4 L373.1 297.2 L371.6 302.0 L371.0 299.6 L370.0 300.5 L369.9 305.7 L369.5 303.7 L369.0 306.0 L369.1 303.7 L367.0 303.5 L367.5 306.3 L366.5 306.6 L365.0 299.4 L365.8 295.9 L362.7 294.6 L365.5 296.7 L359.1 304.1 L347.2 307.0 L344.1 310.6 L342.7 314.3 L345.2 320.0 L343.4 320.8 L345.5 320.9 L345.0 322.3 L346.8 321.8 L341.1 325.2 L340.7 327.5 L342.1 328.1 L340.1 329.5 L342.2 328.6 L337.6 331.5 L335.9 334.8 L334.1 335.1 L335.1 335.7 L321.2 340.4 L312.8 345.9 L297.5 365.5 L287.9 370.7 L282.2 378.6 L272.0 384.1 L267.0 388.6 L266.1 391.5 L267.9 392.4 L267.5 389.5 L268.1 390.9 L267.6 394.0 L266.4 394.6 L268.0 394.5 L267.0 396.6 L266.2 394.9 L267.0 397.2 L257.2 401.8 L257.1 400.8 L257.0 401.8 L254.4 400.6 L249.6 402.1 L247.7 407.9 L244.1 412.6 L242.3 412.8 L241.9 410.2 L239.7 409.4 L232.8 413.3 L229.2 424.2 L231.5 432.8 L230.7 433.4 L231.7 433.2 L230.5 442.4 L234.2 456.6 L231.0 471.5 L226.3 479.2 L224.3 485.8 L225.6 491.4 L224.4 491.1 L225.7 491.6 L226.0 494.5 L226.4 510.5 L224.9 511.2 L222.3 509.5 L216.6 511.4 L216.1 515.4 L210.0 525.4 L211.0 528.1 L214.8 529.2 L209.3 529.7 L199.3 533.9 L197.0 538.6 L198.2 538.5 L196.1 545.6 L187.4 551.1 L183.4 550.2 L178.4 546.0 L170.5 536.1 L172.6 534.4 L170.4 535.5 L169.7 531.2 L167.4 527.7 L165.9 515.6 L165.1 516.2 L164.9 512.6 L164.0 512.7 L160.7 501.4 L159.9 501.9 L159.2 495.8 L153.7 485.1 L148.0 479.8 L141.7 464.7 L139.6 455.5 L139.1 450.3 L140.0 450.2 L138.8 449.7 L135.1 438.7 L136.6 439.3 L135.0 438.5 L132.7 430.7 L129.9 429.7 L130.7 428.1 L126.4 424.0 L126.2 419.6 L124.3 418.1 L126.0 417.8 L123.4 414.8 L124.4 413.7 L123.4 414.4 L118.8 406.4 L118.3 400.6 L117.3 400.5 L119.0 399.9 L117.4 400.2 L116.5 398.1 L116.8 397.2 L117.2 398.7 L118.6 398.3 L116.5 396.5 L117.9 396.2 L116.7 396.2 L116.3 394.2 L116.7 389.8 L115.5 388.4 L116.6 388.5 L114.4 383.9 L116.2 384.0 L114.0 382.0 L113.5 379.2 L114.8 378.6 L113.5 378.2 L113.3 374.1 L111.7 372.1 L112.7 371.3 L111.5 371.3 L110.0 367.2 L110.6 366.1 L112.9 368.6 L112.6 365.3 L111.7 366.4 L109.8 364.8 L109.6 361.3 L111.3 362.7 L108.8 358.6 L110.1 356.2 L111.4 358.2 L111.0 355.4 L109.6 354.9 L112.3 352.6 L111.2 352.9 L110.9 349.6 L110.5 352.3 L107.9 354.9 L108.3 349.7 L107.5 350.2 L108.5 348.4 L107.5 349.5 L107.6 347.5 L109.7 347.8 L107.4 346.7 L106.9 344.7 L109.3 343.5 L106.6 343.4 L105.4 337.9 L105.6 336.1 L106.9 335.9 L107.0 329.6 L109.5 325.3 L108.6 321.4 L110.0 321.1 L108.2 320.5 L107.5 318.2 L108.6 317.3 L107.1 318.0 L106.7 316.8 L106.6 315.8 L108.6 316.2 L106.3 315.2 L107.6 313.5 L105.1 315.3 L105.1 313.0 L106.8 313.2 L104.4 311.3 L106.1 308.4 L107.2 308.6 L105.2 308.7 L105.8 307.7 L110.0 304.5 L103.4 304.7 L104.8 300.3 L107.0 299.1 L103.4 300.5 L102.9 299.1 L104.2 294.9 L107.2 295.5 L109.7 293.8 L106.9 294.4 L103.4 293.1 L101.6 294.9 L100.8 292.5 L99.9 293.0 L99.4 296.8 L97.5 298.2 L98.5 300.0 L97.1 299.4 L98.6 300.2 L98.6 302.1 L97.2 302.1 L99.5 305.4 L95.9 311.0 L96.3 313.1 L85.1 319.1 L74.7 322.4 L63.5 315.8 L43.1 293.1 L45.3 290.0 L44.8 291.6 L47.4 291.0 L46.8 293.0 L48.0 294.0 L52.2 292.6 L52.7 290.9 L53.8 292.8 L55.4 292.8 L56.4 290.0 L57.7 291.4 L60.7 288.8 L63.8 288.8 L68.4 281.0 L65.7 281.5 L64.6 279.5 L64.7 281.4 L63.1 280.6 L62.6 282.2 L59.0 282.1 L56.1 285.3 L51.7 284.6 L50.2 282.7 L50.0 283.8 L47.5 283.5 L38.0 277.4 L39.5 278.1 L37.1 276.4 L38.8 275.0 L34.9 271.8 L35.3 270.5 L34.6 271.3 L36.6 267.6 L41.0 264.6 L36.0 267.0 L34.7 267.2 L34.6 265.7 L33.3 270.0 L30.3 269.3 L33.3 267.3 L31.5 268.3 L30.6 267.3 L33.4 262.8 L40.0 262.9 L41.0 256.7 L41.9 258.5 L43.3 256.9 L44.2 258.3 L54.1 257.1 L56.4 259.3 L61.3 259.3 L62.8 257.0 L70.3 254.7 L70.5 257.8 L72.9 258.5 L79.7 255.1 L77.6 254.3 L77.4 251.6 L79.3 249.9 L75.8 241.6 L72.1 237.1 L72.0 231.5 L65.4 231.3 L62.6 227.2 L63.8 216.1 L58.0 215.4 L52.7 212.6 L54.0 204.7 L61.4 197.8 L63.1 193.4 L67.2 189.7 L70.8 189.7 L73.3 194.6 L75.5 195.2 L92.7 190.6 L93.2 187.7 L97.9 182.7 L100.9 175.9 L110.3 171.2 L115.9 161.4 L117.8 154.6 L124.7 152.4 L127.4 150.0 L125.9 147.1 L127.5 145.6 L126.8 144.7 L129.1 144.1 L134.9 136.6 L139.6 134.2 L136.5 133.1 L137.1 128.9 L138.9 127.8 L136.1 122.5 L138.1 119.4 L141.6 118.1 L142.6 116.4 L148.7 115.7 L150.9 113.3 L150.0 111.1 L146.4 108.7 L139.3 108.4 L138.6 106.2 L139.7 102.1 L138.6 103.7 L134.1 103.4 L126.7 98.6 L121.8 97.5 L121.1 83.1 L117.8 74.3 L118.7 70.8 L122.2 70.9 L123.3 67.3 L128.7 65.0 L130.1 60.8 L123.7 59.0 L122.8 56.7 L124.3 53.5 L117.9 53.4 L116.7 51.0 L113.3 49.9 L114.1 47.4 L103.9 47.5 L103.0 46.6 L103.6 40.6 L110.6 36.2 L112.2 32.2 L117.4 31.1 L125.4 31.9 L122.4 28.1 L128.6 29.7 L135.0 26.6 L137.3 27.3 L139.4 25.0 L142.0 25.5 L143.0 27.8 L147.1 26.1 L151.6 27.5 L152.4 31.6 L157.0 31.2 L160.4 33.9 L161.9 36.9 L173.4 42.0 L175.4 47.4 L184.0 49.9 L186.0 51.2 L186.8 54.2 Z M460.3 566.1 L462.2 570.5 L461.4 574.0 L460.2 575.0 L457.3 570.2 L457.1 568.2 L460.3 566.1 Z M441.2 475.8 L441.2 476.9 L442.1 476.8 L441.3 479.0 L442.7 479.0 L441.4 481.3 L442.7 481.8 L442.1 485.4 L440.6 486.3 L442.1 486.1 L441.4 489.4 L439.8 487.9 L440.2 486.6 L438.1 482.7 L438.9 481.0 L439.6 482.7 L439.9 478.0 L441.2 475.8 Z M444.6 463.4 L445.9 467.1 L445.7 471.0 L444.8 472.6 L444.6 471.6 L443.6 471.4 L444.2 472.5 L442.9 471.6 L444.4 474.1 L441.8 474.5 L441.0 468.8 L442.1 467.8 L442.6 468.4 L442.7 467.2 L441.8 467.8 L441.6 465.0 L444.6 463.4 Z M446.9 451.9 L446.3 454.0 L447.7 455.8 L445.5 455.6 L447.3 457.0 L446.8 460.7 L445.6 461.6 L445.2 460.0 L445.1 460.9 L444.4 460.2 L445.2 462.4 L444.5 461.9 L444.0 463.9 L442.9 463.6 L443.6 454.5 L444.9 452.1 L446.9 451.9 Z",

  /**
   * Initializes the SVG map container once DOM is ready.
   * @param {string} containerId - Element ID for container div (default: 'india-route-map')
   * @param {string} initialTheme - 'dark' or 'light'
   */
  init(containerId = 'india-route-map', initialTheme = 'dark') {
    this.container = document.getElementById(containerId);
    if (!this.container) return;

    this.currentTheme = initialTheme;
    this.render();
  },

  /**
   * Renders the complete inline SVG map structure into the DOM.
   */
  render() {
    if (!this.container) return;

    // Generate SVG markup for all 6 supported city hubs
    let cityMarkersHtml = '';
    for (const [key, city] of Object.entries(this.airports)) {
      cityMarkersHtml += `
        <g class="svg-city-marker" id="city-marker-${city.code}" data-city="${key}" tabindex="0" role="button" aria-label="${city.city} (${city.code})">
          <!-- Animated Radar Beacon Halo (activates when selected) -->
          <circle class="city-beacon-ring" cx="${city.x}" cy="${city.y}" r="10" />
          <!-- Outer circular ring -->
          <circle class="city-outer-ring" cx="${city.x}" cy="${city.y}" r="6" />
          <!-- Inner solid airport pin dot -->
          <circle class="city-core-dot" cx="${city.x}" cy="${city.y}" r="3.5" />
          <!-- City Name & IATA Code Label with stroke outline for contrast -->
          <text class="city-svg-label" x="${city.x + city.labelDx}" y="${city.y + city.labelDy}" text-anchor="${city.labelAnchor}">
            <tspan class="city-label-name">${city.city}</tspan>
            <tspan class="city-label-code">(${city.code})</tspan>
          </text>
        </g>
      `;
    }

    this.container.innerHTML = `
      <svg class="india-svg-map" viewBox="0 0 550 600" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Map of India displaying commercial domestic flight routes">
        <defs>
          <!-- Route glow filter -->
          <filter id="route-glow-filter" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>

          <!-- Premium Gold-Amber Radiant Gradient for the flight arc line -->
          <linearGradient id="svg-route-gradient" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#d4af37" />
            <stop offset="50%" stop-color="#fbbf24" />
            <stop offset="100%" stop-color="#f59e0b" />
          </linearGradient>
        </defs>

        <!-- Subtle Navigational Grid Lines -->
        <g class="map-grid-layer" opacity="0.55">
          <line x1="40" y1="180" x2="510" y2="180" class="map-grid-line" />
          <line x1="40" y1="287" x2="510" y2="287" class="map-grid-line" />
          <line x1="40" y1="385" x2="510" y2="385" class="map-grid-line" />
          <line x1="40" y1="460" x2="510" y2="460" class="map-grid-line" />
          <line x1="180" y1="50" x2="180" y2="550" class="map-grid-line" />
          <line x1="370" y1="50" x2="370" y2="550" class="map-grid-line" />
        </g>

        <!-- Aviation Airliner Silhouette Watermark in Map Background -->
        <g class="map-flight-watermark-layer" opacity="0.04" transform="translate(265, 330) scale(4.2) rotate(-22)">
          <path d="M 0 -13 L 2.5 -5 L 14 1.5 L 14 4.5 L 2.5 2.5 L 2 9.5 L 6.5 12.5 L 6.5 14.5 L 0 13.5 L -6.5 14.5 L -6.5 12.5 L -2 9.5 L -2.5 2.5 L -14 4.5 L -14 1.5 L -2.5 -5 Z" fill="currentColor" />
        </g>

        <!-- Authentic India Boundary Silhouette -->
        <path class="india-landmass-path" d="${this.indiaPath}" />

        <!-- Dynamic Flight Route Layer -->
        <g id="svg-route-layer">
          <!-- Connecting curved route line -->
          <path id="svg-flight-route" class="svg-flight-route-path" d="" style="display: none;" filter="url(#route-glow-filter)" />

          <!-- Real-time airplane icon positioned on the route -->
          <g id="svg-flight-plane" class="svg-plane-symbol" style="display: none;">
            <!-- Commercial Airliner Silhouette (Centered at 0,0, pointing upward) -->
            <path d="M 0 -13 L 2.5 -5 L 14 1.5 L 14 4.5 L 2.5 2.5 L 2 9.5 L 6.5 12.5 L 6.5 14.5 L 0 13.5 L -6.5 14.5 L -6.5 12.5 L -2 9.5 L -2.5 2.5 L -14 4.5 L -14 1.5 L -2.5 -5 Z" class="svg-plane-body" />
            <circle cx="0" cy="0" r="2.2" class="svg-plane-core" />
          </g>
        </g>

        <!-- Supported City Hubs Layer -->
        <g id="svg-cities-layer">
          ${cityMarkersHtml}
        </g>
      </svg>
    `;

    // 1-Click Interactive City Selection: Clicking a marker updates destination in the dropdown
    this.container.querySelectorAll('.svg-city-marker').forEach((el) => {
      el.addEventListener('click', () => {
        const cityName = el.getAttribute('data-city');
        const srcSelect = document.getElementById('citizen-source');
        const dstSelect = document.getElementById('citizen-destination');
        if (!srcSelect || !dstSelect || !cityName) return;
        
        if (srcSelect.value === cityName) return; // Already source
        dstSelect.value = cityName;
        this.updateRoute(srcSelect.value, dstSelect.value);
      });
    });
  },

  /**
   * Updates the displayed route dynamically when the user changes dropdowns.
   * @param {string} sourceCity - Origin city name (e.g. 'Delhi')
   * @param {string} destCity - Destination city name (e.g. 'Mumbai')
   */
  updateRoute(sourceCity, destCity) {
    this.stopFlightAnimation();
    this.currentSource = sourceCity;
    this.currentDest = destCity;

    const routePath = document.getElementById('svg-flight-route');
    const plane = document.getElementById('svg-flight-plane');
    const statusPill = document.getElementById('map-route-status');

    // 1. Reset all city markers to default state
    Object.keys(this.airports).forEach((cityKey) => {
      const marker = document.getElementById(`city-marker-${this.airports[cityKey].code}`);
      if (marker) {
        marker.classList.remove('is-source', 'is-destination', 'is-idle');
      }
    });

    const src = this.airports[sourceCity];
    const dst = this.airports[destCity];

    // 2. Validate: Are both source and destination recognized and different?
    if (src && dst && sourceCity !== destCity) {
      // Highlight source marker (green beacon)
      const srcMarker = document.getElementById(`city-marker-${src.code}`);
      if (srcMarker) srcMarker.classList.add('is-source');

      // Highlight destination marker (blue beacon)
      const dstMarker = document.getElementById(`city-marker-${dst.code}`);
      if (dstMarker) dstMarker.classList.add('is-destination');

      // Subdue the other 4 idle cities
      Object.keys(this.airports).forEach((cityKey) => {
        if (cityKey !== sourceCity && cityKey !== destCity) {
          const marker = document.getElementById(`city-marker-${this.airports[cityKey].code}`);
          if (marker) marker.classList.add('is-idle');
        }
      });

      // 3. Compute smooth curved flight arc (Quadratic Bézier curve)
      // Vector from source to destination:
      const dx = dst.x - src.x;
      const dy = dst.y - src.y;
      const dist = Math.hypot(dx, dy);

      // Midpoint between source and destination:
      const mx = (src.x + dst.x) / 2;
      const my = (src.y + dst.y) / 2;

      // Perpendicular normal vector:
      let nx = -dy / dist;
      let ny = dx / dist;

      // Arc curvature depth:
      const arcHeight = Math.min(42, Math.max(18, dist * 0.18));

      // Control point for quadratic curve:
      const cx = mx + nx * arcHeight;
      const cy = my + ny * arcHeight;

      // Update gradient coordinate vector to align with flight path
      const grad = document.getElementById('svg-route-gradient');
      if (grad) {
        grad.setAttribute('x1', src.x);
        grad.setAttribute('y1', src.y);
        grad.setAttribute('x2', dst.x);
        grad.setAttribute('y2', dst.y);
      }

      // Draw Bézier curve path: M x1 y1 Q cx cy x2 y2
      if (routePath) {
        routePath.setAttribute('d', `M ${src.x} ${src.y} Q ${cx} ${cy} ${dst.x} ${dst.y}`);
        routePath.style.display = 'block';
      }

      // 4. Start continuous back-and-forth airplane animation along the route
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        // Reduced motion preference: position plane statically at midpoint
        const planeX = 0.25 * src.x + 0.5 * cx + 0.25 * dst.x;
        const planeY = 0.25 * src.y + 0.5 * cy + 0.25 * dst.y;
        const tx = 0.5 * (cx - src.x) + 0.5 * (dst.x - cx);
        const ty = 0.5 * (cy - src.y) + 0.5 * (dst.y - cy);
        const angle = (Math.atan2(ty, tx) * 180 / Math.PI) + 90;
        if (plane) {
          plane.setAttribute('transform', `translate(${planeX.toFixed(1)}, ${planeY.toFixed(1)}) rotate(${angle.toFixed(1)})`);
          plane.style.display = 'block';
        }
      } else {
        // Continuous ping-pong flight animation
        this.startContinuousFlight(src, dst, cx, cy);
      }

      // 5. Update route status badge
      if (statusPill) {
        statusPill.innerHTML = `<span>✈</span> <span>Sector: <strong>${src.city} (${src.code})</strong> ➔ <strong>${dst.city} (${dst.code})</strong></span>`;
      }
    } else {
      // No active route: stop flight animation and reset view
      this.stopFlightAnimation();

      if (routePath) {
        routePath.setAttribute('d', '');
        routePath.style.display = 'none';
      }
      if (plane) {
        plane.style.display = 'none';
      }
      if (statusPill) {
        statusPill.innerHTML = `<span>🌐</span> <span>Domestic Network: 6 Supported Commercial Hubs</span>`;
      }
    }
  },

  /**
   * Continuously animates the airplane strictly ONE-WAY: from Source to Destination.
   * Never flies backwards. Once it reaches the Destination, it smoothly resets and takes off again from Source.
   * Uses quadratic Bézier mathematics and aligns the aircraft rotation angle to the forward trajectory tangent.
   */
  startContinuousFlight(src, dst, cx, cy) {
    this.stopFlightAnimation();

    const plane = document.getElementById('svg-flight-plane');
    if (!plane) return;

    plane.style.display = 'block';

    const flightDurationMs = 2800; // 2.8 seconds flight time from Source to Destination
    const pauseMs = 450;           // 0.45 seconds interval before next departure
    const cycleMs = flightDurationMs + pauseMs; // 3.25 seconds total cycle
    let startTime = performance.now();

    const animate = (currentTime) => {
      const elapsed = (currentTime - startTime) % cycleMs;

      if (elapsed <= flightDurationMs) {
        // Active flight: strictly from Source (u=0) to Destination (u=1)
        const tau = elapsed / flightDurationMs;
        // Smooth sinusoidal ease (takeoff acceleration and landing deceleration)
        const u = 0.5 - 0.5 * Math.cos(Math.PI * tau);

        // Position along quadratic Bézier curve: B(u) = (1-u)^2 P0 + 2(1-u)u Pc + u^2 P1
        const invU = 1 - u;
        const x = invU * invU * src.x + 2 * invU * u * cx + u * u * dst.x;
        const y = invU * invU * src.y + 2 * invU * u * cy + u * u * dst.y;

        // Tangent derivative vector pointing towards Destination: B'(u) = 2(1-u)(Pc - P0) + 2u(P1 - Pc)
        const dx = 2 * invU * (cx - src.x) + 2 * u * (dst.x - cx);
        const dy = 2 * invU * (cy - src.y) + 2 * u * (dst.y - cy);
        // Plane SVG points upward (-y), so rotation angle = atan2(dy, dx) + 90 deg
        const angle = (Math.atan2(dy, dx) * 180 / Math.PI) + 90;

        // Smooth opacity fade-in at takeoff (first 8%) and fade-out at touchdown (last 8%)
        let opacity = 1;
        if (tau < 0.08) {
          opacity = tau / 0.08;
        } else if (tau > 0.92) {
          opacity = (1 - tau) / 0.08;
        }

        plane.setAttribute(
          'transform',
          `translate(${x.toFixed(2)}, ${y.toFixed(2)}) rotate(${angle.toFixed(1)})`
        );
        plane.style.opacity = opacity.toFixed(2);
      } else {
        // Brief pause interval between consecutive flights: plane is reset to Source
        plane.style.opacity = '0';
      }

      this.animationFrameId = requestAnimationFrame(animate);
    };

    this.animationFrameId = requestAnimationFrame(animate);
  },

  /**
   * Safely stops and cleans up the active requestAnimationFrame loop to prevent memory leaks.
   */
  stopFlightAnimation() {
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  },

  /**
   * Theme listener to synchronize with user's light/dark mode selection.
   * @param {string} theme - 'dark' or 'light'
   */
  setTheme(theme) {
    this.currentTheme = theme;
  }
};

// Export to global browser window
window.FlightRouteMap = FlightRouteMap;
