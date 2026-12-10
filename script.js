// ----- Restaurant settings -----
// Opening hours by weekday (0 = Sunday). Keep in sync with the hours table in index.html.
const OPENING_HOURS = {
  0: ['11:00', '21:00'],
  1: null, // closed Mondays
  2: ['17:00', '22:00'],
  3: ['17:00', '22:00'],
  4: ['17:00', '22:00'],
  5: ['17:00', '23:00'],
  6: ['17:00', '23:00'],
};

// ----- Translations -----
// English is the default: it is written in index.html and in DEFAULT_MESSAGES
// below, and mirrored in locales/en/*.json, which is the source for translators.
// Any other language is loaded from locales/<code>/*.json. Text that has no
// translation stays in English.
//
// To try a language, open the site with ?lang=<code> (for example ?lang=es).
// To offer it in the header language menu, add its code to LANGUAGES.
const DEFAULT_LANGUAGE = 'en';
const LANGUAGES = ['en', 'kn'];
const LOCALE_FILES = ['common', 'menu', 'messages'];
const RTL_LANGUAGES = ['ar', 'fa', 'he', 'ur'];

// Text produced by this script. Keep in sync with locales/en/messages.json.
const DEFAULT_MESSAGES = {
  status: {
    open_until: 'Open now · until {time}',
    opens_today: 'Closed now · opens today at {time}',
    opens_tomorrow: 'Closed now · opens tomorrow at {time}',
    opens_on_day: 'Closed now · opens {day} at {time}',
    closed: 'Closed',
  },
  form: {
    closed_day: "Sorry, we're closed on Mondays. Please pick another day.",
    outside_hours: "On that day we're open from {open} to {close}.",
    incomplete: 'Please fill in your name, a valid email, and a date and time.',
    confirmation_one: "Thanks, {name}! We've noted your request for 1 guest on {when}.",
    confirmation_other: "Thanks, {name}! We've noted your request for {count} guests on {when}.",
  },
};

let currentLanguage = DEFAULT_LANGUAGE;
let dateLocale; // undefined = the visitor's own locale, used for the English site
const translations = { messages: DEFAULT_MESSAGES };

const lookup = (object, path) =>
  path.split('.').reduce((value, part) => (value == null ? undefined : value[part]), object);

// t('nav.about') reads common.json; t('menu:tabs.mains') reads menu.json.
// {placeholders} are filled from `values`. Returns null when there is no text.
function t(key, values = {}) {
  const [file, path] = key.includes(':') ? key.split(':') : ['common', key];
  let text = lookup(translations[file], path);
  if (typeof text !== 'string' && file === 'messages') text = lookup(DEFAULT_MESSAGES, path);
  if (typeof text !== 'string') return null;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in values ? values[name] : match));
}

// Picks the wording for a count ("1 guest" / "2 guests") using the language's plural rules
function tPlural(key, count, values = {}) {
  let category = 'other';
  try {
    category = new Intl.PluralRules(currentLanguage).select(count);
  } catch {
    // Unknown language code: fall back to the general form
  }
  const allValues = { ...values, count };
  const exact = lookup(translations.messages, `${key.split(':')[1]}_${category}`);
  return typeof exact === 'string' ? t(`${key}_${category}`, allValues) : t(`${key}_other`, allValues);
}

function chooseLanguage() {
  const fromUrl = new URLSearchParams(window.location.search).get('lang');
  let saved = null;
  try {
    saved = localStorage.getItem('language');
  } catch {
    // Storage can be unavailable (private mode, local files)
  }
  const fromBrowser = (navigator.languages || [])
    .map((code) => code.split('-')[0])
    .find((code) => LANGUAGES.includes(code));

  const choice = fromUrl || saved || fromBrowser || DEFAULT_LANGUAGE;
  return /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(choice) ? choice : DEFAULT_LANGUAGE;
}

function applyTranslations() {
  document.querySelectorAll('[data-i18n]').forEach((element) => {
    const text = t(element.dataset.i18n);
    if (text !== null) element.textContent = text;
  });

  ['aria-label', 'placeholder', 'content'].forEach((attribute) => {
    document.querySelectorAll(`[data-i18n-${attribute}]`).forEach((element) => {
      const text = t(element.getAttribute(`data-i18n-${attribute}`));
      if (text !== null) element.setAttribute(attribute, text);
    });
  });
}

