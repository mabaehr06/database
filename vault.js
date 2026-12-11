'use strict';

// Coffre des mots de passe, avec le chiffrement fourni par le navigateur (Web Crypto).
//
// - Une clé tirée au hasard chiffre chaque mot de passe (AES-GCM 256 bits).
// - Cette clé est elle-même chiffrée avec une clé tirée du mot de passe principal (PBKDF2).
//   Changer le mot de passe principal ne touche donc pas aux mots de passe enregistrés.
// - Le mot de passe principal n'est enregistré nulle part. Coffre ouvert, seule la clé est en mémoire :
//   recharger la page ou fermer l'onglet la fait disparaître.
//
// Store.state.vault = { salt, iterations, key }, le tout en base64. Voir store.js pour les comptes.

const Vault = (() => {
  const ITERATIONS = 1000000;
  const MIN_LENGTH = 12;
  const IV_LENGTH = 12;
  const BLOCK = 64;

  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const subtle = globalThis.crypto?.subtle;
  const listeners = [];
  let dataKey = null;
  let openedFor = '';

  const toText = (bytes) => btoa(String.fromCharCode(...bytes));
  const toBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  const random = (length) => crypto.getRandomValues(new Uint8Array(length));

  const exists = () => Boolean(Store.state.vault);
  // Une sauvegarde restaurée peut apporter un autre coffre : la clé en mémoire ne vaut que pour le sien.
  const isOpen = () => dataKey !== null && openedFor === Store.state.vault?.key;

  async function seal(key, bytes) {
    const iv = random(IV_LENGTH);
    const sealed = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
    return toText([...iv, ...sealed]);
  }

  async function unseal(key, text) {
    const bytes = toBytes(text);
    return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, IV_LENGTH) }, key, bytes.slice(IV_LENGTH)));
  }

  async function masterKey(password, salt, iterations) {
    const base = await subtle.importKey('raw', encoder.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  // Rend la clé du coffre, ou null si le mot de passe principal n'est pas le bon.
  async function readKey(password) {
    const { salt, iterations, key } = Store.state.vault;
    const master = await masterKey(password, toBytes(salt), iterations);
    try {
      return { raw: await unseal(master, key), key };
    } catch {
      return null;
    }
  }

  async function hold(raw, sealedKey) {
    dataKey = await subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
    openedFor = sealedKey;
    raw.fill(0);
  }

  async function protect(raw, password) {
    const salt = random(16);
    const key = await seal(await masterKey(password, salt, ITERATIONS), raw);
    await hold(raw, key);
    Store.setVault({ salt: toText(salt), iterations: ITERATIONS, key });
    notify();
  }

  const create = (password) => protect(random(32), password);

  async function unlock(password) {
    const found = await readKey(password);
    if (!found) return false;
    await hold(found.raw, found.key);
    notify();
    return true;
  }

  async function change(password, next) {
    const found = await readKey(password);
    if (!found) return false;
    await protect(found.raw, next);
    return true;
  }

  function lock() {
    dataKey = null;
    openedFor = '';
    notify();
  }

  // Le texte est complété par des espaces : la taille enregistrée ne doit pas trahir la longueur du mot de passe.
  async function encrypt(password) {
    if (!isOpen()) throw new Error('locked');
    const text = encoder.encode(JSON.stringify(password));
    const padded = new Uint8Array(Math.ceil(text.length / BLOCK) * BLOCK).fill(32);
    padded.set(text);
    return seal(dataKey, padded);
  }

  async function decrypt(secret) {
    if (!isOpen()) throw new Error('locked');
    return JSON.parse(decoder.decode(await unseal(dataKey, secret)));
  }

  // 16 caractères sans ceux qui se confondent (0 et O, 1, l et I) : assez long, et accepté presque partout.
  function generate() {
    const groups = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '-_.!*'];
    const all = groups.join('');
    const limit = 256 - (256 % all.length);
    for (;;) {
      const letters = [...random(64)].filter((n) => n < limit).slice(0, 16).map((n) => all[n % all.length]);
      if (letters.length === 16 && groups.every((group) => letters.some((c) => group.includes(c)))) return letters.join('');
    }
  }

  function notify() {
    listeners.forEach((listener) => listener());
  }

  return {
    MIN_LENGTH, available: Boolean(subtle), exists, isOpen,
    create, unlock, change, lock, encrypt, decrypt, generate,
    onChange: (listener) => listeners.push(listener),
  };
})();
