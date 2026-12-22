class MyHeader extends HTMLElement {
    connectedCallback() {
        this.innerHTML = `
      <header class="site-header">
          <a href="index.html" class="logo-container">
              <img src="assets/images/idea_logo_black_svg_1.svg" class="logo-img logo-light" alt="iIDEA" width="120" height="36">
              <img src="assets/images/idea_logo_white.svg"       class="logo-img logo-dark"  alt="iIDEA" width="120" height="36">
          </a>
          <button class="menu-trigger" aria-label="Toggle Menu" aria-expanded="false">
              <span class="bar bar-1"></span>
              <span class="bar bar-2"></span>
          </button>
          <div class="site-header__actions">
              <div class="game-mode-toggle" id="globalThemeToggle" role="switch" aria-label="Toggle dark / game mode" aria-checked="false" tabindex="0">
                  <div class="gmt-track">
                      <div class="gmt-thumb"></div>
                      <div class="gmt-icon-light">☀️</div>
                      <div class="gmt-icon-neon">👾</div>
                  </div>
              </div>
              <a href="assets/docs/iIDEA-Prospectus-2026-27.pdf" class="btn-prospectus" download>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>
                  Download Prospectus
              </a>
              <button class="btn-apply" onclick="window.openApplyPopup && window.openApplyPopup()">Apply Now</button>
          </div>
      </header>

      <div class="menu-overlay">

          <!-- Menu header bar -->
          <div class="menu-header-bar" aria-hidden="true">
              <span class="menu-header-label">◈ NAVIGATION</span>
              <span class="menu-header-count">07 SECTIONS</span>
          </div>

          <!-- Faint background geometric graphic -->
          <div class="menu-bg-gfx" aria-hidden="true">
              <svg viewBox="0 0 800 800" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <circle cx="400" cy="400" r="80"  stroke="rgba(67,97,238,0.05)" stroke-width="1"/>
                  <circle cx="400" cy="400" r="160" stroke="rgba(67,97,238,0.04)" stroke-width="1"/>
                  <circle cx="400" cy="400" r="240" stroke="rgba(67,97,238,0.035)" stroke-width="1"/>
                  <circle cx="400" cy="400" r="320" stroke="rgba(67,97,238,0.028)" stroke-width="1"/>
                  <circle cx="400" cy="400" r="400" stroke="rgba(67,97,238,0.022)" stroke-width="1"/>
                  <line x1="0" y1="400" x2="800" y2="400" stroke="rgba(67,97,238,0.04)" stroke-width="0.8"/>
                  <line x1="400" y1="0"   x2="400" y2="800" stroke="rgba(67,97,238,0.04)" stroke-width="0.8"/>
                  <line x1="0" y1="0"     x2="800" y2="800" stroke="rgba(67,97,238,0.025)" stroke-width="0.8"/>
                  <line x1="800" y1="0"   x2="0"   y2="800" stroke="rgba(67,97,238,0.025)" stroke-width="0.8"/>
                  <polygon points="400,50 750,225 750,575 400,750 50,575 50,225"
                           stroke="rgba(114,9,183,0.04)" stroke-width="1" fill="none"/>
              </svg>
          </div>

          <div class="menu-content-grid">
              <nav class="menu-nav" aria-label="Main navigation">
                  <a href="index.html"       class="menu-item" data-nav-target="home"        role="menuitem">Home</a>
                  <a href="about.html"       class="menu-item" data-nav-target="about"       role="menuitem">About Us</a>

                  <!-- Programs — has submenu -->
                  <div class="menu-item-group">
                      <a href="programs.html" class="menu-item has-submenu" data-nav-target="programs" role="menuitem" aria-haspopup="true" aria-expanded="false">
                          Programs &amp; Academics
                          <span class="submenu-chevron" aria-hidden="true"></span>
                      </a>
                      <div class="submenu" role="menu" aria-label="Programs submenu">
                           <a href="programs.html"             class="submenu-item" role="menuitem"><span class="sub-label">All Programs</span></a>
                           <a href="course-bsc.html"           class="submenu-item" role="menuitem"><span class="sub-label">B.Sc. Game Design</span><span class="sub-tag">3 YRS</span></a>
                           <a href="course-bdes.html"          class="submenu-item" role="menuitem"><span class="sub-label">B.Des. Game Design</span><span class="sub-tag">4 YRS</span></a>
                           <a href="course-pgdp.html"          class="submenu-item" role="menuitem"><span class="sub-label">PGDP Game Design</span><span class="sub-tag">15 MOS</span></a>
                           <a href="course-mdes.html"          class="submenu-item" role="menuitem"><span class="sub-label">M.Des. Game Design</span><span class="sub-tag">2 YRS</span></a>
                           <a href="seminar.html"              class="submenu-item" role="menuitem"><span class="sub-label">The 19th-Century Game Designer</span><span class="sub-tag">ZOOM</span></a>
                      </div>
                  </div>

                  <a href="seminar.html"     class="menu-item menu-item--live" data-nav-target="seminar" role="menuitem">Live Seminar <span class="menu-item-tag">REGISTER</span></a>

                  <a href="instructors.html" class="menu-item" data-nav-target="instructors" role="menuitem">Our Instructors</a>

                  <!-- Admissions — has submenu -->
                  <div class="menu-item-group">
                      <a href="admissions.html" class="menu-item has-submenu" data-nav-target="admissions" role="menuitem" aria-haspopup="true" aria-expanded="false">
                          Admissions
                          <span class="submenu-chevron" aria-hidden="true"></span>
                      </a>
                      <div class="submenu" role="menu" aria-label="Admissions submenu">
                          <a href="admissions.html"            class="submenu-item" role="menuitem"><span class="sub-label">Overview</span></a>
                          <a href="admissions.html#adm-process" class="submenu-item" role="menuitem"><span class="sub-label">How to Apply</span></a>
                          <a href="admissions.html#adm-fees"   class="submenu-item" role="menuitem"><span class="sub-label">Fees &amp; Scholarships</span></a>
                          <a href="assets/docs/iIDEA-Prospectus-2026-27.pdf" class="submenu-item" download role="menuitem"><span class="sub-label">Prospectus</span><span class="sub-tag">PDF</span></a>
                          <button class="submenu-item" onclick="window.openApplyPopup && window.openApplyPopup()" role="menuitem"><span class="sub-label">Apply Now</span><span class="sub-tag">→</span></button>
                      </div>
                  </div>

                  <a href="media.html"       class="menu-item" data-nav-target="media"       role="menuitem">Media</a>

                  <a href="contact.html"     class="menu-item" data-nav-target="contact"     role="menuitem">Contact Us</a>
              </nav>
              <div class="menu-image-container">
                  <div class="menu-image-wrapper">

                      <!-- AAA Gaming Canvas Animation Container -->
                      <canvas id="nav-canvas"></canvas>

                  </div>
              </div>
          </div>
      </div>
    `;
        // Set up the inline header theme toggle immediately after render
        requestAnimationFrame(() => {
            const toggle = this.querySelector('#globalThemeToggle');
            if (!toggle) return;

            const savedMode = localStorage.getItem('gameMode');
            let isGameMode;
            if (savedMode === null) {
                const prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;
                isGameMode = !prefersLight;
                localStorage.setItem('gameMode', isGameMode);
            } else {
                isGameMode = savedMode === 'true';
            }
            if (isGameMode) {
                document.body.classList.add('game-mode');
                toggle.classList.add('active');
            } else {
                document.body.classList.remove('game-mode');
                toggle.classList.remove('active');
            }
            toggle.setAttribute('aria-checked', isGameMode);

            toggle.addEventListener('click', () => {
                document.body.classList.toggle('game-mode');
                const active = document.body.classList.contains('game-mode');
                toggle.classList.toggle('active', active);
                toggle.setAttribute('aria-checked', active);
                localStorage.setItem('gameMode', active);
                window.dispatchEvent(new CustomEvent('themeChanged', { detail: { isGameMode: active } }));
            });

            // Keep in sync when footer toggle is used
            window.addEventListener('themeChanged', () => {
                const active = document.body.classList.contains('game-mode');
                toggle.classList.toggle('active', active);
                toggle.setAttribute('aria-checked', active);
            });
        });
    }
}
customElements.define('my-header', MyHeader);

