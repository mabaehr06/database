'use strict';

(() => {
  const $ = (id) => document.getElementById(id);
  const main = $('content');
  const searchBox = $('search');
  const toast = $('toast');

  // Met à jour les compteurs de la page affichée sans la redessiner, pour ne pas perdre le champ en cours de saisie.
  let refreshPage = () => {};

  // --- Petits outils ---

  // Crée un élément. Les textes passent toujours par des nœuds texte, jamais par innerHTML.
  function h(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (key === 'color') node.style.setProperty('--hue', `var(--hue-${value})`);
      else if (key === 'vars') Object.entries(value).forEach(([name, v]) => node.style.setProperty(name, v));
      else if (key === 'value' || key === 'checked') node[key] = value;
      else node.setAttribute(key, value === true ? '' : value);
    }
    node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
    return node;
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
    // Catégories (voir catalogue.js)
    gamepad: 'M7 8h10a4.5 4.5 0 0 1 4.4 5.4l-.6 2.8a2.3 2.3 0 0 1-4 1L14.6 15H9.4l-2.2 2.2a2.3 2.3 0 0 1-4-1l-.6-2.8A4.5 4.5 0 0 1 7 8zM8 10.2v3M6.5 11.7h3M15.3 12.5h.01M17.5 10.8h.01',
    dice: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 8.5a.5.5 0 1 0 1 0a.5.5 0 1 0-1 0M11.5 12a.5.5 0 1 0 1 0a.5.5 0 1 0-1 0M15 15.5a.5.5 0 1 0 1 0a.5.5 0 1 0-1 0',
    heart: 'M12 19.5C6 15.5 3.5 12.3 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2c0 3.3-2.5 6.5-8.5 10.5z',
    bubble: 'M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4.5 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
    play: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM10 8.5l5.5 3.5-5.5 3.5z',
    code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14',
    bag: 'M5.5 8h13l1 12h-15zM8.5 8V7a3.5 3.5 0 0 1 7 0v1',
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

  const avatar = (email) => h('span', { class: 'avatar', color: email.color, 'aria-hidden': 'true' }, [...emailName(email)][0].toUpperCase());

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

  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      showToast(`${value} copié`);
    } catch {
      showToast('Le navigateur a refusé la copie.');
    }
  }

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
      firstTime && h('p', { class: 'hint' }, "Tout reste dans ce navigateur, rien n'est envoyé en ligne. N'y mets pas tes mots de passe : un gestionnaire est fait pour ça."));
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
      const label = `${column.name} : ${column.value}`;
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

  // Vue d'ensemble quittée en dernier (accueil ou tableau) : c'est là que ramène la flèche d'une plateforme.
  let overviewHref = '#/';

  // Catégorie affichée dans la liste ; null = toutes.
  let homeCategory = null;

  function accountCell(platform, email, account) {
    return h('li', {}, h('a', { class: 'cell', color: email.color, href: platformHref(platform.id, email.id), title: email.address },
      h('b', {}, account.username || 'Oui'),
      h('span', {}, emailName(email))));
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
              return { name: emailName(e), value: plural(accounts, 'compte'), parts: [['full', accounts]], href: emailHref(e.id), mark: h('i', { class: 'dot', color: e.color }) };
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

  // Case ouverte depuis le tableau, pour y revenir au même endroit.
  let openedTile = '';

  function tile(platform, email) {
    const { status, accounts } = Store.link(platform.id, email.id);
    const href = platformHref(platform.id, email.id);
    const names = accounts.map((a) => a.username || 'sans pseudo').join(', ');
    const label = { yes: names || 'compte', no: 'sans compte', unknown: 'à vérifier' }[status];
    return h('td', {}, h('a', {
      class: `tile ${{ yes: 'yes', no: 'dots', unknown: 'hatch' }[status]}`,
      color: email.color, href, title: label, 'aria-label': `${platform.name}, ${email.address} : ${label}`,
      onclick: () => { openedTile = href; },
    },
    status === 'yes' && [
      h('b', {}, accounts[0]?.username || 'Oui'),
      accounts.length > 1 && h('span', {}, `+${accounts.length - 1}`),
    ]));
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
                h('a', { class: 'column-name', href: emailHref(e.id), title: e.address },
                  avatar(e),
                  h('span', { class: 'person' }, h('b', {}, emailName(e)), h('span', {}, e.label ? e.address : `@${e.address.split('@')[1] ?? ''}`))))))),
            platformGroups().map((group) => h('tbody', {},
              h('tr', { class: 'table-group' }, h('th', { scope: 'rowgroup', colspan: emails.length + 1 },
                h('span', {}, icon(categoryIcon(group.category)), group.category))),
              group.platforms.map((p) => h('tr', {},
                h('th', { scope: 'row' }, h('a', { class: 'home-name', href: platformHref(p.id) }, logo(p.name, p.id), h('span', {}, p.name))),
                emails.map((e) => tile(p, e)))))))),
        legend([['hatch', 'à vérifier'], ['dots', 'sans compte']])),
    };
  }

  // --- Lignes modifiables ---

  // Une ligne = le lien entre une adresse et une plateforme.
  function linkRow(platform, email, who) {
    const entry = Store.link(platform.id, email.id);
    const accounts = entry.accounts.length
      ? entry.accounts.map((a) => ({ ...a }))
      : [{ username: '', note: '' }];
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
      h('legend', { class: 'visually-hidden' }, `Compte ${platform.name} avec ${email.address}`),
      [['yes', 'Oui'], ['no', 'Non'], ['unknown', '?']].map(([value, label]) => h('label', { title: value === 'unknown' ? 'À vérifier' : undefined },
        h('input', {
          type: 'radio', name: `${platform.id}/${email.id}`, value, checked: status === value,
          'aria-label': value === 'unknown' ? 'À vérifier' : undefined,
          onchange: () => { setStatus(value); commit(); },
        }),
        h('span', {}, label))));

    function accountLine(account, index) {
      const isLast = index === accounts.length - 1;
      return h('div', { class: 'account' },
        h('input', {
          type: 'text', class: 'username mono', value: account.username, placeholder: 'Pseudo',
          'aria-label': `Pseudo ${platform.name} pour ${email.address}`,
          autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 200,
          oninput: (event) => {
            account.username = event.target.value;
            if (account.username.trim() && status !== 'yes') setStatus('yes');
            commit();
          },
          // Entrée passe au pseudo suivant, pour remplir la liste d'une traite.
          onkeydown: (event) => {
            if (event.key !== 'Enter' || event.isComposing) return;
            const fields = [...main.querySelectorAll('.username')].filter((f) => f.offsetParent);
            fields[fields.indexOf(event.target) + 1]?.focus();
          },
        }),
        h('input', {
          type: 'text', class: 'note', value: account.note, placeholder: 'Note',
          'aria-label': `Note sur le compte ${platform.name} de ${email.address}`,
          autocomplete: 'off', maxlength: 500,
          oninput: (event) => { account.note = event.target.value; commit(); },
        }),
        accounts.length > 1 && iconButton('close', `Retirer le compte ${account.username || 'sans pseudo'}`, () => {
          accounts.splice(index, 1);
          renderAccounts();
          commit();
          accountBox.querySelector('.username').focus();
        }),
        isLast && iconButton('plus', `Ajouter un autre compte ${platform.name} avec ${email.address}`, () => {
          accounts.push({ username: '', note: '' });
          renderAccounts();
          [...accountBox.querySelectorAll('.username')].at(-1).focus();
        }));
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
    const backLabel = overviewHref === '#/tableau' ? 'Retour au tableau' : 'Retour à tous mes comptes';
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
              h('a', { href: emailHref(e.id), title: e.address }, h('b', {}, emailName(e)), h('span', {}, e.address)),
              iconButton('copy', `Copier ${e.address}`, () => copy(e.address)))))),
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
      name: emailName(email),
      head: pageHead({
        before: avatar(email),
        title: emailName(email),
        hint: email.address,
        actions: [
          h('button', { type: 'button', class: 'button', onclick: () => copy(email.address) }, "Copier l'adresse"),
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
          showToast(`${twin.address} est déjà dans ta liste.`);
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
        onclick: () => withUndo(`${email.address} supprimée`, () => Store.removeEmail(email.id), '#/'),
      }, 'Supprimer')));
  }

  // --- Recherche ---

  function viewSearch(query) {
    const results = Store.search(query);
    return {
      name: 'Recherche',
      head: pageHead({
        title: results.length ? plural(results.length, 'compte trouvé', 'comptes trouvés') : 'Aucun compte trouvé',
        hint: `pour « ${query} »`,
      }),
      body: h('section', { class: 'panel' }, results.length
        ? h('ul', { class: 'results' }, results.map(({ platform, email, account }) => h('li', {},
          h('a', { href: platformHref(platform.id, email.id) },
            logo(platform.name, platform.id),
            h('span', {}, h('b', {}, platform.name), account.note && h('small', {}, account.note)),
            h('span', { class: 'cell', color: email.color }, h('b', {}, account.username || 'Oui'), h('span', {}, emailName(email))),
            h('span', { class: 'result-address' }, email.address)))))
        : h('p', { class: 'lead' }, 'Rien ne correspond parmi les comptes que tu as notés. Il est peut-être encore marqué « ? ».')),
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
      h('p', { class: 'hint' }, "Pour passer sur un autre appareil : télécharge ici, restaure là-bas. Restaurer remplace tout ce qui est dans le navigateur."),
      emails.length > 0 && h('div', { class: 'danger-zone' },
        h('button', {
          type: 'button', class: 'button danger',
          onclick: () => withUndo('Tout est effacé', Store.clear, '#/'),
        }, 'Tout effacer')));
    return { name: 'Sauvegarde', head: pageHead({ title: 'Sauvegarde' }), body };
  }

  // --- Menu et colonne des adresses ---

  function emailItem(email, current) {
    const { accounts } = Store.emailTally(email.id);
    return h('li', {},
      h('a', { href: emailHref(email.id), title: email.address, 'aria-current': current ? 'page' : undefined },
        avatar(email),
        h('span', { class: 'person' }, h('b', {}, emailName(email)), h('span', {}, email.address)),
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
    const searching = Boolean(searchBox.value.trim());
    const setup = !emails.length || !platforms.length;
    document.body.classList.toggle('setup', setup);
    // Le tableau a déjà une colonne par adresse : il prend toute la largeur.
    document.body.classList.toggle('wide', !setup && view === 'tableau');
    $('data-link').classList.toggle('needs-backup', emails.length > 0 && changedSinceBackup);

    const views = ['tableau', 'donnees', 'adresses', 'ajouter-adresses', 'ajouter-plateformes'];
    for (const anchor of document.querySelectorAll('.rail [data-view]')) {
      const current = anchor.dataset.view === (views.includes(view) ? view : '');
      if (current && !searching) anchor.setAttribute('aria-current', 'page');
      else anchor.removeAttribute('aria-current');
    }
    $('side-emails').replaceChildren(...emails.map((e) => emailItem(e, !searching && view === 'adresses' && id === e.id)));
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
    if (!emails.length) return viewAddEmails(true);
    if (view === 'ajouter-adresses') return viewAddEmails(false);
    if (!platforms.length) return viewAddPlatforms(true);
    if (view === 'ajouter-plateformes') return viewAddPlatforms(false);
    const platform = view === 'plateformes' && Store.platform(id);
    if (platform) return viewPlatform(platform);
    const email = view === 'adresses' && Store.email(id);
    if (email) return viewEmail(email);
    if (view === 'tableau') return viewTable();
    return viewHome();
  }

  function render() {
    refreshPage = () => {};
    const query = searchBox.value.trim();
    const { name, head, body } = query ? viewSearch(query) : currentView(route());
    document.title = `${name} · cpts`;
    $('head').replaceChildren(head);
    main.replaceChildren(...[body].flat());
    renderSide();
  }

  function onNavigate() {
    searchBox.value = '';
    render();
    $('side-emails').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    window.scrollTo(0, 0);
    const { view, extra } = route();
    const row = extra && [...main.querySelectorAll('.row')].find((r) => r.dataset.email === extra);
    const opened = view === 'tableau' && [...main.querySelectorAll('.tile')].find((t) => t.getAttribute('href') === openedTile);
    if (row) {
      row.classList.add('target');
      row.scrollIntoView({ block: 'center' });
      const field = row.querySelector('.username');
      (field.offsetParent ? field : row.querySelector('input:checked')).focus({ preventScroll: true });
    } else if (opened) {
      openedTile = '';
      opened.scrollIntoView({ block: 'center', inline: 'center' });
      opened.focus({ preventScroll: true });
    } else {
      $('head').querySelector('h1').focus({ preventScroll: true });
    }
  }

  window.addEventListener('hashchange', onNavigate);
  searchBox.addEventListener('input', render);
  document.addEventListener('click', (event) => {
    // Cliquer sur le lien de la page déjà affichée ne change pas l'URL : on quitte quand même la recherche.
    const anchor = event.target.closest('a[href^="#"]');
    if (anchor && anchor.getAttribute('href') === (location.hash || '#/') && searchBox.value) onNavigate();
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
      searchBox.value = '';
      render();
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

  Store.load();
  render();
})();
