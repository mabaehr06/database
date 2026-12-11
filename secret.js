'use strict';

// Mode secret : raccourcit ce qui s'affiche, jamais ce qui est enregistré.
// Les réglages (combien de lettres, quel signe…) sont dans display.js.

const Secret = (() => {
  const SIGNS = { dots: '...', bullets: '•••', stars: '***' };
  const sign = () => SIGNS[Display.get('sign')];

  // Il manque toujours au moins une lettre : un texte très court ne doit pas ressortir en entier.
  function shorten(text, style, count) {
    const letters = [...text];
    if (!letters.length || style === 'none') return text;
    if (style === 'all') return sign();
    const start = letters.slice(0, Math.min(count, letters.length - 1)).join('');
    if (style === 'start') return start + sign();
    const each = Math.min(count, Math.floor((letters.length - 1) / 2));
    return each ? letters.slice(0, each).join('') + sign() + letters.slice(-each).join('') : start + sign();
  }

  const local = (text) => shorten(text, Display.get('mailStyle'), Number(Display.get('mailCount')));
  const domain = (text) => (text && Display.get('domain') === 'on' ? sign() : text);

  function address(text) {
    const at = text.lastIndexOf('@');
    return at === -1 ? local(text) : `${local(text.slice(0, at))}@${domain(text.slice(at + 1))}`;
  }

  const masks = {
    local,
    domain,
    address,
    username: (text) => shorten(text, Display.get('userStyle'), Number(Display.get('userCount'))),
    label: (text) => (text && Display.get('labels') === 'on' ? sign() : text),
    note: (text) => (text && Display.get('notes') === 'on' ? sign() : text),
  };

  const isOn = () => Display.get('secret') === 'on';
  const whenOn = Object.fromEntries(Object.entries(masks).map(([kind, mask]) => [kind, (text) => (isOn() ? mask(text) : text)]));

  // Secret.username(x) suit le mode secret ; Secret.masks.username(x) raccourcit toujours (pour l'aperçu).
  return { ...whenOn, masks, isOn };
})();
