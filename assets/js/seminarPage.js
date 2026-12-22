/* ============================================================
   seminarPage.js — seminar.html (Barba namespace "seminar")
   ------------------------------------------------------------
   1. Captures campaign attribution (utm_*, referrer) for the session.
   2. Refreshes price, dates and seats from the seminar-info API.
   3. Runs the checkout: validate → create-order → Razorpay Checkout
      → verify-payment → success state.
   The Razorpay webhook enrolls the learner independently, so a closed
   tab after paying never loses a seat.
   Exposes window.initSeminarPage(container); main.js calls it on
   first load and after every Barba transition into the page.
   ============================================================ */
(function () {
    'use strict';

    // Supabase Edge Functions base URL — set after `supabase functions deploy`.
    // e.g. 'https://abcdefghijkl.supabase.co/functions/v1'
    var API_BASE = 'https://kxhxcgmvyjkfhfxvtvbz.supabase.co/functions/v1';

    var RAZORPAY_SRC = 'https://checkout.razorpay.com/v1/checkout.js';
    var ATTR_KEY = 'iidea_seminar_attr';
    var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    // ── Small helpers ────────────────────────────────────────────────────────
    function track(name, params) {
        try {
            if (typeof window.gtag === 'function') window.gtag('event', name, params || {});
            (window.dataLayer = window.dataLayer || []).push(Object.assign({ event: name }, params || {}));
        } catch (e) { /* analytics must never break checkout */ }
    }

    function formatINR(paise) {
        return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
            .format(paise / 100);
    }

    function formatDay(iso, tz) {
        var d = new Date(iso);
        var day = new Intl.DateTimeFormat('en-IN', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short' }).format(d);
        var time = new Intl.DateTimeFormat('en-IN', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true }).format(d);
        return day.replace(',', '') + ' · ' + time.toUpperCase();
    }

    function formatShort(iso, tz) {
        return new Intl.DateTimeFormat('en-IN', { timeZone: tz, day: 'numeric', month: 'short' }).format(new Date(iso));
    }

    function setAll(container, key, text) {
        container.querySelectorAll('[data-sm="' + key + '"]').forEach(function (el) { el.textContent = text; });
    }

    function normalisePhone(raw) {
        var digits = String(raw || '').replace(/[^\d+]/g, '');
        if (/^\+[1-9]\d{7,14}$/.test(digits)) {
            return digits.indexOf('+91') === 0 && !/^\+91[6-9]\d{9}$/.test(digits) ? null : digits;
        }
        var local = digits.replace(/^(\+?91|0)/, '');
        return /^[6-9]\d{9}$/.test(local) ? '+91' + local : null;
    }

    // ── Attribution (first touch within this browser session) ───────────────
    function captureAttribution() {
        var params = new URLSearchParams(location.search);
        var utm = {};
        ['source', 'medium', 'campaign', 'content', 'term'].forEach(function (k) {
            var v = params.get('utm_' + k);
            if (v) utm[k] = v.slice(0, 150);
        });
        try {
            var stored = sessionStorage.getItem(ATTR_KEY);
            if (stored && !Object.keys(utm).length) return JSON.parse(stored);
            var attr = {
                utm: utm,
                referrer: document.referrer && document.referrer.indexOf(location.origin) !== 0 ? document.referrer : '',
                landing_path: location.pathname + location.search
            };
            if (!stored || Object.keys(utm).length) sessionStorage.setItem(ATTR_KEY, JSON.stringify(attr));
            return attr;
        } catch (e) {
            return { utm: utm, referrer: document.referrer || '', landing_path: location.pathname };
        }
    }

    // ── Razorpay script (loaded once, on first intent) ──────────────────────
    var razorpayPromise = null;
    function loadRazorpay() {
        if (window.Razorpay) return Promise.resolve();
        if (!razorpayPromise) {
            razorpayPromise = new Promise(function (resolve, reject) {
                var s = document.createElement('script');
                s.src = RAZORPAY_SRC;
                s.async = true;
                s.onload = resolve;
                s.onerror = function () { razorpayPromise = null; reject(new Error('razorpay-load')); };
                document.head.appendChild(s);
            });
        }
        return razorpayPromise;
    }

    function api(path, options) {
        return fetch(API_BASE + path, options).then(function (res) {
            return res.json().catch(function () { return {}; }).then(function (body) {
                if (!res.ok) {
                    var err = new Error(body.error || 'request-failed');
                    err.status = res.status;
                    err.public = Boolean(body.error);
                    throw err;
                }
                body.__status = res.status;
                return body;
            });
        });
    }

    // ── Page init ────────────────────────────────────────────────────────────
    function initSeminarPage(container) {
        var root = container && container.querySelector ? container : document;
        var main = root.matches && root.matches('.sm-page') ? root : root.querySelector('.sm-page');
        if (!main) return;

        var cohort = main.dataset.cohort;
        var attribution = captureAttribution();
        var info = null;            // latest seminar-info payload
        var lastPayment = null;     // { email, first, paymentId }
        var cleanups = [];

        var form = main.querySelector('#seminar-form');
        var submit = main.querySelector('#sm-submit');
        var statusEl = main.querySelector('#sm-status');

        function on(el, type, fn, opts) {
            if (!el) return;
            el.addEventListener(type, fn, opts);
            cleanups.push(function () { el.removeEventListener(type, fn, opts); });
        }

        function showState(name) {
            main.querySelectorAll('[data-sm-state]').forEach(function (el) {
                el.hidden = el.dataset.smState !== name;
            });
            var active = main.querySelector('[data-sm-state="' + name + '"]');
            if (active && (name === 'success' || name === 'pending')) {
                active.focus({ preventScroll: true });
                var card = main.querySelector('.sm-form-card');
                if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }

        function setBusy(busy, label) {
            if (!submit) return;
            submit.setAttribute('aria-busy', busy ? 'true' : 'false');
            submit.disabled = busy;
            var text = submit.querySelector('.sm-submit-text');
            if (!text) return;
            if (busy) {
                if (!text.dataset.idle) text.dataset.idle = text.innerHTML;
                text.textContent = label || 'PLEASE WAIT…';
            } else if (text.dataset.idle) {
                text.innerHTML = text.dataset.idle;
            }
        }

        function setStatus(msg) { if (statusEl) statusEl.textContent = msg || ''; }

        // ── Live data ──────────────────────────────────────────────────────
        function applyInfo(data) {
            info = data;
            var price = formatINR(data.price_paise);
            setAll(main, 'price', price);
            setAll(main, 'batch-name', data.name);
            if (data.sessions && data.sessions.length) {
                setAll(main, 'start-date', formatShort(data.sessions[0].starts_at, data.timezone));
                data.sessions.forEach(function (s) {
                    var li = main.querySelector('[data-lesson="' + s.position + '"]');
                    if (!li) return;
                    var date = li.querySelector('[data-sm-date]');
                    if (date) date.textContent = formatDay(s.starts_at, data.timezone);
                    var title = li.querySelector('.sm-lesson-title');
                    if (title && s.title) title.textContent = s.title;
                    var sum = li.querySelector('.sm-lesson-sum');
                    if (sum && s.summary) sum.textContent = s.summary;
                });
            }

            var seatsLine = main.querySelector('[data-sm="seats-line"]');
            if (seatsLine) {
                if (data.closed_reason) {
                    seatsLine.hidden = true;
                } else {
                    // Only advertise scarcity once it's real (≤ 30% left).
                    var low = data.seats_left <= Math.ceil(data.seat_limit * 0.3);
                    setAll(main, 'seats-text', low
                        ? 'Only ' + data.seats_left + ' seat' + (data.seats_left === 1 ? '' : 's') + ' left'
                        : 'Registrations open · ' + data.name + ' batch');
                    seatsLine.classList.toggle('is-low', low);
                    seatsLine.hidden = false;
                }
            }

            if (data.closed_reason && !lastPayment) {
                setAll(main, 'closed-title', data.closed_reason.indexOf('full') > -1 ? 'This Batch Is Full' : 'Registrations Closed');
                showState('closed');
            }
        }

        if (API_BASE && cohort) {
            api('/seminar-info?cohort=' + encodeURIComponent(cohort))
                .then(applyInfo)
                .catch(function (err) { console.warn('[seminar] live info unavailable, showing page defaults', err); });
        }

        // ── Validation ─────────────────────────────────────────────────────
        function fieldError(name, msg) {
            var err = form.querySelector('[data-err="' + name + '"]');
            if (err) {
                err.textContent = msg || '';
                err.classList.toggle('is-visible', Boolean(msg));
            }
            var input = form.elements[name];
            if (input && input.closest) {
                var group = input.closest('.form-group');
                if (group) group.classList.toggle('has-error', Boolean(msg));
                if (input.setAttribute) input.setAttribute('aria-invalid', msg ? 'true' : 'false');
            }
        }

        function validate() {
            var v = {
                name: form.elements.name.value.trim().replace(/\s+/g, ' '),
                email: form.elements.email.value.trim().toLowerCase(),
                phone: normalisePhone(form.elements.phone.value),
                consent: form.elements.consent.checked,
                website: form.elements.website.value
            };
            var firstBad = null;
            function check(name, ok, msg) {
                fieldError(name, ok ? '' : msg);
                if (!ok && !firstBad) firstBad = form.elements[name];
            }
            check('name', v.name.length >= 2, 'Please enter your full name.');
            check('email', EMAIL_RE.test(v.email), 'Please enter a valid email address.');
            check('phone', Boolean(v.phone), 'Enter a 10-digit mobile number, e.g. 98765 43210.');
            check('consent', v.consent, 'Please accept to continue.');
            if (firstBad) { firstBad.focus(); return null; }
            return v;
        }

        // Clear a field's error as soon as it's corrected
        on(form, 'input', function (e) {
            if (e.target && e.target.name) fieldError(e.target.name, '');
            setStatus('');
        });

        // Warm up the checkout script on first interaction, not on page load
        on(form, 'focusin', function () { loadRazorpay().catch(function () {}); }, { once: true });

        // ── Checkout ───────────────────────────────────────────────────────
        function verify(resp, values) {
            showState('verifying');
            lastPayment = {
                email: values.email,
                first: values.name.split(' ')[0],
                paymentId: resp.razorpay_payment_id
            };
            setAll(main, 'email', values.email);
            setAll(main, 'first-name', lastPayment.first);
            setAll(main, 'payment-id', resp.razorpay_payment_id);

            api('/verify-payment', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(resp)
            }).then(function (body) {
                if (body.status === 'paid') {
                    track('purchase', {
                        transaction_id: resp.razorpay_payment_id,
                        value: info ? info.price_paise / 100 : undefined,
                        currency: 'INR',
                        items: [{ item_id: cohort, item_name: 'The 19th-Century Game Designer' }]
                    });
                    showState('success');
                } else {
                    showState('pending');
                }
            }).catch(function (err) {
                // Money may well have moved; the webhook will finish enrollment.
                console.error('[seminar] verify failed', err);
                showState('pending');
            });
        }

        on(form, 'submit', function (e) {
            e.preventDefault();
            setStatus('');
            var values = validate();
            if (!values) return;

            if (!API_BASE) {
                setStatus('Online payment is being set up. Please WhatsApp us on +91 6260000646 to reserve your seat.');
                return;
            }

            setBusy(true, 'SECURING YOUR SEAT…');
            track('begin_checkout', { item_id: cohort, utm_source: (attribution.utm || {}).source || 'direct' });

            Promise.all([
                api('/create-order', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        cohort: cohort,
                        name: values.name,
                        email: values.email,
                        phone: values.phone,
                        consent: values.consent,
                        website: values.website,
                        utm: attribution.utm || {},
                        referrer: attribution.referrer || '',
                        landing_path: attribution.landing_path || ''
                    })
                }),
                loadRazorpay()
            ]).then(function (results) {
                var order = results[0];
                var accent = getComputedStyle(document.body).getPropertyValue('--accent-primary').trim() || '#4361ee';
                var rzp = new window.Razorpay({
                    key: order.key_id,
                    order_id: order.order_id,
                    amount: order.amount,
                    currency: order.currency,
                    name: order.name,
                    description: order.description,
                    image: location.origin + '/assets/images/idea_logo_black_svg_1.svg',
                    prefill: order.prefill,
                    notes: { cohort: cohort },
                    theme: { color: accent },
                    retry: { enabled: true, max_count: 3 },
                    handler: function (resp) { verify(resp, values); },
                    modal: {
                        confirm_close: true,
                        ondismiss: function () {
                            setBusy(false);
                            if (!lastPayment) setStatus('Payment not completed. Your details are saved: tap the button to try again.');
                        }
                    }
                });
                rzp.on('payment.failed', function (resp) {
                    var reason = resp && resp.error && resp.error.description;
                    setStatus((reason ? reason + ' ' : '') + 'You can retry with another payment method.');
                });
                rzp.open();
            }).catch(function (err) {
                setBusy(false);
                if (err && err.message === 'razorpay-load') {
                    setStatus('Could not load the payment window. Check your connection and try again.');
                } else if (err && err.public) {
                    setStatus(err.message);
                    if (err.status === 409 && info) api('/seminar-info?cohort=' + encodeURIComponent(cohort)).then(applyInfo).catch(function () {});
                } else {
                    setStatus('Something went wrong. Please try again, or WhatsApp us on +91 6260000646.');
                }
            });
        });

        // ── Calendar download (client-side .ics from the live schedule) ────
        on(main.querySelector('[data-sm-action="calendar"]'), 'click', function () {
            var sessions = (info && info.sessions) || [];
            if (!sessions.length) return;
            function stamp(d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
            function esc(s) { return String(s).replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1'); }
            var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//iIDEA//Seminars//EN'];
            sessions.forEach(function (s) {
                var start = new Date(s.starts_at);
                var end = new Date(start.getTime() + s.duration_minutes * 60000);
                lines.push('BEGIN:VEVENT',
                    'UID:' + (lastPayment ? lastPayment.paymentId : cohort) + '-' + s.position + '@iidea.co.in',
                    'DTSTAMP:' + stamp(new Date()),
                    'DTSTART:' + stamp(start),
                    'DTEND:' + stamp(end),
                    'SUMMARY:' + esc('iIDEA · Lesson ' + s.position + ': ' + s.title),
                    'LOCATION:' + esc('Zoom (personal link in your email)'),
                    'END:VEVENT');
            });
            lines.push('END:VCALENDAR');
            var blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
            var a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = 'iidea-seminar.ics';
            document.body.appendChild(a);
            a.click();
            setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
        });

        // ── CTA tracking + sticky bar ───────────────────────────────────────
        main.querySelectorAll('[data-sm-cta]').forEach(function (el) {
            on(el, 'click', function () { track('sm_cta_click', { position: el.dataset.smCta }); });
        });

        var sticky = main.querySelector('[data-sm="sticky"]');
        var hero = main.querySelector('.sm-hero');
        var register = main.querySelector('#register');
        if (sticky && 'IntersectionObserver' in window) {
            var heroVisible = true, registerVisible = false;
            var update = function () { sticky.classList.toggle('is-hidden', heroVisible || registerVisible); };
            var io = new IntersectionObserver(function (entries) {
                entries.forEach(function (en) {
                    if (en.target === hero) heroVisible = en.intersectionRatio > 0.35;
                    if (en.target === register) registerVisible = en.isIntersecting;
                });
                update();
            }, { threshold: [0, 0.35] });
            if (hero) io.observe(hero);
            if (register) io.observe(register);
            update();
            cleanups.push(function () { io.disconnect(); });
        }

        // ── Land on the booking flow ────────────────────────────────────────
        // Every arrival (social link, ad, WhatsApp share, typed URL or the
        // site menu) opens at "Reserve Your Seat": booking is the page's job,
        // and the hero/lessons stay one scroll up for anyone who wants context.
        // A deep link to another section (e.g. #lessons) lands there instead.
        // Phones target the form card itself so the fields are on screen
        // without a scroll; desktops show the summary + form side by side.
        var isPhone = window.matchMedia('(max-width: 900px)').matches;
        var deepLink = null;
        if (location.hash && location.hash !== '#register') {
            try { deepLink = main.querySelector(location.hash); } catch (e) { /* not a selector */ }
        }
        var booking = !deepLink;
        var target = deepLink || main.querySelector(isPhone ? '.sm-form-card' : '.sm-register-grid') || register;
        if (target) {
            var userMoved = false;
            var markMoved = function () { userMoved = true; };
            var align = function () {
                if (userMoved) return;
                target.scrollIntoView({ block: 'start', behavior: 'instant' });
                if (window.ScrollTrigger) ScrollTrigger.refresh();
            };

            ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (t) {
                on(window, t, markMoved, { passive: true, once: true });
            });

            // Runs before the body fade-in finishes, so the visitor never sees
            // the jump. Barba's leave() resets scroll to 0 first, hence the
            // frame delay. Re-align once fonts and images settle (they shift
            // the section's offset) unless the visitor has started scrolling.
            requestAnimationFrame(function () { requestAnimationFrame(align); });
            if (document.fonts && document.fonts.ready) document.fonts.ready.then(align);
            if (document.readyState !== 'complete') on(window, 'load', align, { once: true });
            var settle = setTimeout(align, 900);
            cleanups.push(function () { clearTimeout(settle); });

            // Desktop: put the cursor in the first field. Not on phones, where
            // focusing would pop the keyboard over the form on arrival.
            if (booking && !isPhone && window.matchMedia('(pointer: fine)').matches && form) {
                setTimeout(function () {
                    if (!userMoved && form.elements.name && !form.elements.name.value) {
                        form.elements.name.focus({ preventScroll: true });
                    }
                }, 950);
            }

            if (booking) track('sm_land_on_booking', { device: isPhone ? 'phone' : 'desktop', utm_source: (attribution.utm || {}).source || 'direct' });
        }

        // ── Motion (house language; content is visible without GSAP) ───────
        if (window.gsap) {
            gsap.fromTo(main.querySelectorAll('.sm-hero-anim'),
                { y: 36, opacity: 0 },
                { y: 0, opacity: 1, duration: 0.8, stagger: 0.09, ease: 'expo.out', delay: 0.1 });

            if (window.ScrollTrigger) {
                gsap.registerPlugin(ScrollTrigger);
                main.querySelectorAll('[data-sm-reveal]').forEach(function (el) {
                    gsap.fromTo(el, { y: 40, opacity: 0 }, {
                        y: 0, opacity: 1, duration: 0.8, ease: 'power3.out',
                        scrollTrigger: { trigger: el, start: 'top 90%', once: true }
                    });
                });
            }
        }

        if (!window.__cleanupRegistry) window.__cleanupRegistry = [];
        window.__cleanupRegistry.push(function () {
            cleanups.forEach(function (fn) { try { fn(); } catch (e) { /* ignore */ } });
            cleanups = [];
        });
    }

    window.initSeminarPage = initSeminarPage;
})();
