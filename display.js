'use strict';

// Réglages d'accessibilité et du mode secret. Ils restent dans ce navigateur, à part des comptes et des sauvegardes.
// Ce fichier est chargé avant le style : la page s'affiche tout de suite avec les bons réglages.
//
// Chaque réglage devient un attribut de <html> (data-theme, data-font…) que style.css utilise.

const Display = (() => {
  const KEY = 'cpts:accessibilite';
  // Le premier choix de chaque liste est celui par défaut.
  const CHOICES = {
    theme: ['light', 'dark', 'auto'],
    colors: ['normal', 'redgreen', 'blueyellow', 'gray'],
    contrast: ['off', 'on'],
    size: ['100', '115', '130', '150'],
    font: ['urbanist', 'system', 'large', 'serif', 'mono'],
    bold: ['off', 'on'],
    spacing: ['off', 'on'],
    // Mode secret (voir secret.js)
    secret: ['off', 'on'],
    secretAuto: ['never', 'open', 'leave'],
    mailStyle: ['ends', 'start', 'all', 'none'],
    mailCount: ['1', '2', '3', '4'],
    domain: ['off', 'on'],
    userStyle: ['start', 'ends', 'all', 'none'],
    userCount: ['3', '1', '2', '4', '5'],
    labels: ['off', 'on'],
    notes: ['on', 'off'],
    sign: ['dots', 'bullets', 'stars'],
    peek: ['off', 'on'],
    // Minutes sans activité avant que le coffre se referme
    lock: ['5', '1', '15', '60'],
  };
  // Largeurs où la mise en page change, en rem : un texte plus gros la fait changer plus tôt.
  const WIDTHS = { 'w-medium': 78, 'w-compact': 62, 'w-phone': 46, 'w-tiny': 21 };

  const root = document.documentElement;
  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  const listeners = [];
  let settings = {};

  function load() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
    } catch { /* stockage indisponible ou illisible : réglages par défaut */ }
    settings = Object.fromEntries(Object.entries(CHOICES).map(([key, values]) =>
      [key, values.includes(saved[key]) ? saved[key] : values[0]]));
    apply();
  }

  function apply() {
    Object.assign(root.dataset, settings);
    if (settings.theme === 'auto') root.dataset.theme = systemDark.matches ? 'dark' : 'light';
    root.style.fontSize = `${settings.size}%`;
    fit();
    listeners.forEach((listener) => listener());
  }

  function fit() {
    const rem = parseFloat(getComputedStyle(root).fontSize);
    for (const [name, width] of Object.entries(WIDTHS)) {
      root.classList.toggle(name, matchMedia(`(max-width: ${width * rem}px)`).matches);
    }
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* le réglage vaut jusqu'à la fermeture */ }
    apply();
  }

  function set(key, value) {
    settings[key] = value;
    save();
  }

  function reset(keys) {
    for (const key of keys) [settings[key]] = CHOICES[key];
    save();
  }

  systemDark.addEventListener('change', apply);
  window.addEventListener('resize', fit);
  load();
  if (settings.secretAuto !== 'never') set('secret', 'on');

  return { KEY, get: (key) => settings[key], set, reset, load, onChange: (listener) => listeners.push(listener) };
})();
