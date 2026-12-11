'use strict';

// Toutes les données vivent dans le localStorage du navigateur.
//
// {
//   emails:    [{ id, address, label, color }],
//   platforms: [{ id, name, category }],  (category vide : celle du catalogue)
//   links:     { [platformId]: { [emailId]: { status, accounts: [{ username, note, secret }] } } },
//   vault:     { salt, iterations, key } ou null,
//   lastBackup, changedSinceBackup
// }
//
// secret est le mot de passe du compte, chiffré par vault.js (vide s'il n'y en a pas).
// status vaut 'yes' (compte), 'no' (pas de compte) ou 'unknown' (à vérifier).

const Store = (() => {
  const KEY = 'cpts:v1';
  const COLORS = 10;
  const STATUSES = ['yes', 'no', 'unknown'];
  const EMAIL_PATTERN = /[^\s@<>()[\],;:"']+@[^\s@<>()[\],;:"']+\.[^\s@<>()[\],;:"'.]+/g;

  let state = empty();
  const listeners = [];

  function empty() {
    return {
      version: 1,
      emails: [],
      platforms: [],
      links: Object.create(null),
      vault: null,
      lastBackup: null,
      changedSinceBackup: false,
    };
  }

  const text = (value, max = 200) => (typeof value === 'string' ? value.slice(0, max) : '');
  const sealed = (value) => (typeof value === 'string' && /^[A-Za-z0-9+/]{40,8000}={0,2}$/.test(value) ? value : '');
  const isFilled = (account) => Boolean(account.username || account.note || account.secret);
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function slug(name) {
    const ascii = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    return ascii.replace(/\+/g, ' plus').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  }

  function cleanVault(raw) {
    const salt = typeof raw?.salt === 'string' && /^[A-Za-z0-9+/]{22}==$/.test(raw.salt) ? raw.salt : '';
    const key = sealed(raw?.key);
    const iterations = Number.isInteger(raw?.iterations) && raw.iterations >= 100000 && raw.iterations <= 10000000 ? raw.iterations : 0;
    return salt && key && iterations ? { salt, iterations, key } : null;
  }

  // Reconstruit un état propre à partir de n'importe quel JSON (stockage ou fichier importé).
  function normalise(raw) {
    if (!raw || !Array.isArray(raw.emails) || !Array.isArray(raw.platforms)) {
      throw new Error('format');
    }
    const clean = empty();
    clean.vault = cleanVault(raw.vault);
    const emailIds = new Set();
    for (const email of raw.emails) {
      const id = text(email?.id, 60);
      const address = text(email?.address).trim();
      if (!id || !address || emailIds.has(id)) continue;
      emailIds.add(id);
      const color = Number.isInteger(email.color) ? Math.abs(email.color) % COLORS : clean.emails.length % COLORS;
      clean.emails.push({ id, address, label: text(email.label, 60), color });
    }
    const platformIds = new Set();
    for (const platform of raw.platforms) {
      const id = text(platform?.id, 200);
      const name = text(platform?.name).trim();
      if (!id || !name || platformIds.has(id)) continue;
      platformIds.add(id);
      clean.platforms.push({ id, name, category: text(platform.category, 60) });
    }
    sortPlatforms(clean);
    for (const platformId of platformIds) {
      const source = raw.links && Object.hasOwn(raw.links, platformId) ? raw.links[platformId] : null;
      if (!source || typeof source !== 'object') continue;
      const row = Object.create(null);
      for (const emailId of emailIds) {
        const link = Object.hasOwn(source, emailId) ? source[emailId] : null;
        if (!link || !STATUSES.includes(link.status)) continue;
        const accounts = (Array.isArray(link.accounts) ? link.accounts : [])
          // Sans coffre, un mot de passe chiffré est illisible pour toujours.
          .map((a) => ({ username: text(a?.username), note: text(a?.note, 500), secret: clean.vault ? sealed(a?.secret) : '' }))
          .filter(isFilled);
        row[emailId] = { status: link.status, accounts };
      }
      clean.links[platformId] = row;
    }
    clean.lastBackup = Number.isNaN(Date.parse(raw.lastBackup)) ? null : raw.lastBackup;
    clean.changedSinceBackup = Boolean(raw.changedSinceBackup);
    return clean;
  }

  function sortPlatforms(target) {
    target.platforms.sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
  }

  function load() {
    let saved = null;
    try {
      saved = localStorage.getItem(KEY);
      state = saved ? normalise(JSON.parse(saved)) : empty();
    } catch {
      // Données illisibles : on les met de côté plutôt que de les écraser.
      if (saved) {
        try { localStorage.setItem(`${KEY}:illisible`, saved); } catch { /* stockage indisponible */ }
      }
      state = empty();
    }
  }

  function save() {
    let ok = true;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      ok = false;
    }
    listeners.forEach((listener) => listener(ok));
  }

  function changed() {
    state.changedSinceBackup = true;
    save();
  }

  // --- Lecture ---

  const email = (id) => state.emails.find((e) => e.id === id);
  const platform = (id) => state.platforms.find((p) => p.id === id);
  const findAddress = (address) =>
    state.emails.find((e) => e.address.toLowerCase() === address.trim().toLowerCase());

  function findPlatform(name) {
    const wanted = slug(name) || name.trim();
    return state.platforms.find((p) => (slug(p.name) || p.name) === wanted);
  }

  function link(platformId, emailId) {
    return state.links[platformId]?.[emailId] ?? { status: 'unknown', accounts: [] };
  }

  // Un « oui » sans pseudo renseigné compte quand même pour un compte.
  function countAccounts(entry) {
    if (entry.status !== 'yes') return 0;
    return Math.max(1, entry.accounts.filter(isFilled).length);
  }

  function tally(pairs) {
    const total = { accounts: 0, yes: 0, no: 0, unknown: 0 };
    for (const [platformId, emailId] of pairs) {
      const entry = link(platformId, emailId);
      total.accounts += countAccounts(entry);
      total[entry.status] += 1;
    }
    return total;
  }

  const platformTally = (id) => tally(state.emails.map((e) => [id, e.id]));
  const emailTally = (id) => tally(state.platforms.map((p) => [p.id, id]));
  const fullTally = () => tally(state.platforms.flatMap((p) => state.emails.map((e) => [p.id, e.id])));

  const fold = (value) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  // Un résultat par compte, et un par case à vérifier ou sans compte.
  // Tous les mots doivent se retrouver dans la plateforme, l'adresse, le pseudo ou la note.
  function search(query) {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const results = [];
    for (const p of state.platforms) {
      for (const e of state.emails) {
        const { status, accounts } = link(p.id, e.id);
        const found = status === 'yes' && accounts.length ? accounts : [{ username: '', note: '', secret: '' }];
        for (const [index, account] of found.entries()) {
          const haystack = fold([p.name, e.address, e.label, account.username, account.note].join('\n'));
          if (words.every((word) => haystack.includes(word))) {
            results.push({ platform: p, email: e, status, account, index });
          }
        }
      }
    }
    return results;
  }

  // --- Adresses et plateformes ---

  function extractEmails(input) {
    const found = new Map();
    for (const match of input.match(EMAIL_PATTERN) ?? []) {
      if (!found.has(match.toLowerCase())) found.set(match.toLowerCase(), match);
    }
    return [...found.values()];
  }

  function insertEmail(address) {
    const used = state.emails.map((e) => e.color);
    const free = [...Array(COLORS).keys()].find((c) => !used.includes(c));
    const created = {
      id: newId(),
      address: address.trim(),
      label: '',
      color: free ?? state.emails.length % COLORS,
    };
    state.emails.push(created);
    return created;
  }

  function addEmails(addresses) {
    addresses.filter((a) => !findAddress(a)).forEach(insertEmail);
    changed();
  }

  function updateEmail(id, values) {
    Object.assign(email(id), values);
    changed();
  }

  function removeEmail(id) {
    state.emails = state.emails.filter((e) => e.id !== id);
    Object.values(state.links).forEach((row) => delete row[id]);
    changed();
  }

  function addPlatforms(names) {
    const added = [];
    for (const name of names) {
      if (findPlatform(name)) continue;
      // Une plateforme renommée garde son ancien id, qui peut donc être déjà pris.
      const base = slug(name);
      const id = base && !platform(base) ? base : newId();
      state.platforms.push({ id, name: name.trim(), category: '' });
      added.push(id);
    }
    sortPlatforms(state);
    changed();
    return added;
  }

  function updatePlatform(id, values) {
    Object.assign(platform(id), values);
    sortPlatforms(state);
    changed();
  }

  function removePlatform(id) {
    state.platforms = state.platforms.filter((p) => p.id !== id);
    delete state.links[id];
    changed();
  }

  // --- Comptes ---

  function setLink(platformId, emailId, status, accounts) {
    state.links[platformId] ??= Object.create(null);
    state.links[platformId][emailId] = {
      status,
      accounts: accounts
        .map((a) => ({ username: a.username.trim(), note: a.note.trim(), secret: a.secret }))
        .filter(isFilled),
    };
    changed();
  }

  // Un compte vidé garde sa place : les autres ne doivent pas changer de numéro pendant la saisie.
  function setSecret(platformId, emailId, index, secret) {
    const accounts = link(platformId, emailId).accounts.map((a) => ({ ...a }));
    accounts[index] = { username: '', note: '', ...accounts[index], secret };
    state.links[platformId] ??= Object.create(null);
    state.links[platformId][emailId] = { status: 'yes', accounts };
    changed();
  }

  function setVault(vault) {
    state.vault = vault;
    changed();
  }

  function removeVault() {
    state.vault = null;
    for (const entry of Object.values(state.links).flatMap((row) => Object.values(row))) {
      entry.accounts = entry.accounts.map((a) => ({ ...a, secret: '' })).filter(isFilled);
    }
    changed();
  }

  function markRemainingAsNo(pairs) {
    for (const [platformId, emailId] of pairs) {
      const entry = link(platformId, emailId);
      if (entry.status !== 'unknown') continue;
      state.links[platformId] ??= Object.create(null);
      state.links[platformId][emailId] = { status: 'no', accounts: entry.accounts };
    }
    changed();
  }

  // --- Collage depuis un tableur ---

  const HEADERS = {
    address: /^(e-?)?mails?$|^adresse/,
    status: /^comptes?\b|^account/,
    username: /^user|^pseudo|^nom d.utilisateur|^identifiant/,
    note: /^notes?$|^commentaire/,
  };

  // Seules les colonnes reconnues par leur titre sont lues. Une colonne masquée du tableur
  // (un mot de passe, par exemple) est copiée avec les autres : elle doit être ignorée ici.
  function parseSheet(input) {
    const rows = input.split(/\r?\n/).filter((line) => line.trim()).map((line) => line.split('\t').map((c) => c.trim()));
    if (!rows.length) return { rows: [], error: null };
    const titles = rows[0].map((cell) => fold(cell));
    const columns = {};
    for (const [field, pattern] of Object.entries(HEADERS)) {
      const index = titles.findIndex((title) => pattern.test(title));
      if (index !== -1) columns[field] = index;
    }
    if (columns.address === undefined) return { rows: [], error: 'headers' };

    const parsed = [];
    for (const cells of rows.slice(1)) {
      const [address] = extractEmails(cells[columns.address] ?? '');
      if (!address) continue;
      const cell = (field) => (columns[field] === undefined ? '' : cells[columns[field]] ?? '');
      const username = cell('username');
      const flag = fold(cell('status'));
      let status = 'unknown';
      if (/^(1|oui|yes|true|vrai|x)$/.test(flag) || (username && !flag)) status = 'yes';
      else if (/^(0|non|no|false|faux)$/.test(flag)) status = 'no';
      parsed.push({ address, status, username, note: cell('note') });
    }
    return { rows: parsed, error: parsed.length ? null : 'empty' };
  }

  function importSheet(platformId, rows) {
    for (const row of rows) {
      const target = findAddress(row.address) ?? insertEmail(row.address);
      const entry = link(platformId, target.id);
      const accounts = [...entry.accounts];
      const isNew = !accounts.some((a) => fold(a.username) === fold(row.username));
      if ((row.username || row.note) && isNew) accounts.push({ username: row.username, note: row.note, secret: '' });
      // Une ligne vide ou à 0 ne doit pas effacer un compte déjà noté.
      const status = entry.status === 'yes' || row.status === 'unknown' ? entry.status : row.status;
      state.links[platformId] ??= Object.create(null);
      state.links[platformId][target.id] = { status, accounts };
    }
    changed();
  }

  // --- Sauvegarde ---

  function exportJson() {
    state.lastBackup = new Date().toISOString();
    state.changedSinceBackup = false;
    save();
    return JSON.stringify(state, null, 2);
  }

  function importJson(json) {
    state = normalise(JSON.parse(json));
    state.changedSinceBackup = false;
    save();
  }

  function clear() {
    state = empty();
    save();
  }

  const snapshot = () => JSON.stringify(state);
  function restore(saved) {
    state = normalise(JSON.parse(saved));
    save();
  }

  return {
    KEY, COLORS,
    get state() { return state; },
    onSave: (listener) => listeners.push(listener),
    load, email, platform, findAddress, findPlatform, link, slug, fold,
    platformTally, emailTally, fullTally, search,
    extractEmails, addEmails, updateEmail, removeEmail,
    addPlatforms, updatePlatform, removePlatform,
    setLink, setSecret, setVault, removeVault, markRemainingAsNo, parseSheet, importSheet,
    exportJson, importJson, clear, snapshot, restore,
  };
})();