async function loadLanguage(language) {
  if (language === DEFAULT_LANGUAGE) return;

  const loaded = await Promise.all(
    LOCALE_FILES.map(async (file) => {
      try {
        const response = await fetch(`locales/${language}/${file}.json`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return [file, await response.json()];
      } catch (error) {
        console.warn(`No "${language}" translation for ${file}.json, showing English instead.`, error);
        return null;
      }
    })
  );

  const found = loaded.filter(Boolean);
  if (found.length === 0) return;

  found.forEach(([file, data]) => {
    translations[file] = data;
  });

  currentLanguage = language;
  try {
    dateLocale = Intl.DateTimeFormat.supportedLocalesOf(language)[0];
  } catch {
    dateLocale = undefined;
  }

  document.documentElement.lang = language;
  document.documentElement.dir = RTL_LANGUAGES.includes(language.split('-')[0]) ? 'rtl' : 'ltr';
  applyTranslations();
}

// Header language menu: shown once there is more than one language to choose from
function setUpLanguageMenu() {
  const codes = [...new Set([...LANGUAGES, currentLanguage])];
  if (codes.length < 2) return;

  const select = document.getElementById('language-select');
  codes.forEach((code) => {
    let label = code;
    try {
      label = new Intl.DisplayNames([code], { type: 'language' }).of(code) || code;
    } catch {
      // Keep the bare code as the label
    }
    select.add(new Option(label, code, false, code === currentLanguage));
  });

  select.addEventListener('change', () => {
    try {
      localStorage.setItem('language', select.value);
    } catch {
      // The choice still applies through the URL below
    }
    const url = new URL(window.location.href);
    url.searchParams.set('lang', select.value);
    window.location.href = url.href;
  });

  document.querySelector('.lang-switch').hidden = false;
}

// ----- Helpers -----
const pad = (number) => String(number).padStart(2, '0');

const toISODate = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const formatTime = (time) =>
  new Date(`2000-01-01T${time}`).toLocaleTimeString(dateLocale, { hour: 'numeric', minute: '2-digit' });

// 1 January 2023 was a Sunday, so adding the weekday number gives that weekday
const dayName = (weekday) =>
  new Date(2023, 0, 1 + weekday).toLocaleDateString(dateLocale, { weekday: 'long' });

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ----- Mobile navigation -----
const navToggle = document.querySelector('.nav-toggle');
const siteNav = document.getElementById('site-nav');

navToggle.addEventListener('click', () => {
  const isOpen = siteNav.classList.toggle('open');
  navToggle.setAttribute('aria-expanded', String(isOpen));
});

// Close the mobile menu after choosing a link
siteNav.addEventListener('click', (event) => {
  if (event.target.closest('a')) {
    siteNav.classList.remove('open');
    navToggle.setAttribute('aria-expanded', 'false');
  }
});

// ----- Menu tabs -----
const tabs = document.querySelectorAll('.tab');
const panels = document.querySelectorAll('.menu-panel');

tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    tabs.forEach((other) => {
      const isActive = other === tab;
      other.classList.toggle('active', isActive);
      other.setAttribute('aria-selected', String(isActive));
    });
    panels.forEach((panel) => {
      panel.hidden = panel.id !== tab.dataset.target;
    });
  });
});

// ----- "Open now" status -----
// Uses the visitor's clock, which is fine for a local restaurant.
function openStatus(now = new Date()) {
  const today = now.getDay();
  const current = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const todayHours = OPENING_HOURS[today];

  if (todayHours && current >= todayHours[0] && current < todayHours[1]) {
    return { open: true, text: t('messages:status.open_until', { time: formatTime(todayHours[1]) }) };
  }

  // Otherwise find the next time the doors open
  for (let offset = 0; offset <= 7; offset++) {
    const day = (today + offset) % 7;
    const hours = OPENING_HOURS[day];
    if (!hours) continue;
    if (offset === 0 && current >= hours[0]) continue; // already closed for today

    const time = formatTime(hours[0]);
    if (offset === 0) return { open: false, text: t('messages:status.opens_today', { time }) };
    if (offset === 1) return { open: false, text: t('messages:status.opens_tomorrow', { time }) };
    return { open: false, text: t('messages:status.opens_on_day', { day: dayName(day), time }) };
  }

  return { open: false, text: t('messages:status.closed') };
}

function showOpenStatus() {
  const status = openStatus();

  document.querySelectorAll('[data-open-status]').forEach((element) => {
    element.querySelector('.status-text').textContent = status.text;
    element.classList.toggle('open', status.open);
    element.hidden = false;
  });

  // Highlight today's row in the hours table
  const today = String(new Date().getDay());
  document.querySelectorAll('.hours tr[data-days]').forEach((row) => {
    row.classList.toggle('today', row.dataset.days.split(',').includes(today));
  });
}

showOpenStatus();
setInterval(showOpenStatus, 60 * 1000);

// ----- Reservation form -----
const form = document.getElementById('reserve-form');
const message = document.getElementById('form-message');
const dateInput = document.getElementById('date');
const timeInput = document.getElementById('time');

// Don't allow booking dates in the past
dateInput.min = toISODate(new Date());

// Flag dates and times that fall outside opening hours
function checkOpeningHours() {
  dateInput.setCustomValidity('');
  timeInput.setCustomValidity('');
  if (!dateInput.value) return;

  const hours = OPENING_HOURS[new Date(`${dateInput.value}T00:00`).getDay()];
  if (!hours) {
    dateInput.setCustomValidity(t('messages:form.closed_day'));
  } else if (timeInput.value && (timeInput.value < hours[0] || timeInput.value > hours[1])) {
    timeInput.setCustomValidity(
      t('messages:form.outside_hours', { open: formatTime(hours[0]), close: formatTime(hours[1]) })
    );
  }
}