class MyFooter extends HTMLElement {
    connectedCallback() {
        this.innerHTML = `
      <footer class="site-footer">

          <!-- ── TOP SECTION: Links + CTA ─────────────────────────────── -->
          <div class="footer-top-section">
              <div class="footer-inner">

                  <!-- Three link columns -->
                  <div class="footer-links-group">
                      <div class="footer-col">
                          <h4 class="footer-col-title">Explore</h4>
                          <ul>
                              <li><a href="index.html"        class="footer-link">Home</a></li>
                              <li><a href="about.html"        class="footer-link">About Us</a></li>
                              <li><a href="programs.html"     class="footer-link">Programs &amp; Academics</a></li>
                              <li><a href="seminar.html"      class="footer-link">Live Seminar</a></li>
                              <li><a href="instructors.html"  class="footer-link">Our Instructors</a></li>
                              <li><a href="admissions.html"   class="footer-link">Admissions</a></li>
                              <li><a href="media.html"        class="footer-link">Media</a></li>
                              <li><a href="contact.html"      class="footer-link">Contact Us</a></li>
                          </ul>
                      </div>
                      <div class="footer-col">
                          <h4 class="footer-col-title">Legal</h4>
                          <ul>
                              <li><a href="privacy-policy.html" class="footer-link">Privacy Policy</a></li>
                              <li><a href="terms-of-service.html" class="footer-link">Terms of Service</a></li>
                              <li><a href="cookie-policy.html" class="footer-link">Cookie Policy</a></li>
                              <li><a href="refund-policy.html" class="footer-link">Refund Policy</a></li>
                              <li><a href="delivery-policy.html" class="footer-link">Delivery Policy</a></li>
                          </ul>
                      </div>
                      <div class="footer-col">
                          <h4 class="footer-col-title">Social</h4>
                          <ul>
                              <li><a href="https://www.instagram.com/iidea_college" target="_blank" rel="noopener noreferrer" class="footer-link" aria-label="iIDEA on Instagram">Instagram</a></li>
                              <li><a href="http://linkedin.com/company/iidea-indore" target="_blank" rel="noopener noreferrer" class="footer-link" aria-label="iIDEA on LinkedIn">LinkedIn</a></li>
                              <li><a href="https://www.youtube.com/@iIDEA_Indore" target="_blank" rel="noopener noreferrer" class="footer-link" aria-label="iIDEA on YouTube">YouTube</a></li>
                          </ul>
                      </div>
                  </div>

                  <!-- CTA card (4th column) -->
                  <div class="footer-cta-col">
                      <div class="footer-cta-box">
                          <p class="footer-cta-title">Ready to Level Up?</p>
                          <p class="footer-cta-sub">Join the next cohort of 20 students. Applications close soon.</p>
                          <button class="footer-cta-btn" onclick="window.openApplyPopup && window.openApplyPopup()">Apply Now</button>
                          <a href="assets/docs/iIDEA-Prospectus-2026-27.pdf" class="footer-cta-btn footer-cta-btn--outline" download>
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>
                              Download Prospectus
                          </a>
                          <a href="tel:+916260000646" class="footer-cta-phone" aria-label="Call iIDEA admissions, also reachable on WhatsApp">
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                                  <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z" />
                              </svg>
                              +91 62600 00646 <span class="fcp-note">(also on WhatsApp)</span>
                          </a>
                      </div>
                  </div>

              </div>
          </div>

          <!-- ── LOGO SECTION: Watermark + Bottom Bar ──────────────────── -->
          <div class="footer-logo-section">
              <div class="footer-mega-logo" aria-hidden="true"></div>
              <div class="footer-bottom-bar">
                  <span class="footer-copy">© 2026 iIDEA. All Systems Normal.</span>
                  <div class="footer-credit">
                      <span>Designed by <strong>Naytriq</strong></span>
                      <button class="footer-theme-btn" id="footerThemeBtn" aria-label="Toggle dark mode">
                          <span class="ftb-track"><span class="ftb-thumb"></span></span>
                          <span class="ftb-label">Game Mode</span>
                      </button>
                  </div>
              </div>
          </div>

      </footer>
    `;

        // Sync footer toggle with global game-mode state
        requestAnimationFrame(() => {
            const footerBtn = this.querySelector('#footerThemeBtn');
            if (!footerBtn) return;

            const sync = () => {
                const active = document.body.classList.contains('game-mode');
                footerBtn.classList.toggle('active', active);
            };
            sync();

            footerBtn.addEventListener('click', () => {
                document.body.classList.toggle('game-mode');
                const active = document.body.classList.contains('game-mode');
                footerBtn.classList.toggle('active', active);
                // Sync the global fixed toggle too
                const globalToggle = document.getElementById('globalThemeToggle');
                if (globalToggle) globalToggle.classList.toggle('active', active);
                localStorage.setItem('gameMode', active);
                window.dispatchEvent(new CustomEvent('themeChanged', { detail: { isGameMode: active } }));
            });

            // Keep in sync when global toggle is used
            window.addEventListener('themeChanged', sync);
        });
    }
}
customElements.define('my-footer', MyFooter);
