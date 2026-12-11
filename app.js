'use strict';

(() => {
  const $ = (id) => document.getElementById(id);
  const main = $('content');
  const searchBox = $('search');
  const toast = $('toast');

  // Met à jour les compteurs de la page affichée sans la redessiner, pour ne pas perdre le champ en cours de saisie.
  let refreshPage = () => {};

  // --- Petits outils ---

  const isNothing = (value) => value === undefined || value === null || value === false;

  // Crée un élément. Les textes passent toujours par des nœuds texte, jamais par innerHTML.
  // Un attribut ou un texte donné sous forme de fonction est recalculé quand un réglage change (voir refreshLive).
  function h(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (typeof value === 'function') live(node, () => setProp(node, key, value()));
      else if (!isNothing(value)) setProp(node, key, value);
    }
    node.append(...children.flat().filter((c) => !isNothing(c)).map((child) => {
      if (typeof child !== 'function') return child;
      const slot = document.createElement('bdi');
      live(slot, () => slot.replaceChildren(...[child()].flat()));
      return slot;
    }));
    return node;
  }

  function setProp(node, key, value) {
    if (key === 'color') {
      node.style.setProperty('--hue', `var(--hue-${value})`);
      node.style.setProperty('--light', `var(--light-${value}, 0)`);
      node.style.setProperty('--vivid', `var(--vivid-${value}, 1)`);
    } else if (key === 'vars') Object.entries(value).forEach(([name, v]) => node.style.setProperty(name, v));
    else if (['value', 'checked', 'text'].includes(key)) node[key] = value;
    else if (isNothing(value)) node.removeAttribute(key);
    else node.setAttribute(key, value === true ? '' : value);
  }

  function live(node, update) {
    node.updates = [...(node.updates ?? []), update];
    node.setAttribute('data-live', '');
    update();
  }

  // Met à jour les textes sans redessiner la page : une saisie en cours n'est pas perdue.
  let pageName = '';
  function refreshLive() {
    document.title = `${typeof pageName === 'function' ? pageName() : pageName} · cpts`;
    for (const node of document.querySelectorAll('[data-live]')) node.updates.forEach((update) => update());
  }

  const plural = (n, one, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
  const go = (hash) => { location.hash = hash; };
  const platformHref = (id, emailId) => `#/plateformes/${encodeURIComponent(id)}${emailId ? `/${emailId}` : ''}`;
  const emailHref = (id) => `#/adresses/${id}`;

  function emailName(email) {
    if (email.label) return email.label;
    const local = email.address.split('@')[0];
    const twins = Store.state.emails.filter((e) => !e.label && e.address.split('@')[0] === local);
    return twins.length > 1 ? email.address : local;
  }

  // --- Mode secret ---
  // Tout ce qui affiche une adresse, un pseudo, un nom court ou une note passe par ici ou par Secret.

  function secretName(email) {
    const name = emailName(email);
    if (email.label) return Secret.label(name);
    return name.includes('@') ? Secret.address(name) : Secret.local(name);
  }

  // Texte caché ou non, à donner à h(). Avec « Montrer au survol », les deux versions sont là et le style choisit.
  function veiled(mask, real) {
    return () => {
      const shown = mask(real);
      if (shown === real || Display.get('peek') === 'off') return shown;
      return [h('bdi', { class: 'mask' }, shown), h('bdi', { class: 'real' }, real)];
    };
  }
  const showAddress = (email) => veiled(Secret.address, email.address);
  const showName = (email) => veiled(() => secretName(email), emailName(email));
  const showUsername = (account) => (account?.username ? veiled(Secret.username, account.username) : 'Oui');

  // Un champ ne montre son vrai contenu que pendant qu'on écrit dedans.
  // Tant qu'il est raccourci, rien de ce qu'il contient n'est enregistré : « Mit... » ne doit jamais remplacer le vrai pseudo.
  function veilField(input, mask, read, write) {
    let isVeiled = false;
    const veil = () => {
      input.value = mask(read());
      isVeiled = input.value !== read();
    };
    const unveil = () => {
      if (isVeiled) input.value = read();
      isVeiled = false;
    };
    live(input, () => { if (isVeiled || document.activeElement !== input) veil(); });
    input.addEventListener('focus', unveil);
    input.addEventListener('blur', veil);
    // Une extension ou un remplissage automatique peut écrire sans passer par « focus ».
    input.addEventListener('input', () => (isVeiled ? unveil() : write(input.value)));
    return input;
  }

  // --- Logos, icônes et catégories ---

  function svg(className, path) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    node.setAttribute('viewBox', '0 0 24 24');
    node.setAttribute('class', className);
    node.setAttribute('aria-hidden', 'true');
    shape.setAttribute('d', path);
    node.append(shape);
    return node;
  }

  const ICONS = {
    back: 'M15 5l-7 7 7 7',
    close: 'M7 7l10 10M17 7L7 17',
    copy: 'M9 9h11v11H9zM5.5 15H4V4h11v1.5',
    plus: 'M12 6v12M6 12h12',
    lock: 'M7 11V8a5 5 0 0 1 10 0v3M6.5 11h11A1.5 1.5 0 0 1 19 12.5v6a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18.5v-6A1.5 1.5 0 0 1 6.5 11zM12 14.5v2',
    eye: 'M3 12s3.3-6 9-6 9 6 9 6-3.3 6-9 6-9-6-9-6zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
    spark: 'M19 9V4.5M19 9h-4.5M19 9a7.5 7.5 0 1 0 .5 5',
    // Catégories (voir catalogue.js)
    gamepad: 'M7 8h10a4.5 4.5 0 0 1 4.4 5.4l-.6 2.8a2.3 2.3 0 0 1-4 1L14.6 15H9.4l-2.2 2.2a2.3 2.3 0 0 1-4-1l-.6-2.8A4.5 4.5 0 0 1 7 8zM8 10.2v3M6.5 11.7h3M15.3 12.5h.01M17.5 10.8h.01',
    dice: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 8.5a.5.5 0 1 0 1 0a.5.5 0 1 0-1 0M11.5 12a.5.5 0 1 0 1 0a.5.5 0 1 0-1 0M15 15.5a.5.5 0 1 0 1 0a.5.5 0 1 0-1 0',
    heart: 'M12 19.5C6 15.5 3.5 12.3 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2c0 3.3-2.5 6.5-8.5 10.5z',
    bubble: 'M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4.5 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
    play: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM10 8.5l5.5 3.5-5.5 3.5z',
    code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14',
    bag: 'M5.5 8h13l1 12h-15zM8.5 8V7a3.5 3.5 0 0 1 7 0v1',
    order: 'M8 19V5M4.5 8.5L8 5l3.5 3.5M16 5v14M12.5 15.5L16 19l3.5-3.5',
    grid: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z',
  };
  const icon = (name) => svg('icon', ICONS[name]);
  const iconButton = (name, label, onclick) =>
    h('button', { type: 'button', class: `icon-button ${name}`, title: label, 'aria-label': label, onclick }, icon(name));

  function initials(name) {
    if (name.length <= 3) return name;
    const words = name.split(/[\s.]+/).filter(Boolean);
    return words.slice(0, 3).map((word) => [...word][0]).join('');
  }

  // Une plateforme renommée garde le logo de son nom d'origine, que l'on retrouve dans son id.
  function logo(name, id = '') {
    const key = [Store.slug(name), id].find((k) => Object.hasOwn(LOGOS, k));
    return h('span', { class: 'logo', 'aria-hidden': 'true' }, key ? svg('mark', LOGOS[key]) : initials(name));
  }

  const CATEGORIES = [...CATALOGUE.map((group) => group.category), 'Autres'];

  const categoryIcon = (category) => CATALOGUE.find((group) => group.category === category)?.icon ?? 'grid';

  function categoryOf(platform) {
    if (CATEGORIES.includes(platform.category)) return platform.category;
    const keys = [Store.slug(platform.name), platform.id];
    return CATALOGUE.find((group) => group.names.some((n) => keys.includes(Store.slug(n))))?.category ?? 'Autres';
  }

  function platformGroups() {
    return CATEGORIES
      .map((category) => ({ category, platforms: Store.state.platforms.filter((p) => categoryOf(p) === category) }))
      .filter((group) => group.platforms.length);
  }
  const orderedPlatforms = () => platformGroups().flatMap((group) => group.platforms);

  const avatar = (email) => h('span', { class: 'avatar', color: email.color, 'aria-hidden': 'true' },
    () => ([...secretName(email)][0].match(/[\p{L}\p{N}]/u)?.[0] ?? '•').toUpperCase());

  // Titre de page, affiché à côté de la recherche.
  function pageHead({ before, title, hint, actions }) {
    return h('div', { class: 'head' },
      before,
      h('div', { class: 'head-text' }, h('h1', { tabindex: '-1' }, title), hint && h('p', { class: 'hint' }, hint)),
      actions && h('div', { class: 'actions' }, actions));
  }

  // --- Messages et annulation ---

  let toastTimer;
  function showToast(message, undo) {
    clearTimeout(toastTimer);
    toast.replaceChildren(h('span', {}, message));
    if (undo) {
      toast.append(h('button', { type: 'button', onclick: () => { hideToast(); undo(); } }, 'Annuler'));
    }
    toast.hidden = false;
    toastTimer = setTimeout(hideToast, undo ? 12000 : 3500);
  }
  function hideToast() {
    clearTimeout(toastTimer);
    toast.hidden = true;
  }

  // Exécute une action destructrice en proposant de revenir en arrière.
  function withUndo(message, action, nextHash) {
    const before = Store.snapshot();
    const from = location.hash;
    action();
    visit(nextHash);
    showToast(message, () => {
      Store.restore(before);
      visit(from);
    });
  }

  function visit(hash) {
    if (location.hash === hash) render();
    else go(hash);
  }

  async function copy(value, message) {
    try {
      await navigator.clipboard.writeText(value);
      showToast(message);
    } catch {
      showToast('Le navigateur a refusé la copie.');
    }
  }

  const copyAddress = (email) => copy(email.address, `${Secret.address(email.address)} copié`);

  // --- Sauvegarde dans un fichier ---

  function downloadBackup() {
    const url = URL.createObjectURL(new Blob([Store.exportJson()], { type: 'application/json' }));
    const name = `cpts-sauvegarde-${new Date().toLocaleDateString('sv-SE')}.json`;
    const anchor = h('a', { href: url, download: name });
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    render();
    showToast(`${name} téléchargé`);
  }

  function backupPicker(label, className) {
    const input = h('input', {
      type: 'file',
      accept: '.json,application/json',
      class: 'visually-hidden',
      onchange: async () => {
        const [file] = input.files;
        input.value = '';
        if (!file) return;
        const before = Store.snapshot();
        const hadData = Store.state.emails.length > 0;
        try {
          Store.importJson(await file.text());
        } catch {
          showToast("Ce fichier n'est pas une sauvegarde cpts. Rien n'a été modifié.");
          return;
        }
        visit('#/');
        showToast('Sauvegarde restaurée', hadData ? () => { Store.restore(before); render(); } : undefined);
      },
    });
    return h('label', { class: className }, input, label);
  }

  // --- Étapes de départ, réutilisées pour les ajouts ---

  function viewAddEmails(firstTime) {
    const submit = h('button', { type: 'submit', class: 'button primary' });
    const hint = h('p', { class: 'hint', id: 'emails-hint', 'aria-live': 'polite' });
    const area = h('textarea', {
      id: 'emails-input', rows: 7, spellcheck: 'false', autocapitalize: 'off', class: 'mono',
      'aria-describedby': 'emails-hint', placeholder: 'moi@gmail.com\nmoi.gaming@outlook.com',
    });

    function refresh() {
      const all = Store.extractEmails(area.value);
      const fresh = all.filter((a) => !Store.findAddress(a));
      const known = all.length - fresh.length;
      submit.disabled = !fresh.length;
      submit.textContent = fresh.length ? `Ajouter ${plural(fresh.length, 'adresse')}` : 'Ajouter';
      hint.textContent = known
        ? `${plural(known, 'adresse')} déjà dans ta liste.`
        : "Une par ligne, ou colle directement la colonne de ton tableur.";
      return fresh;
    }
    area.addEventListener('input', refresh);
    refresh();

    const body = h('section', { class: 'panel narrow' },
      firstTime && h('p', { class: 'lead' }, "Commence par lister toutes tes adresses mail. Ensuite tu choisiras les plateformes que tu utilises, puis tu noteras qui a un compte où."),
      h('form', {
        class: 'stack',
        onsubmit: (event) => {
          event.preventDefault();
          const fresh = refresh();
          if (!fresh.length) return;
          Store.addEmails(fresh);
          navigator.storage?.persist?.();
          visit(Store.state.platforms.length ? emailHref(Store.findAddress(fresh[0]).id) : '#/ajouter-plateformes');
        },
      },
      h('label', { for: 'emails-input' }, 'Tes adresses mail'),
      area, hint,
      h('div', { class: 'actions' },
        submit,
        firstTime
          ? backupPicker("J'ai déjà une sauvegarde", 'button')
          : h('a', { class: 'button', href: '#/' }, 'Retour'))),
      firstTime && h('p', { class: 'hint' }, "Tout reste dans ce navigateur, rien n'est envoyé en ligne. Tu pourras aussi y ranger tes mots de passe, dans un coffre chiffré."));
    const title = firstTime ? 'Quelle adresse est reliée à quel compte ?' : 'Ajouter des adresses';
    return { name: firstTime ? 'Bienvenue' : title, head: pageHead({ title }), body };
  }

  function viewAddPlatforms(firstTime) {
    const chosen = new Map();
    const submit = h('button', { type: 'submit', class: 'button primary' });
    const filter = h('input', {
      type: 'text', id: 'platform-filter', autocomplete: 'off', spellcheck: 'false',
      placeholder: 'Filtrer, ou écrire un nom qui manque',
    });
    const list = h('div', { class: 'catalogue' });
    const custom = [];

    function option(name) {
      const exists = Boolean(Store.findPlatform(name));
      return h('label', { class: 'pick' },
        h('input', {
          type: 'checkbox', checked: exists || chosen.has(Store.slug(name) || name), disabled: exists,
          onchange: (event) => {
            const key = Store.slug(name) || name;
            if (event.target.checked) chosen.set(key, name);
            else chosen.delete(key);
            refreshSubmit();
          },
        }),
        h('span', {}, logo(name), name));
    }

    function addCustom(name) {
      custom.push(name);
      chosen.set(Store.slug(name) || name, name);
      filter.value = '';
      refreshList();
      refreshSubmit();
      filter.focus();
    }

    function refreshList() {
      const query = filter.value.trim();
      const matches = (name) => Store.fold(name).includes(Store.fold(query));
      const groups = [{ category: 'Ajoutées par toi', names: custom }, ...CATALOGUE]
        .map((g) => ({ ...g, names: g.names.filter(matches) }))
        .filter((g) => g.names.length);
      const known = [...custom, ...CATALOGUE.flatMap((g) => g.names)];
      const exact = known.some((n) => (Store.slug(n) || n) === (Store.slug(query) || query)) || Store.findPlatform(query);
      list.replaceChildren(
        ...(query && !exact
          ? [h('button', { type: 'button', class: 'button', onclick: () => addCustom(query) }, `Créer « ${query} »`)]
          : []),
        ...groups.map((g) => h('fieldset', {}, h('legend', {}, g.category), h('div', { class: 'picks' }, g.names.map(option)))));
    }

    function refreshSubmit() {
      submit.disabled = !chosen.size;
      submit.textContent = chosen.size ? `Ajouter ${plural(chosen.size, 'plateforme')}` : 'Ajouter';
    }

    filter.addEventListener('input', refreshList);
    filter.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      list.querySelector(':scope > button')?.click();
    });
    refreshList();
    refreshSubmit();

    const title = firstTime ? 'Où as-tu des comptes ?' : 'Ajouter des plateformes';
    const body = h('section', { class: 'panel' },
      firstTime && h('p', { class: 'lead' }, "Coche tout ce que tu utilises, même si tu ne sais plus avec quelle adresse. Tu pourras en ajouter d'autres plus tard."),
      h('form', {
        class: 'stack',
        onsubmit: (event) => {
          event.preventDefault();
          if (!chosen.size) return;
          const added = Store.addPlatforms([...chosen.values()]);
          const first = orderedPlatforms().find((p) => added.includes(p.id));
          visit(first ? platformHref(first.id) : '#/');
        },
      },
      h('label', { for: 'platform-filter', class: 'visually-hidden' }, 'Filtrer les plateformes'),
      filter, list,
      h('div', { class: 'actions sticky' },
        submit,
        !firstTime && h('a', { class: 'button', href: '#/' }, 'Retour'))));
    return { name: title, head: pageHead({ title }), body };
  }

  // --- Graphiques ---
  // Partout, le même code : plein = compte, hachuré = à vérifier, pointillé = sans compte.

  // Une colonne par élément, toutes à la même échelle. La valeur s'affiche au survol et au focus.
  function barChart(columns) {
    const sum = (column) => column.parts.reduce((total, [, value]) => total + value, 0);
    const max = Math.max(1, ...columns.map(sum));
    return h('ul', { class: 'bars' }, columns.map((column) => {
      const content = [
        h('span', { class: 'bar-stack' }, column.parts.filter(([, value]) => value).map(([kind, value]) =>
          h('span', { class: `bar-part ${kind}`, vars: { '--size': `${(value / max) * 100}%` } }))),
        column.mark,
        h('span', { class: 'tip', 'aria-hidden': 'true' }, h('b', {}, column.value), column.name),
      ];
      const label = () => `${typeof column.name === 'function' ? column.name() : column.name} : ${column.value}`;
      return h('li', {}, column.href
        ? h('a', { class: 'bar', href: column.href, 'aria-label': label }, content)
        : h('button', { type: 'button', class: 'bar', 'aria-label': label, onclick: column.onclick }, content));
    }));
  }

  const legend = (keys) =>
    h('p', { class: 'legend' }, keys.map(([kind, label]) => h('span', {}, h('i', { class: `key ${kind}` }), label)));

  function statCard({ tone, title, value, note, keys, columns }) {
    return h('section', { class: `card ${tone}` },
      h('h2', {}, title),
      h('p', { class: 'figure' }, h('strong', {}, String(value)), h('span', { class: 'badge' }, note)),
      barChart(columns),
      keys && legend(keys));
  }

  // Répartition d'une adresse ou d'une plateforme entre les trois états.
  function meter({ yes, unknown, no }) {
    const parts = [['full', yes, 'avec compte'], ['hatch', unknown, 'à vérifier'], ['dots', no, 'sans compte']];
    return h('div', { class: 'meter' },
      h('div', { class: 'meter-bar', 'aria-hidden': 'true' }, parts.filter(([, value]) => value).map(([kind, value]) =>
        h('span', { class: kind, vars: { '--size': String(value) } }))),
      h('ul', {}, parts.map(([kind, value, label]) => h('li', {},
        h('strong', {}, String(value)), h('span', {}, h('i', { class: `key ${kind}` }), label)))));
  }

  // --- Accueil ---

  // Vue d'ensemble quittée en dernier : c'est là que ramène la flèche d'une plateforme.
  let overviewHref = '#/';
  const BACK_LABELS = { '#/': 'Retour à tous mes comptes', '#/tableau': 'Retour au tableau', '#/recherche': 'Retour à la recherche', '#/mots-de-passe': 'Retour aux mots de passe' };
  // Case ou résultat ouvert depuis le tableau ou la recherche, pour y revenir au même endroit.
  let openedLink = '';

  // Catégorie affichée dans la liste ; null = toutes.
  let homeCategory = null;

  function accountCell(platform, email, account) {
    return h('li', {}, h('a', { class: 'cell', color: email.color, href: platformHref(platform.id, email.id), title: () => Secret.address(email.address) },
      h('b', {}, showUsername(account)),
      h('span', {}, showName(email))));
  }

  function homeRow(platform) {
    const { unknown } = Store.platformTally(platform.id);
    const cells = Store.state.emails.flatMap((email) => {
      const entry = Store.link(platform.id, email.id);
      if (entry.status !== 'yes') return [];
      const accounts = entry.accounts.length ? entry.accounts : [{ username: '' }];
      return accounts.map((account) => accountCell(platform, email, account));
    });
    return h('li', { class: 'home-row' },
      h('a', { class: 'home-name', href: platformHref(platform.id) }, logo(platform.name, platform.id), h('span', {}, platform.name)),
      h('ul', { class: 'cells' },
        cells,
        unknown > 0 && h('li', { class: 'cell-todo' },
          h('a', { class: 'cell hatch', href: platformHref(platform.id), 'aria-label': `${platform.name} : ${unknown} à vérifier` },
            h('b', {}, String(unknown)), h('span', {}, 'à vérifier'))),
        !cells.length && !unknown && h('li', { class: 'cell-none' }, 'Aucun compte')));
  }

  function platformPanel() {
    const groups = platformGroups();
    if (!groups.some((group) => group.category === homeCategory)) homeCategory = null;
    const panel = h('section', { class: 'panel', id: 'platforms' });
    const choose = (category) => {
      homeCategory = category;
      const fresh = platformPanel();
      panel.replaceWith(fresh);
      fresh.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
    };
    const tab = (category, label) =>
      h('button', { type: 'button', 'aria-pressed': String(homeCategory === category), onclick: () => choose(category) }, label);
    const shown = groups.filter((group) => !homeCategory || group.category === homeCategory);
    panel.append(
      h('div', { class: 'panel-head' },
        h('h2', {}, 'Plateformes'),
        h('a', { class: 'button small', href: '#/ajouter-plateformes' }, 'Ajouter')),
      groups.length > 1 ? h('div', { class: 'tabs', role: 'group', 'aria-label': 'Catégorie' },
        tab(null, 'Toutes'), groups.map((group) => tab(group.category, group.category))) : '',
      ...shown.map((group) => h('section', { class: 'group' },
        h('h3', {}, icon(categoryIcon(group.category)), group.category),
        h('ul', {}, group.platforms.map(homeRow)))));
    return panel;
  }

  function showCategory(category) {
    homeCategory = category;
    $('platforms').replaceWith(platformPanel());
    $('platforms').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function viewHome() {
    overviewHref = '#/';
    const { emails, platforms } = Store.state;
    const total = Store.fullTally();
    const next = orderedPlatforms().find((p) => Store.platformTally(p.id).unknown);
    const groups = platformGroups().map((group) => {
      const tallies = group.platforms.map((p) => Store.platformTally(p.id));
      const used = tallies.filter((t) => t.accounts).length;
      return {
        ...group,
        unknown: tallies.reduce((sum, t) => sum + t.unknown, 0),
        used,
        unused: tallies.length - used,
        firstTodo: group.platforms[tallies.findIndex((t) => t.unknown)],
      };
    });
    const used = groups.reduce((sum, group) => sum + group.used, 0);
    const checked = Math.floor((1 - total.unknown / (emails.length * platforms.length)) * 100);

    return {
      name: 'Tous mes comptes',
      head: pageHead({
        title: 'Tous mes comptes',
        hint: total.unknown ? `Il te reste ${plural(total.unknown, 'case')} à vérifier` : 'Tout est vérifié',
        actions: next && h('a', { class: 'button primary', href: platformHref(next.id) }, 'Continuer à remplir'),
      }),
      body: [
        h('div', { class: 'cards' },
          statCard({
            tone: 'lilac', title: 'Comptes', value: total.accounts, note: `sur ${plural(emails.length, 'adresse')}`,
            columns: emails.map((e) => {
              const { accounts } = Store.emailTally(e.id);
              return { name: () => secretName(e), value: plural(accounts, 'compte'), parts: [['full', accounts]], href: emailHref(e.id), mark: h('i', { class: 'dot', color: e.color }) };
            }),
          }),
          statCard({
            tone: 'blue', title: 'À vérifier', value: total.unknown, note: `${checked} % déjà fait`,
            columns: groups.map((g) => ({
              name: g.category, value: `${g.unknown} à vérifier`, parts: [['hatch', g.unknown]], mark: icon(categoryIcon(g.category)),
              ...(g.firstTodo ? { href: platformHref(g.firstTodo.id) } : { onclick: () => showCategory(g.category) }),
            })),
          }),
          statCard({
            tone: 'pink', title: 'Plateformes', value: platforms.length, note: `${used} avec un compte`,
            keys: [['full', 'avec compte'], ['dots', 'sans compte']],
            columns: groups.map((g) => ({
              name: g.category, value: `${g.used} sur ${g.platforms.length} avec un compte`,
              parts: [['dots', g.unused], ['full', g.used]], mark: icon(categoryIcon(g.category)), onclick: () => showCategory(g.category),
            })),
          })),
        platformPanel(),
      ],
    };
  }

  // --- Tableau complet : une ligne par plateforme, une colonne par adresse ---

  function tile(platform, email) {
    const { status, accounts } = Store.link(platform.id, email.id);
    const href = platformHref(platform.id, email.id);
    const names = () => accounts.map((a) => Secret.username(a.username) || 'sans pseudo').join(', ');
    const label = () => ({ yes: names() || 'compte', no: 'sans compte', unknown: 'à vérifier' }[status]);
    return h('td', {}, h('a', {
      class: `tile ${status}`,
      color: email.color, href, title: label, 'aria-label': () => `${platform.name}, ${Secret.address(email.address)} : ${label()}`,
      onclick: () => { openedLink = href; },
    },
    h('b', {}, { yes: showUsername(accounts[0]), no: 'Non', unknown: '?' }[status]),
    status === 'yes' && accounts.length > 1 && h('span', {}, `+${accounts.length - 1}`)));
  }

  function viewTable() {
    overviewHref = '#/tableau';
    const { emails, platforms } = Store.state;
    const total = Store.fullTally();
    return {
      name: 'Tableau',
      head: pageHead({
        title: 'Tableau',
        hint: `${plural(total.accounts, 'compte')} sur ${plural(platforms.length, 'plateforme')}, ${total.unknown ? `${total.unknown} à vérifier` : 'tout est vérifié'}`,
      }),
      body: h('section', { class: 'panel table-panel' },
        h('div', { class: 'table-wrap' },
          h('table', { vars: { '--columns': String(emails.length) } },
            h('thead', {}, h('tr', {},
              h('th', { scope: 'col', class: 'corner' }, h('span', { class: 'visually-hidden' }, 'Plateforme')),
              emails.map((e) => h('th', { scope: 'col' },
                h('a', { class: 'column-name', href: emailHref(e.id), title: () => Secret.address(e.address) },
                  avatar(e),
                  h('span', { class: 'person' }, h('b', {}, showName(e)), h('span', {}, e.label ? showAddress(e) : () => `@${Secret.domain(e.address.split('@')[1] ?? '')}`))))))),
            platformGroups().map((group) => h('tbody', {},
              h('tr', { class: 'table-group' }, h('th', { scope: 'rowgroup', colspan: emails.length + 1 },
                h('span', {}, icon(categoryIcon(group.category)), group.category))),
              group.platforms.map((p) => h('tr', {},
                h('th', { scope: 'row' }, h('a', { class: 'home-name', href: platformHref(p.id) }, logo(p.name, p.id), h('span', {}, p.name))),
                emails.map((e) => tile(p, e)))))))),
        h('p', { class: 'legend' }, [['unknown', '?', 'à vérifier'], ['no', 'Non', 'sans compte']].map(([status, mark, label]) =>
          h('span', {}, h('i', { class: `tile ${status}` }, h('b', {}, mark)), label)))),
    };
  }

  // --- Lignes modifiables ---

  // Une ligne = le lien entre une adresse et une plateforme.
  function linkRow(platform, email, who) {
    const entry = Store.link(platform.id, email.id);
    const accounts = entry.accounts.length
      ? entry.accounts.map((a) => ({ ...a }))
      : [{ username: '', note: '', secret: '' }];
    const address = () => Secret.address(email.address);
    let status = entry.status;

    const row = h('li', { class: 'row', 'data-status': status, 'data-email': email.id, color: email.color });
    const accountBox = h('div', { class: 'accounts' });
    const commit = () => Store.setLink(platform.id, email.id, status, accounts);

    function setStatus(value) {
      status = value;
      row.dataset.status = value;
      for (const radio of row.querySelectorAll('input[type=radio]')) radio.checked = radio.value === value;
    }

    const radios = h('fieldset', { class: 'state' },
      h('legend', { class: 'visually-hidden' }, () => `Compte ${platform.name} avec ${address()}`),
      [['yes', 'Oui'], ['no', 'Non'], ['unknown', '?']].map(([value, label]) => h('label', { title: value === 'unknown' ? 'À vérifier' : undefined },
        h('input', {
          type: 'radio', name: `${platform.id}/${email.id}`, value, checked: status === value,
          'aria-label': value === 'unknown' ? 'À vérifier' : undefined,
          onchange: () => { setStatus(value); commit(); },
        }),
        h('span', {}, label))));

    function accountLine(account, index) {
      const isLast = index === accounts.length - 1;
      const [passwordButton, passwordBox] = passwordControl(
        () => `Mot de passe ${platform.name} de ${Secret.username(account.username) || address()}`,
        () => account.secret,
        (secret) => { account.secret = secret; commit(); });
      return h('div', { class: 'account' },
        veilField(h('input', {
          type: 'text', class: 'username mono', placeholder: 'Pseudo',
          'aria-label': () => `Pseudo ${platform.name} pour ${address()}`,
          autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 200,
          // Entrée passe au pseudo suivant, pour remplir la liste d'une traite.
          onkeydown: (event) => {
            if (event.key !== 'Enter' || event.isComposing) return;
            const fields = [...main.querySelectorAll('.username')].filter((f) => f.offsetParent);
            fields[fields.indexOf(event.target) + 1]?.focus();
          },
        }), Secret.username, () => account.username, (value) => {
          account.username = value;
          if (value.trim() && status !== 'yes') setStatus('yes');
          commit();
        }),
        veilField(h('input', {
          type: 'text', class: 'note', placeholder: 'Note',
          'aria-label': () => `Note sur le compte ${platform.name} de ${address()}`,
          autocomplete: 'off', maxlength: 500,
        }), Secret.note, () => account.note, (value) => { account.note = value; commit(); }),
        passwordButton,
        accounts.length > 1 && iconButton('close', () => `Retirer le compte ${Secret.username(account.username) || 'sans pseudo'}`, () => {
          const before = Store.snapshot();
          accounts.splice(index, 1);
          renderAccounts();
          commit();
          accountBox.querySelector('.username').focus();
          showToast('Compte retiré', () => { Store.restore(before); render(); });
        }),
        isLast && iconButton('plus', () => `Ajouter un autre compte ${platform.name} avec ${address()}`, () => {
          accounts.push({ username: '', note: '', secret: '' });
          renderAccounts();
          [...accountBox.querySelectorAll('.username')].at(-1).focus();
        }),
        passwordBox);
    }
    function renderAccounts() {
      accountBox.replaceChildren(...accounts.map(accountLine));
    }
    renderAccounts();

    row.append(who, radios, accountBox);
    return row;
  }

  function editPanel(form) {
    return h('details', { class: 'edit' }, h('summary', { class: 'button' }, 'Modifier'), form);
  }

  function remainingButton(pairs) {
    const button = h('button', {
      type: 'button', class: 'button',
      onclick: () => withUndo('Le reste est marqué « Non »', () => Store.markRemainingAsNo(pairs), location.hash),
    });
    button.refresh = (unknown) => {
      button.hidden = !unknown;
      button.textContent = unknown > 1 ? `Mettre les ${unknown} « ? » à Non` : 'Mettre le « ? » à Non';
    };
    return button;
  }

  // --- Page d'une plateforme ---

  function viewPlatform(platform) {
    const { emails } = Store.state;
    const ordered = orderedPlatforms();
    const next = ordered[ordered.indexOf(platform) + 1];
    const remaining = remainingButton(emails.map((e) => [platform.id, e.id]));
    const overview = h('section', { class: 'card lilac' });
    const backLabel = BACK_LABELS[overviewHref];
    refreshPage = () => {
      const tally = Store.platformTally(platform.id);
      overview.replaceChildren(meter(tally));
      remaining.refresh(tally.unknown);
    };
    refreshPage();

    return {
      name: platform.name,
      head: pageHead({
        before: [h('a', { class: 'icon-button back', href: overviewHref, title: backLabel, 'aria-label': backLabel }, icon('back')), logo(platform.name, platform.id)],
        title: platform.name,
        hint: categoryOf(platform),
        actions: editPanel(platformForm(platform)),
      }),
      body: [
        overview,
        h('section', { class: 'panel' },
          h('ul', { class: 'rows' }, emails.map((e) => linkRow(platform, e,
            h('div', { class: 'row-who' },
              avatar(e),
              h('a', { href: emailHref(e.id), title: () => Secret.address(e.address) }, h('b', {}, showName(e)), h('span', {}, showAddress(e))),
              iconButton('copy', () => `Copier ${Secret.address(e.address)}`, () => copyAddress(e)))))),
          h('div', { class: 'actions spread' },
            remaining,
            next && h('a', { class: 'button primary', href: platformHref(next.id) }, `Suivante : ${next.name}`)),
          sheetImport(platform)),
      ],
    };
  }

  function platformForm(platform) {
    const name = h('input', { type: 'text', id: 'edit-name', value: platform.name, required: true, maxlength: 200 });
    const category = h('select', { id: 'edit-category' },
      CATEGORIES.map((c) => h('option', { value: c, selected: c === categoryOf(platform) }, c)));
    return h('form', {
      class: 'popover stack',
      onsubmit: (event) => {
        event.preventDefault();
        const value = name.value.trim();
        const twin = Store.findPlatform(value);
        if (!value) return;
        if (twin && twin !== platform) {
          showToast(`${twin.name} est déjà dans ta liste.`);
          return;
        }
        Store.updatePlatform(platform.id, { name: value, category: category.value });
        render();
      },
    },
    h('label', { for: 'edit-name' }, 'Nom'), name,
    h('label', { for: 'edit-category' }, 'Catégorie'), category,
    h('div', { class: 'actions spread' },
      h('button', { class: 'button primary' }, 'Enregistrer'),
      h('button', {
        type: 'button', class: 'button danger',
        onclick: () => withUndo(`${platform.name} supprimé`, () => Store.removePlatform(platform.id), '#/'),
      }, 'Supprimer')));
  }

  function sheetImport(platform) {
    const result = h('div', { 'aria-live': 'polite' });
    const area = h('textarea', { rows: 5, class: 'mono', spellcheck: 'false', id: 'sheet-input', placeholder: 'mail\tcompte ?\tusername' });
    area.addEventListener('input', () => {
      const { rows, error } = Store.parseSheet(area.value);
      if (error === 'headers') {
        result.replaceChildren(h('p', { class: 'hint' }, 'Je ne trouve pas de colonne « mail ». Copie aussi la ligne des titres.'));
        return;
      }
      if (!rows.length) {
        result.replaceChildren(...(error ? [h('p', { class: 'hint' }, 'Aucune adresse mail sous la ligne des titres.')] : []));
        return;
      }
      const label = { yes: 'Oui', no: 'Non', unknown: '?' };
      result.replaceChildren(
        h('ul', { class: 'preview' }, rows.map((r) => h('li', {},
          h('span', { class: 'mono' }, r.address), h('span', {}, label[r.status]), h('span', { class: 'mono' }, r.username),
          h('small', {}, Store.findAddress(r.address) ? r.note : 'nouvelle adresse')))),
        h('button', {
          type: 'button', class: 'button primary',
          onclick: () => withUndo(plural(rows.length, 'ligne importée', 'lignes importées'), () => Store.importSheet(platform.id, rows), location.hash),
        }, `Importer ${plural(rows.length, 'ligne')} dans ${platform.name}`));
    });
    return h('details', { class: 'sheet' },
      h('summary', {}, 'Coller depuis un tableur'),
      h('div', { class: 'stack' },
        h('label', { for: 'sheet-input' }, `Copie ton onglet ${platform.name}, ligne des titres comprise, et colle-le ici.`),
        area,
        h('p', { class: 'hint' }, 'Seules les colonnes mail, compte, username et note sont lues. Les autres, même masquées, sont ignorées.'),
        result));
  }

  // --- Page d'une adresse ---

  function viewEmail(email) {
    const remaining = remainingButton(Store.state.platforms.map((p) => [p.id, email.id]));
    const overview = h('section', { class: 'card own', color: email.color });
    refreshPage = () => {
      const tally = Store.emailTally(email.id);
      overview.replaceChildren(meter(tally));
      remaining.refresh(tally.unknown);
    };
    refreshPage();

    return {
      name: () => secretName(email),
      head: pageHead({
        before: avatar(email),
        title: showName(email),
        hint: showAddress(email),
        actions: [
          h('button', { type: 'button', class: 'button', onclick: () => copyAddress(email) }, "Copier l'adresse"),
          editPanel(emailForm(email)),
        ],
      }),
      body: [
        overview,
        h('section', { class: 'panel' },
          platformGroups().map((group) => h('section', { class: 'group' },
            h('h3', {}, icon(categoryIcon(group.category)), group.category),
            h('ul', { class: 'rows' }, group.platforms.map((p) => linkRow(p, email,
              h('div', { class: 'row-who' }, logo(p.name, p.id), h('a', { href: platformHref(p.id) }, h('b', {}, p.name)))))))),
          h('div', { class: 'actions' }, remaining)),
      ],
    };
  }

  function emailForm(email) {
    const address = h('input', { type: 'email', id: 'edit-address', class: 'mono', value: email.address, required: true, maxlength: 200 });
    const label = h('input', { type: 'text', id: 'edit-label', value: email.label, placeholder: 'principal, gaming, école…', maxlength: 60 });
    const swatches = h('fieldset', { class: 'swatches' },
      h('legend', {}, 'Couleur'),
      [...Array(Store.COLORS).keys()].map((c) => h('input', {
        type: 'radio', name: 'color', value: String(c), checked: c === email.color, color: c, 'aria-label': `Couleur ${c + 1}`,
      })));
    return h('form', {
      class: 'popover stack',
      onsubmit: (event) => {
        event.preventDefault();
        const twin = Store.findAddress(address.value);
        if (twin && twin !== email) {
          showToast(`${Secret.address(twin.address)} est déjà dans ta liste.`);
          return;
        }
        Store.updateEmail(email.id, {
          address: address.value.trim(),
          label: label.value.trim(),
          color: Number(swatches.querySelector(':checked').value),
        });
        render();
      },
    },
    h('label', { for: 'edit-address' }, 'Adresse'), address,
    h('label', { for: 'edit-label' }, 'Nom court'), label,
    swatches,
    h('div', { class: 'actions spread' },
      h('button', { class: 'button primary' }, 'Enregistrer'),
      h('button', {
        type: 'button', class: 'button danger',
        onclick: () => withUndo(`${Secret.address(email.address)} supprimée`, () => Store.removeEmail(email.id), '#/'),
      }, 'Supprimer')));
  }

  // --- Recherche ---

  // Recherche en cours. Elle est gardée en mémoire pour la retrouver en revenant d'une plateforme.
  const NO_FILTER = { state: 'yes', email: '', category: '' };
  const search = { query: '', ...NO_FILTER, sort: 'platform', reversed: false, from: '#/' };

  const SEARCH_STATES = {
    yes: { label: 'Comptes', one: 'compte trouvé', many: 'comptes trouvés', none: 'Aucun compte trouvé', test: (r) => r.status === 'yes' },
    unnamed: { label: 'Pseudo manquant', one: 'compte sans pseudo', many: 'comptes sans pseudo', none: 'Aucun pseudo manquant', test: (r) => r.status === 'yes' && !r.account.username },
    unknown: { label: 'À vérifier', one: 'case à vérifier', many: 'cases à vérifier', none: 'Aucune case à vérifier', test: (r) => r.status === 'unknown' },
    no: { label: 'Sans compte', one: 'case sans compte', many: 'cases sans compte', none: 'Aucune case sans compte', test: (r) => r.status === 'no' },
  };

  const SEARCH_SORTS = {
    platform: { label: 'Plateforme', value: (r) => r.platform.name },
    category: { label: 'Catégorie', value: (r) => categoryOf(r.platform) },
    email: { label: 'Adresse', value: (r) => emailName(r.email) },
    username: { label: 'Pseudo', value: (r) => r.account.username },
  };

  // Une nouvelle recherche repart sans filtre, pour ne rien cacher par surprise. Le tri, lui, est gardé.
  function startSearch(query) {
    Object.assign(search, NO_FILTER, { query, from: location.hash || '#/' });
    go('#/recherche');
  }

  function sortResults(results) {
    const { value } = SEARCH_SORTS[search.sort];
    const way = search.reversed ? -1 : 1;
    return results
      .map((result) => ({ result, key: value(result) }))
      // Les comptes sans pseudo restent à la fin dans les deux sens.
      .sort((a, b) => (!a.key - !b.key) || way * a.key.localeCompare(b.key, 'fr', { sensitivity: 'base', numeric: true }))
      .map(({ result }) => result);
  }

  function searchFilters(counts) {
    // Redessine les résultats en laissant le focus sur le réglage utilisé.
    const refine = (changes, focus) => {
      Object.assign(search, changes);
      render();
      main.querySelector(focus).focus({ preventScroll: true });
    };
    const choice = (key, label, options) => h('label', { class: 'field' }, h('span', {}, label),
      h('select', { id: `search-${key}`, onchange: (event) => refine({ [key]: event.target.value }, `#search-${key}`) },
        options.map(([value, text]) => h('option', { value, selected: search[key] === value, text }))));
    const filtered = Object.keys(NO_FILTER).some((key) => search[key] !== NO_FILTER[key]);

    return [
      h('div', { class: 'tabs states', role: 'group', 'aria-label': 'État' },
        Object.entries(SEARCH_STATES).map(([state, { label }]) => h('button', {
          type: 'button', 'aria-pressed': String(search.state === state),
          onclick: () => refine({ state }, '.tabs [aria-pressed=true]'),
        }, label, h('span', { class: 'tab-count' }, String(counts[state]))))),
      h('div', { class: 'filters' },
        choice('email', 'Adresse', [['', 'Toutes'], ...Store.state.emails.map((e) => [e.id, () => (e.label ? `${Secret.label(e.label)} (${Secret.address(e.address)})` : Secret.address(e.address))])]),
        choice('category', 'Catégorie', [['', 'Toutes'], ...platformGroups().map(({ category }) => [category, category])]),
        choice('sort', 'Trier par', Object.entries(SEARCH_SORTS).map(([key, { label }]) => [key, label])),
        h('button', {
          type: 'button', class: 'icon-button order', title: search.reversed ? 'De Z à A' : 'De A à Z',
          'aria-label': 'Ordre inverse', 'aria-pressed': String(search.reversed),
          onclick: () => refine({ reversed: !search.reversed }, '.order'),
        }, icon('order')),
        filtered && h('button', {
          type: 'button', class: 'button clear', onclick: () => refine(NO_FILTER, '.tabs [aria-pressed=true]'),
        }, 'Effacer les filtres')),
    ];
  }

  function resultLink({ platform, email, status, account }) {
    const href = platformHref(platform.id, email.id);
    const pattern = { yes: '', unknown: ' hatch', no: ' dots' }[status];
    const label = { yes: showUsername(account), unknown: 'À vérifier', no: 'Sans compte' }[status];
    return h('a', { href, onclick: () => { openedLink = href; } },
      logo(platform.name, platform.id),
      h('span', {}, h('b', {}, platform.name), account.note && h('small', {}, veiled(Secret.note, account.note))),
      h('span', { class: `cell${pattern}`, color: email.color }, h('b', {}, label), h('span', {}, showName(email))),
      h('span', { class: 'result-address' }, showAddress(email)));
  }

  function resultList(results) {
    const list = (items) => h('ul', { class: 'results' }, items.map((result) => h('li', {}, resultLink(result))));
    if (search.sort !== 'category') return list(results);
    const categories = [...new Set(results.map((r) => categoryOf(r.platform)))];
    return categories.map((category) => h('section', { class: 'group' },
      h('h3', {}, icon(categoryIcon(category)), category),
      list(results.filter((r) => categoryOf(r.platform) === category))));
  }

  function viewSearch() {
    overviewHref = '#/recherche';
    // L'adresse ou la catégorie choisie a pu disparaître entre-temps.
    if (!Store.email(search.email)) search.email = '';
    if (!platformGroups().some((group) => group.category === search.category)) search.category = '';

    const query = search.query.trim();
    const matches = Store.search(query).filter(({ platform, email }) =>
      (!search.email || email.id === search.email) && (!search.category || categoryOf(platform) === search.category));
    const counts = Object.fromEntries(Object.entries(SEARCH_STATES).map(([state, { test }]) => [state, matches.filter(test).length]));
    const { one, many, none, test } = SEARCH_STATES[search.state];
    const results = sortResults(matches.filter(test));

    return {
      name: 'Recherche',
      head: pageHead({
        title: results.length ? plural(results.length, one, many) : none,
        hint: query ? `pour « ${query} »` : 'Écris un pseudo, une adresse ou un site, ou choisis des filtres',
      }),
      body: h('section', { class: 'panel' },
        searchFilters(counts),
        results.length
          ? resultList(results)
          : h('p', { class: 'lead' }, matches.length
            ? 'Rien ici, mais regarde dans les autres onglets : ils ont des résultats.'
            : 'Rien ne correspond. Essaie un autre mot ou enlève un filtre.')),
    };
  }

  // --- Mots de passe (le chiffrement est dans vault.js) ---

  function passwordInput(id, label) {
    const input = h('input', { type: 'password', id, required: true, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 500 });
    return { input, field: [h('label', { for: id }, label), input] };
  }

  // Créer le coffre, l'ouvrir, ou changer son mot de passe principal.
  function masterForm(kind, done, cancel) {
    const current = kind !== 'create' && passwordInput(`${kind}-current`, kind === 'change' ? 'Mot de passe principal actuel' : 'Mot de passe principal');
    const next = kind !== 'unlock' && passwordInput(`${kind}-next`, kind === 'change' ? 'Nouveau mot de passe principal' : 'Mot de passe principal');
    const again = kind !== 'unlock' && passwordInput(`${kind}-again`, 'Le même, encore une fois');
    const parts = [current, next, again].filter(Boolean);
    const error = h('p', { class: 'error', role: 'alert' });
    const submit = h('button', { class: 'button primary' }, { create: 'Créer le coffre', unlock: 'Ouvrir', change: 'Changer' }[kind]);

    function problem() {
      if (!next) return '';
      if ([...next.input.value].length < Vault.MIN_LENGTH) return `Il faut au moins ${Vault.MIN_LENGTH} caractères. Quatre mots au hasard font très bien l'affaire.`;
      return next.input.value === again.input.value ? '' : 'Les deux ne sont pas pareils.';
    }

    return h('form', {
      class: 'stack',
      onsubmit: async (event) => {
        event.preventDefault();
        if (submit.disabled) return;
        error.textContent = problem();
        if (error.textContent) return;
        submit.disabled = true;
        try {
          const ok = kind === 'create' ? (await Vault.create(next.input.value), true)
            : kind === 'unlock' ? await Vault.unlock(current.input.value)
              : await Vault.change(current.input.value, next.input.value);
          if (ok) {
            parts.forEach(({ input }) => { input.value = ''; });
            done();
          } else {
            error.textContent = "Ce n'est pas le bon mot de passe principal.";
            current.input.select();
          }
        } catch {
          error.textContent = "Le navigateur n'a pas réussi. Rien n'a été modifié.";
        } finally {
          submit.disabled = false;
        }
      },
    },
    parts.flatMap(({ field }) => field),
    h('label', { class: 'check' },
      h('input', { type: 'checkbox', onchange: (event) => parts.forEach(({ input }) => { input.type = event.target.checked ? 'text' : 'password'; }) }),
      "Afficher ce que j'écris"),
    error,
    h('div', { class: 'actions' }, submit, cancel && h('button', { type: 'button', class: 'button', onclick: cancel }, 'Annuler')));
  }

  // Ouvre le coffre si besoin, en le créant la première fois. Répond true s'il est ouvert à la fin.
  function askVault() {
    if (!Vault.available) {
      showToast("Ce navigateur ne peut pas chiffrer ici. Ouvre le site en https.");
      return Promise.resolve(false);
    }
    if (Vault.isOpen()) return Promise.resolve(true);
    const dialog = $('vault-dialog');
    if (dialog.open) return Promise.resolve(false);
    const isNew = !Vault.exists();
    const close = () => dialog.close();
    dialog.replaceChildren(...[
      h('h2', { id: 'vault-title' }, isNew ? 'Créer ton coffre' : 'Ouvrir ton coffre'),
      isNew && h('p', {}, 'Choisis un mot de passe principal : le seul à retenir, il protège tous les autres.'),
      isNew && h('p', { class: 'warning' }, "Il n'est enregistré nulle part. Si tu l'oublies, personne ne pourra retrouver tes mots de passe."),
      masterForm(isNew ? 'create' : 'unlock', close, close),
    ].filter(Boolean));
    dialog.showModal();
    return new Promise((resolve) => {
      dialog.addEventListener('close', () => {
        dialog.replaceChildren();
        resolve(Vault.isOpen());
      }, { once: true });
    });
  }

  async function copyPassword(secret) {
    if (!(await askVault())) return;
    try {
      await copy(await Vault.decrypt(secret), 'Mot de passe copié');
    } catch {
      showToast("Ce mot de passe est illisible.");
    }
  }

  // Le bouton cadenas d'un compte et le champ qu'il déplie. read() donne le mot de passe chiffré, save() l'enregistre.
  function passwordControl(label, read, save) {
    const box = h('div', { class: 'password', hidden: true });
    const mark = () => button.classList.toggle('filled', Boolean(read()));
    let turn = 0;

    // Chiffrer prend un instant : seule la dernière frappe compte.
    async function store(value) {
      const mine = ++turn;
      try {
        const secret = value ? await Vault.encrypt(value) : '';
        if (mine !== turn) return;
        save(secret);
        mark();
      } catch {
        showToast("Ce mot de passe n'a pas pu être enregistré.");
      }
    }

    function fill(value) {
      const input = h('input', {
        type: 'password', value, placeholder: 'Mot de passe', 'aria-label': label,
        autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 500,
        oninput: () => store(input.value),
      });
      const eye = iconButton('eye', 'Afficher le mot de passe', () => show(input.type === 'password'));
      const show = (shown) => {
        input.type = shown ? 'text' : 'password';
        eye.setAttribute('aria-pressed', String(shown));
      };
      show(false);
      live(input, () => { if (Secret.isOn()) show(false); });
      box.replaceChildren(input, eye,
        iconButton('copy', 'Copier le mot de passe', () => input.value && copy(input.value, 'Mot de passe copié')),
        iconButton('spark', 'Inventer un mot de passe solide', async () => {
          const before = input.value;
          input.value = Vault.generate();
          await store(input.value);
          showToast(before ? 'Mot de passe remplacé par un nouveau' : 'Mot de passe créé', before && (() => {
            input.value = before;
            store(before);
          }));
        }));
      box.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      input.focus();
    }

    const button = iconButton('lock', label, async () => {
      if (!box.hidden) {
        box.close();
        return;
      }
      if (!(await askVault())) return;
      try {
        fill(read() ? await Vault.decrypt(read()) : '');
      } catch {
        showToast('Ce mot de passe est illisible.');
      }
    });
    button.setAttribute('aria-expanded', 'false');
    box.close = () => {
      box.hidden = true;
      box.replaceChildren();
      button.setAttribute('aria-expanded', 'false');
    };
    mark();
    return [button, box];
  }

  function vaultRow(result) {
    const { platform, email, index } = result;
    const account = { ...result.account };
    const who = () => `${platform.name} de ${Secret.username(account.username) || Secret.address(email.address)}`;
    const copyButton = iconButton('copy', () => `Copier le mot de passe ${who()}`, () => copyPassword(account.secret));
    copyButton.hidden = !account.secret;
    const [button, box] = passwordControl(() => `Mot de passe ${who()}`, () => account.secret, (secret) => {
      account.secret = secret;
      copyButton.hidden = !secret;
      Store.setSecret(platform.id, email.id, index, secret);
    });
    return h('li', { class: 'vault-row' }, resultLink(result), copyButton, button, box);
  }

  function viewVault() {
    overviewHref = '#/mots-de-passe';
    const accounts = Store.search('').filter((r) => r.status === 'yes');
    const groups = [
      ['Enregistrés', accounts.filter((r) => r.account.secret)],
      ['Pas encore notés', accounts.filter((r) => !r.account.secret)],
    ].filter(([, results]) => results.length);
    const list = h('section', { class: 'panel' }, groups.length
      ? groups.map(([title, results]) => h('section', { class: 'group' }, h('h2', {}, title), h('ul', { class: 'results' }, results.map(vaultRow))))
      : h('p', { class: 'lead' }, "Tu n'as encore noté aucun compte."));

    if (!Vault.exists()) {
      return {
        name: 'Mots de passe',
        head: pageHead({ title: 'Mots de passe', hint: "Ton coffre n'existe pas encore" }),
        body: [h('section', { class: 'card lilac vault-intro' },
          h('p', { class: 'lead' }, 'Range ici le mot de passe de chaque compte. Tout est chiffré dans ton navigateur : sans ton mot de passe principal, ils sont illisibles, même dans le fichier de sauvegarde.'),
          h('div', { class: 'actions' }, h('button', {
            type: 'button', class: 'button primary', onclick: async () => { if (await askVault()) render(); },
          }, 'Créer mon coffre'))), list],
      };
    }

    const saved = accounts.filter((r) => r.account.secret).length;
    return {
      name: 'Mots de passe',
      head: pageHead({
        title: 'Mots de passe',
        hint: () => `${saved} sur ${plural(accounts.length, 'compte')}, coffre ${Vault.isOpen() ? 'ouvert' : 'fermé'}`,
        actions: h('button', {
          type: 'button', class: () => `button${Vault.isOpen() ? '' : ' primary'}`,
          onclick: () => (Vault.isOpen() ? Vault.lock() : askVault()),
        }, () => (Vault.isOpen() ? 'Fermer le coffre' : 'Ouvrir le coffre')),
      }),
      body: [list, h('section', { class: 'panel settings' },
        h('h2', {}, 'Réglages du coffre'),
        displaySetting({
          key: 'lock', label: 'Se referme tout seul', hint: "Sans activité. Recharger la page le referme toujours.",
          options: [['1', '1 minute'], ['5', '5 minutes'], ['15', '15 minutes'], ['60', '1 heure']],
        }),
        h('details', { class: 'sheet' },
          h('summary', {}, 'Changer le mot de passe principal'),
          masterForm('change', () => { render(); showToast('Mot de passe principal changé'); }),
          h('p', { class: 'hint' }, "Tes anciens fichiers de sauvegarde s'ouvrent toujours avec l'ancien.")),
        h('div', { class: 'danger-zone' }, h('button', {
          type: 'button', class: 'button danger',
          onclick: () => withUndo('Coffre supprimé', Store.removeVault, '#/mots-de-passe'),
        }, 'Supprimer le coffre et tous les mots de passe')))],
    };
  }

  // --- Sauvegarde ---

  function viewData() {
    const { lastBackup, changedSinceBackup, emails } = Store.state;
    const when = lastBackup && new Date(lastBackup).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
    let status = "Tu n'as pas encore fait de sauvegarde.";
    if (when) status = `Dernière sauvegarde : ${when}. ${changedSinceBackup ? 'Tu as fait des modifications depuis.' : 'Elle est à jour.'}`;
    const body = h('section', { class: 'panel narrow' },
      h('p', { class: 'lead' }, "Tes données sont enregistrées dans ce navigateur, sur cet appareil, et nulle part ailleurs. Si tu vides les données du navigateur, elles disparaissent : garde un fichier de côté."),
      h('p', {}, emails.length ? status : "Il n'y a encore rien à sauvegarder."),
      h('div', { class: 'actions' },
        emails.length > 0 && h('button', { type: 'button', class: 'button primary', onclick: downloadBackup }, 'Télécharger une sauvegarde'),
        backupPicker('Restaurer un fichier', 'button')),
      Vault.exists() && h('p', { class: 'hint' }, 'Tes mots de passe sont aussi dans le fichier, chiffrés. Il faudra ton mot de passe principal pour les lire.'),
      h('p', { class: 'hint' }, "Pour passer sur un autre appareil : télécharge ici, restaure là-bas. Restaurer remplace tout ce qui est dans le navigateur."),
      emails.length > 0 && h('div', { class: 'danger-zone' },
        h('button', {
          type: 'button', class: 'button danger',
          onclick: () => withUndo('Tout est effacé', Store.clear, '#/'),
        }, 'Tout effacer')));
    return { name: 'Sauvegarde', head: pageHead({ title: 'Sauvegarde' }), body };
  }

  // --- Accessibilité ---

  const DISPLAY_SETTINGS = {
    Couleurs: [
      { key: 'theme', label: 'Thème', options: [['light', 'Clair'], ['dark', 'Sombre'], ['auto', "Comme l'appareil"]] },
      {
        key: 'colors', label: 'Daltonisme', hint: 'Change les couleurs des adresses pour mieux les distinguer.',
        options: [['normal', 'Aucun'], ['redgreen', 'Rouge et vert'], ['blueyellow', 'Bleu et jaune'], ['gray', 'Toutes les couleurs']],
      },
      { key: 'contrast', label: 'Contraste renforcé', hint: 'Textes plus marqués et contours autour des cases.' },
    ],
    Texte: [
      { key: 'size', label: 'Taille', options: [['100', 'Normale'], ['115', 'Grande'], ['130', 'Très grande'], ['150', 'Énorme']] },
      {
        key: 'font', label: 'Police',
        options: [['urbanist', 'Urbanist'], ['system', "Celle de l'appareil"], ['large', 'Lettres larges'], ['serif', 'Classique'], ['mono', 'Machine à écrire']],
      },
      { key: 'bold', label: 'Texte en gras' },
      { key: 'spacing', label: 'Texte aéré', hint: 'Plus de place entre les lettres, les mots et les lignes.' },
    ],
    'Mode secret': [
      { key: 'secret', label: 'Mode secret', hint: "Raccourcit ce qui s'affiche. Le bouton en forme d'œil, en haut, fait la même chose." },
      {
        key: 'secretAuto', label: "S'active tout seul",
        options: [['never', 'Jamais'], ['open', "À l'ouverture du site"], ['leave', "Dès que je quitte l'onglet"]],
      },
      { key: 'mailStyle', label: 'Adresses mail', options: [['ends', 'Début et fin'], ['start', 'Début'], ['all', 'Tout cacher'], ['none', 'Ne pas cacher']] },
      {
        key: 'mailCount', label: "Lettres visibles dans l'adresse", options: ['1', '2', '3', '4'].map((n) => [n, n]),
        when: () => ['ends', 'start'].includes(Display.get('mailStyle')),
      },
      { key: 'domain', label: 'Cacher la fin des adresses', hint: 'Ce qui suit le @, comme gmail.com.' },
      { key: 'userStyle', label: 'Pseudos', options: [['start', 'Début'], ['ends', 'Début et fin'], ['all', 'Tout cacher'], ['none', 'Ne pas cacher']] },
      {
        key: 'userCount', label: 'Lettres visibles dans le pseudo', options: ['1', '2', '3', '4', '5'].map((n) => [n, n]),
        when: () => ['ends', 'start'].includes(Display.get('userStyle')),
      },
      { key: 'labels', label: 'Cacher les noms courts', hint: 'Ceux que tu donnes à tes adresses, comme « principal ».' },
      { key: 'notes', label: 'Cacher les notes' },
      { key: 'sign', label: 'Signe de remplacement', options: [['dots', '...'], ['bullets', '•••'], ['stars', '***']] },
      { key: 'peek', label: 'Montrer au survol', hint: 'Passe la souris sur un texte raccourci pour le lire en entier.' },
    ],
  };

  // Sans options, le réglage est un interrupteur.
  function displaySetting({ key, label, hint, options, when }) {
    const hidden = when && (() => !when());
    const text = h('span', { class: 'setting-text' }, h('b', { id: `setting-${key}` }, label), hint && h('span', { class: 'hint' }, hint));
    if (!options) {
      return h('label', { class: 'setting', hidden }, text, h('input', {
        type: 'checkbox', role: 'switch', class: 'switch', checked: () => Display.get(key) === 'on',
        onchange: (event) => Display.set(key, event.target.checked ? 'on' : 'off'),
      }));
    }
    return h('div', { class: 'setting', role: 'radiogroup', 'aria-labelledby': `setting-${key}`, hidden }, text,
      h('div', { class: 'choices' }, options.map(([value, name]) => h('label', {},
        h('input', { type: 'radio', name: key, value, checked: () => Display.get(key) === value, onchange: () => Display.set(key, value) }),
        h('span', { 'data-sample': key === 'font' && value }, name)))));
  }

  function secretPreview() {
    const sample = (kind, text) => h('li', {}, text, h('span', { class: 'arrow', 'aria-hidden': 'true' }, '→'), h('b', {}, () => Secret.masks[kind](text)));
    return h('div', { class: 'setting' },
      h('span', { class: 'setting-text' }, h('b', {}, 'Aperçu')),
      h('ul', { class: 'samples' }, sample('address', 'example@gmail.com'), sample('username', 'MonPseudo')));
  }

  function displayPreview() {
    const samples = Store.state.emails.length
      ? Store.state.emails.map((e) => ({ color: e.color, name: showName(e) }))
      : ['principal', 'gaming', 'école', 'perso'].map((name, color) => ({ color, name }));
    return h('div', { class: 'setting' },
      h('span', { class: 'setting-text' }, h('b', {}, 'Aperçu')),
      h('ul', { class: 'cells' }, samples.map(({ color, name }) => h('li', {}, h('span', { class: 'cell', color }, h('b', {}, name))))));
  }

  function viewDisplay() {
    return {
      name: 'Accessibilité',
      head: pageHead({ title: 'Accessibilité', hint: 'Ces réglages sont gardés dans ce navigateur' }),
      body: h('section', { class: 'panel settings' },
        Object.entries(DISPLAY_SETTINGS).map(([title, settings]) => h('section', { class: 'group' },
          h('h2', {}, title),
          settings.map(displaySetting),
          title === 'Couleurs' && displayPreview(),
          title === 'Mode secret' && secretPreview())),
        h('div', { class: 'actions' }, h('button', {
          type: 'button', class: 'button',
          onclick: () => {
            Display.reset(Object.values(DISPLAY_SETTINGS).flat().map(({ key }) => key));
            $('head').querySelector('h1').focus({ preventScroll: true });
            showToast('Réglages remis par défaut');
          },
        }, 'Tout remettre par défaut'))),
    };
  }

  // --- Menu et colonne des adresses ---

  function emailItem(email, current) {
    const { accounts } = Store.emailTally(email.id);
    return h('li', {},
      h('a', { href: emailHref(email.id), title: () => Secret.address(email.address), 'aria-current': current ? 'page' : undefined },
        avatar(email),
        h('span', { class: 'person' }, h('b', {}, showName(email)), h('span', {}, showAddress(email))),
        h('span', { class: 'pill', title: plural(accounts, 'compte') }, String(accounts))));
  }

  // Les plateformes où tu as le plus de comptes.
  function topPlatforms() {
    const ranked = orderedPlatforms()
      .map((platform) => ({ platform, accounts: Store.platformTally(platform.id).accounts }))
      .filter((entry) => entry.accounts > 0)
      .sort((a, b) => b.accounts - a.accounts)
      .slice(0, 5);
    return ranked.map(({ platform, accounts }) => h('li', {},
      h('a', { href: platformHref(platform.id) },
        logo(platform.name, platform.id),
        h('span', { class: 'rank' }, h('b', {}, platform.name), h('span', {}, String(accounts)),
          h('i', { vars: { '--size': `${(accounts / ranked[0].accounts) * 100}%` } })))));
  }

  function renderSide() {
    const { emails, platforms, changedSinceBackup } = Store.state;
    const { view, id } = route();
    const setup = !emails.length || !platforms.length;
    document.body.classList.toggle('setup', setup);
    // Le tableau a déjà une colonne par adresse : il prend toute la largeur.
    // Une recherche lancée depuis le tableau aussi, pour que le champ ne bouge pas pendant la saisie.
    document.body.classList.toggle('wide', !setup && (view === 'tableau' || (view === 'recherche' && search.from === '#/tableau')));
    $('data-link').classList.toggle('needs-backup', emails.length > 0 && changedSinceBackup);

    const views = ['tableau', 'recherche', 'mots-de-passe', 'accessibilite', 'donnees', 'adresses', 'ajouter-adresses', 'ajouter-plateformes'];
    for (const anchor of document.querySelectorAll('[data-view]')) {
      const current = anchor.dataset.view === (views.includes(view) ? view : '');
      if (current) anchor.setAttribute('aria-current', 'page');
      else anchor.removeAttribute('aria-current');
    }
    $('side-emails').replaceChildren(...emails.map((e) => emailItem(e, view === 'adresses' && id === e.id)));
    const top = topPlatforms();
    $('side-top').replaceChildren(...top);
    $('side-top-box').hidden = !top.length;
  }

  // --- Navigation ---

  function route() {
    const [view = '', id = '', extra = ''] = location.hash.replace(/^#\/?/, '').split('/').map((part) => {
      try { return decodeURIComponent(part); } catch { return part; }
    });
    return { view, id, extra };
  }

  function currentView({ view, id }) {
    const { emails, platforms } = Store.state;
    if (view === 'donnees') return viewData();
    if (view === 'accessibilite') return viewDisplay();
    if (!emails.length) return viewAddEmails(true);
    if (view === 'ajouter-adresses') return viewAddEmails(false);
    if (!platforms.length) return viewAddPlatforms(true);
    if (view === 'ajouter-plateformes') return viewAddPlatforms(false);
    const platform = view === 'plateformes' && Store.platform(id);
    if (platform) return viewPlatform(platform);
    const email = view === 'adresses' && Store.email(id);
    if (email) return viewEmail(email);
    if (view === 'tableau') return viewTable();
    if (view === 'recherche') return viewSearch();
    if (view === 'mots-de-passe') return viewVault();
    return viewHome();
  }

  function render() {
    refreshPage = () => {};
    const { name, head, body } = currentView(route());
    pageName = name;
    $('head').replaceChildren(head);
    main.replaceChildren(...[body].flat());
    renderSide();
    refreshLive();
  }

  function onNavigate() {
    const { view, extra } = route();
    const query = view === 'recherche' ? search.query : '';
    if (searchBox.value !== query) searchBox.value = query;
    render();
    $('side-emails').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    window.scrollTo(0, 0);
    // La recherche s'ouvre dès la première lettre : le champ garde le focus.
    if (view === 'recherche' && document.activeElement === searchBox) return;
    const row = extra && [...main.querySelectorAll('.row')].find((r) => r.dataset.email === extra);
    const opened = ['tableau', 'recherche', 'mots-de-passe'].includes(view)
      && [...main.querySelectorAll('.tile, .results a')].find((a) => a.getAttribute('href') === openedLink);
    if (row) {
      row.classList.add('target');
      row.scrollIntoView({ block: 'center' });
      const field = row.querySelector('.username');
      // En mode secret, entrer dans le champ montrerait le pseudo : on laisse ce choix à l'utilisateur.
      (field.offsetParent && !Secret.isOn() ? field : row.querySelector('input:checked')).focus({ preventScroll: true });
    } else if (opened) {
      openedLink = '';
      opened.scrollIntoView({ block: 'center', inline: 'center' });
      opened.focus({ preventScroll: true });
    } else {
      $('head').querySelector('h1').focus({ preventScroll: true });
    }
  }

  window.addEventListener('hashchange', onNavigate);
  searchBox.addEventListener('input', () => {
    if (route().view === 'recherche') {
      search.query = searchBox.value;
      render();
    } else if (searchBox.value.trim()) {
      startSearch(searchBox.value);
    }
  });
  $('filter-link').addEventListener('click', (event) => {
    event.preventDefault();
    if (route().view !== 'recherche') startSearch('');
  });
  document.addEventListener('click', (event) => {
    for (const panel of document.querySelectorAll('.edit[open]')) {
      if (!panel.contains(event.target)) panel.open = false;
    }
  });
  document.addEventListener('keydown', (event) => {
    const typing = event.target.closest('input, textarea, select');
    if (event.key === '/' && !typing && !document.body.classList.contains('setup')) {
      event.preventDefault();
      searchBox.focus();
    } else if (event.key === 'Escape' && event.target === searchBox) {
      if (route().view === 'recherche') go(search.from);
    } else if (event.key === 'Escape') {
      const panel = event.target.closest('.edit[open]');
      if (panel) {
        panel.open = false;
        panel.querySelector('summary').focus();
      }
    }
  });
  // Le site est ouvert dans un autre onglet : reprendre ses modifications.
  window.addEventListener('storage', (event) => {
    if (event.key === Display.KEY) Display.load();
    if (event.key !== Store.KEY) return;
    Store.load();
    render();
  });

  Store.onSave((ok) => {
    // « Annuler » remet l'état d'avant : il ne doit pas survivre à une modification plus récente.
    hideToast();
    refreshPage();
    renderSide();
    if (!ok) showToast("Le navigateur refuse d'enregistrer. Télécharge une sauvegarde avant de fermer la page.");
  });

  Display.onChange(refreshLive);
  Vault.onChange(() => {
    if (!Vault.isOpen()) document.querySelectorAll('.password').forEach((box) => box.close());
    refreshLive();
  });

  $('secret-toggle').addEventListener('click', () => Display.set('secret', Secret.isOn() ? 'off' : 'on'));
  live($('secret-toggle'), () => $('secret-toggle').setAttribute('aria-pressed', String(Secret.isOn())));

  let lastActivity = Date.now();
  for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, () => { lastActivity = Date.now(); }, true);
  function lockWhenIdle() {
    if (!Vault.isOpen() || Date.now() - lastActivity < Number(Display.get('lock')) * 60000) return;
    Vault.lock();
    showToast("Coffre refermé, faute d'activité");
  }
  setInterval(lockWhenIdle, 5000);

  document.addEventListener('visibilitychange', () => {
    lockWhenIdle();
    if (!document.hidden || Display.get('secretAuto') !== 'leave') return;
    document.activeElement?.blur();
    Display.set('secret', 'on');
  });

  Store.load();
  render();
})();