dateInput.addEventListener('change', checkOpeningHours);
timeInput.addEventListener('change', checkOpeningHours);

form.addEventListener('submit', (event) => {
  event.preventDefault();
  checkOpeningHours();

  if (!form.checkValidity()) {
    const hoursProblem = [dateInput, timeInput].find((input) => input.validity.customError);
    message.textContent = hoursProblem ? hoursProblem.validationMessage : t('messages:form.incomplete');
    message.className = 'form-message error';
    form.reportValidity();
    return;
  }

  const data = new FormData(form);
  const name = data.get('name').trim();
  const guests = Number(data.get('guests'));
  const date = new Date(`${data.get('date')}T${data.get('time')}`);

  const when = date.toLocaleString(dateLocale, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  // NOTE: This is a front-end demo — nothing is sent anywhere yet.
  // Connect this to your booking system or a form backend to receive requests.
  message.textContent = tPlural('messages:form.confirmation', guests, { name, when });
  message.className = 'form-message success';
  form.reset();
});

// "Book a Friday" style links pre-fill the form with the next matching date
document.querySelectorAll('[data-book-day]').forEach((link) => {
  link.addEventListener('click', () => {
    const date = new Date();
    const daysAhead = (Number(link.dataset.bookDay) - date.getDay() + 7) % 7;
    date.setDate(date.getDate() + daysAhead);
    dateInput.value = toISODate(date);
    checkOpeningHours();
  });
});

// ----- Hero embers -----
// Small glowing sparks that drift up through the hero. Skipped for visitors
// who prefer reduced motion, and paused while the hero is off screen.
const emberCanvas = document.getElementById('embers');

if (emberCanvas && !prefersReducedMotion) {
  const ctx = emberCanvas.getContext('2d');
  let width = 0;
  let height = 0;
  let embers = [];
  let frameId = null;

  const createEmber = (anywhere) => ({
    x: Math.random() * width,
    y: anywhere ? Math.random() * height : height + 10,
    size: 1 + Math.random() * 2.2,
    speed: 0.25 + Math.random() * 0.7,
    drift: (Math.random() - 0.5) * 0.4,
    phase: Math.random() * Math.PI * 2,
    hue: 18 + Math.random() * 26,
  });

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = emberCanvas.clientWidth;
    height = emberCanvas.clientHeight;
    emberCanvas.width = width * ratio;
    emberCanvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    embers = Array.from({ length: Math.round(Math.min(70, width / 18)) }, () => createEmber(true));
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';

    embers.forEach((ember, index) => {
      ember.y -= ember.speed;
      ember.phase += 0.02;
      ember.x += ember.drift + Math.sin(ember.phase) * 0.3;

      if (ember.y < -10 || ember.x < -10 || ember.x > width + 10) {
        embers[index] = createEmber(false);
        return;
      }

      // Brightest near the bottom, flickering and fading as they rise
      const alpha = Math.max(0, ember.y / height) * (0.55 + 0.45 * Math.sin(ember.phase * 3));
      const glow = ember.size * 4;
      const gradient = ctx.createRadialGradient(ember.x, ember.y, 0, ember.x, ember.y, glow);
      gradient.addColorStop(0, `hsla(${ember.hue}, 100%, 65%, ${alpha})`);
      gradient.addColorStop(1, `hsla(${ember.hue}, 100%, 50%, 0)`);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(ember.x, ember.y, glow, 0, Math.PI * 2);
      ctx.fill();
    });

    frameId = requestAnimationFrame(draw);
  }

  const start = () => {
    if (frameId === null) frameId = requestAnimationFrame(draw);
  };

  const stop = () => {
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
  };

  resize();
  window.addEventListener('resize', resize);

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => (entry.isIntersecting ? start() : stop())).observe(emberCanvas);
  } else {
    start();
  }
}

// ----- Reveal sections on scroll -----
if (!prefersReducedMotion && 'IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.1 }
  );

  document
    .querySelectorAll('.section-heading, .about-grid > *, .tabs, .event-card, .card, .faq-list, .reserve-grid > *')
    .forEach((element) => {
      element.classList.add('reveal');
      revealObserver.observe(element);
    });
}

// ----- Back to top button -----
const toTop = document.querySelector('.to-top');
const toggleToTop = () => toTop.classList.toggle('show', window.scrollY > 600);

window.addEventListener('scroll', toggleToTop, { passive: true });
toggleToTop();

// ----- Footer year -----
document.getElementById('year').textContent = new Date().getFullYear();

// ----- Load the visitor's language -----
// Runs last: once a translation has loaded, refresh the text this script produced.
loadLanguage(chooseLanguage()).then(() => {
  showOpenStatus();
  setUpLanguageMenu();
});
