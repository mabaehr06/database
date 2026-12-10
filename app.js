'use strict';

(() => {
  const $ = (id) => document.getElementById(id);
  const main = $('main');
  const searchBox = $('search');
  const toast = $('toast');

  // --- Petits outils ---

  // Crée un élément. Les textes passent toujours par des nœuds texte, jamais par innerHTML.
  function h(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (key === 'color') node.style.setProperty('--hue', `var(--hue-${value})`);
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
        visit('#/tableau');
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

    return h('section', { class: 'page narrow' },
      firstTime
        ? [
          h('h1', { tabindex: '-1' }, 'Quelle adresse est reliée à quel compte ?'),
          h('p', { class: 'lead' }, "Commence par lister toutes tes adresses mail. Ensuite tu choisiras les plateformes que tu utilises, puis tu noteras qui a un compte où."),
        ]
        : h('h1', { tabindex: '-1' }, 'Ajouter des adresses'),
      h('form', {
        class: 'stack',
        onsubmit: (event) => {
          event.preventDefault();
          const fresh = refresh();
          if (!fresh.length) return;
          Store.addEmails(fresh);
          navigator.storage?.persist?.();
          visit(Store.state.platforms.length ? '#/adresses' : '#/ajouter-plateformes');
        },
      },
      h('label', { for: 'emails-input' }, 'Tes adresses mail'),
      area, hint,
      h('div', { class: 'actions' },
        submit,
        firstTime
          ? backupPicker("J'ai déjà une sauvegarde", 'button')
          : h('a', { class: 'button', href: '#/adresses' }, 'Retour'))),
      firstTime && h('p', { class: 'hint' }, "Tout reste dans ce navigateur, rien n'est envoyé en ligne. N'y mets pas tes mots de passe : un gestionnaire est fait pour ça."));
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
        h('span', {}, name));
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

    return h('section', { class: 'page' },
      h('h1', { tabindex: '-1' }, firstTime ? 'Où as-tu des comptes ?' : 'Ajouter des plateformes'),
      firstTime && h('p', { class: 'lead' }, "Coche tout ce que tu utilises, même si tu ne sais plus avec quelle adresse. Tu pourras en ajouter d'autres plus tard."),
      h('form', {
        class: 'stack',
        onsubmit: (event) => {
          event.preventDefault();
          if (!chosen.size) return;
          const added = Store.addPlatforms([...chosen.values()]);
          const first = Store.state.platforms.find((p) => added.includes(p.id));
          visit(first ? platformHref(first.id) : '#/plateformes');
        },
      },
      h('label', { for: 'platform-filter', class: 'visually-hidden' }, 'Filtrer les plateformes'),
      filter, list,
      h('div', { class: 'actions sticky' },
        submit,
        !firstTime && h('a', { class: 'button', href: '#/plateformes' }, 'Retour'))));
  }

  // --- Tableau complet ---

  function tableCell(platform, email) {
    const entry = Store.link(platform.id, email.id);
    const names = entry.accounts.map((a) => a.username).filter(Boolean);
    const state = { yes: 'compte', no: 'pas de compte', unknown: 'à vérifier' }[entry.status];
    const shown = {
      yes: names.length ? names[0] : 'Oui',
      no: '–',
      unknown: '?',
    }[entry.status];
    return h('td', {},
      h('a', {
        class: `cell ${entry.status}`,
        color: email.color,
        href: platformHref(platform.id, email.id),
        title: entry.status === 'yes' && names.length ? names.join(', ') : undefined,
        'aria-label': `${platform.name}, ${email.address} : ${entry.status === 'yes' && names.length ? names.join(', ') : state}`,
      },
      h('span', { class: names.length && entry.status === 'yes' ? 'mono' : undefined }, shown),
      entry.status === 'yes' && names.length > 1 && h('small', {}, `+${names.length - 1}`)));
  }

  function viewTable() {
    const { emails, platforms } = Store.state;
    const total = Store.fullTally();
    return h('section', { class: 'page wide' },
      h('div', { class: 'page-head' },
        h('div', {},
          h('h1', { tabindex: '-1' }, 'Tableau'),
          h('p', { class: 'hint' },
            `${plural(total.accounts, 'compte')} sur ${plural(platforms.length, 'plateforme')}`,
            total.unknown ? `, ${total.unknown} à vérifier` : ', tout est vérifié')),
        h('div', { class: 'actions' },
          h('a', { class: 'button', href: '#/ajouter-plateformes' }, 'Ajouter des plateformes'),
          h('a', { class: 'button', href: '#/ajouter-adresses' }, 'Ajouter des adresses'))),
      h('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Comptes par plateforme et par adresse' },
        h('table', {},
          h('thead', {}, h('tr', {},
            h('th', { scope: 'col', class: 'corner' }, h('span', { class: 'visually-hidden' }, 'Plateforme')),
            emails.map((e) => h('th', { scope: 'col' },
              h('a', { class: 'col-head', color: e.color, href: emailHref(e.id), title: e.address },
                h('span', { class: 'who' }, h('i', { class: 'dot' }), h('b', {}, emailName(e))),
                h('small', {}, e.label ? e.address : `@${e.address.split('@')[1] ?? ''}`)))))),
          h('tbody', {}, platforms.map((p) => h('tr', {},
            h('th', { scope: 'row' }, h('a', { href: platformHref(p.id) }, p.name)),
            emails.map((e) => tableCell(p, e))))))));
  }

  // --- Liste + détail (par plateforme ou par adresse) ---

  function sideItem(href, current, content, tally, color) {
    return h('li', {},
      h('a', { href, color, 'aria-current': current ? 'page' : undefined },
        h('span', { class: 'side-name' }, content),
        tally.unknown > 0 && h('span', { class: 'todo', title: `${tally.unknown} à vérifier` }, `${tally.unknown} ?`),
        h('span', { class: 'count', title: plural(tally.accounts, 'compte') }, tally.accounts ? String(tally.accounts) : '')));
  }

  function sideList(kind, currentId) {
    if (kind === 'plateformes') {
      return h('ul', { class: 'side-list' }, Store.state.platforms.map((p) =>
        sideItem(platformHref(p.id), p.id === currentId, p.name, Store.platformTally(p.id))));
    }
    return h('ul', { class: 'side-list' }, Store.state.emails.map((e) =>
      sideItem(emailHref(e.id), e.id === currentId,
        [h('i', { class: 'dot' }), h('span', { title: e.address }, emailName(e))], Store.emailTally(e.id), e.color)));
  }

  function splitView(kind, currentId, explicit, detail) {
    const isPlatforms = kind === 'plateformes';
    return h('div', { class: `split ${explicit ? 'on-detail' : 'on-list'}` },
      h('aside', { 'aria-label': isPlatforms ? 'Mes plateformes' : 'Mes adresses' },
        h('div', { id: 'side' }, sideList(kind, currentId)),
        h('a', { class: 'button', href: isPlatforms ? '#/ajouter-plateformes' : '#/ajouter-adresses' },
          isPlatforms ? 'Ajouter des plateformes' : 'Ajouter des adresses')),
      h('section', { class: 'detail' },
        h('a', { class: 'back', href: `#/${kind}` }, isPlatforms ? '← Plateformes' : '← Adresses'),
        detail));
  }

  // Une ligne = le lien entre une adresse et une plateforme.
  function linkRow(platform, email, who, onChange) {
    const entry = Store.link(platform.id, email.id);
    const key = `${platform.id}/${email.id}`;
    const accounts = entry.accounts.length
      ? entry.accounts.map((a) => ({ ...a }))
      : [{ username: '', note: '' }];
    let status = entry.status;

    const row = h('li', { class: 'row', 'data-status': status, 'data-email': email.id, color: email.color });
    const accountBox = h('div', { class: 'accounts' });

    function commit() {
      Store.setLink(platform.id, email.id, status, accounts);
      onChange();
    }

    function setStatus(value) {
      status = value;
      row.dataset.status = value;
      for (const radio of row.querySelectorAll('input[type=radio]')) radio.checked = radio.value === value;
    }

    const radios = h('fieldset', { class: 'state' },
      h('legend', { class: 'visually-hidden' }, `Compte ${platform.name} avec ${email.address}`),
      [['yes', 'Oui'], ['no', 'Non'], ['unknown', '?']].map(([value, label]) => h('label', { title: value === 'unknown' ? 'À vérifier' : undefined },
        h('input', {
          type: 'radio', name: key, value, checked: status === value,
          'aria-label': value === 'unknown' ? 'À vérifier' : undefined,
          onchange: () => { setStatus(value); commit(); },
        }),
        h('span', {}, label))));

    function renderAccounts() {
      accountBox.replaceChildren(
        ...accounts.map((account, index) => h('div', { class: 'account' },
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
              const fields = [...row.parentElement.querySelectorAll('.username')].filter((f) => f.offsetParent);
              fields[fields.indexOf(event.target) + 1]?.focus();
            },
          }),
          h('input', {
            type: 'text', class: 'note', value: account.note, placeholder: 'Note',
            'aria-label': `Note sur le compte ${platform.name} de ${email.address}`,
            autocomplete: 'off', maxlength: 500,
            oninput: (event) => { account.note = event.target.value; commit(); },
          }),
          accounts.length > 1 && h('button', {
            type: 'button', class: 'icon', title: 'Retirer ce compte', 'aria-label': `Retirer le compte ${account.username || 'sans pseudo'}`,
            onclick: () => {
              accounts.splice(index, 1);
              renderAccounts();
              commit();
              accountBox.querySelector('.username').focus();
            },
          }, '×'))),
        h('button', {
          type: 'button', class: 'link more',
          onclick: () => {
            accounts.push({ username: '', note: '' });
            renderAccounts();
            [...accountBox.querySelectorAll('.username')].at(-1).focus();
          },
        }, 'Ajouter un autre compte'));
    }
    renderAccounts();

    row.append(who, radios, accountBox, h('p', { class: 'none' }, 'Pas de compte'));
    return row;
  }

  function editPanel(summary, buildForm) {
    const panel = h('details', { class: 'edit' }, h('summary', { class: 'button' }, summary));
    panel.append(buildForm());
    return panel;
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

  function viewPlatform(platform, explicit) {
    const { emails, platforms } = Store.state;
    const remaining = remainingButton(emails.map((e) => [platform.id, e.id]));
    const summary = h('p', { class: 'hint' });

    function refresh(first) {
      const tally = Store.platformTally(platform.id);
      summary.textContent = tally.accounts ? plural(tally.accounts, 'compte') : 'Aucun compte noté';
      remaining.refresh(tally.unknown);
      if (!first) $('side').replaceChildren(sideList('plateformes', platform.id));
    }
    refresh(true);

    const next = platforms[platforms.indexOf(platform) + 1];
    return splitView('plateformes', platform.id, explicit, [
      h('div', { class: 'page-head' },
        h('div', {}, h('h1', { tabindex: '-1' }, platform.name), summary),
        h('div', { class: 'actions' },
          editPanel('Renommer', () => {
            const name = h('input', { type: 'text', value: platform.name, required: true, maxlength: 200, 'aria-label': 'Nom de la plateforme' });
            return h('form', {
              class: 'panel',
              onsubmit: (event) => {
                event.preventDefault();
                const value = name.value.trim();
                const twin = Store.findPlatform(value);
                if (!value) return;
                if (twin && twin !== platform) {
                  showToast(`${twin.name} est déjà dans ta liste.`);
                  return;
                }
                Store.renamePlatform(platform.id, value);
                render();
              },
            }, name, h('button', { class: 'button primary' }, 'Enregistrer'));
          }),
          h('button', {
            type: 'button', class: 'button danger',
            onclick: () => withUndo(`${platform.name} supprimé`, () => Store.removePlatform(platform.id), '#/plateformes'),
          }, 'Supprimer'))),
      h('ul', { class: 'rows' }, emails.map((e) => linkRow(platform, e,
        h('div', { class: 'row-who' },
          h('i', { class: 'dot' }),
          h('a', { href: emailHref(e.id), title: e.address },
            e.label && h('b', {}, e.label),
            h('span', { class: 'mono' }, e.address)),
          h('button', { type: 'button', class: 'link copy', 'aria-label': `Copier ${e.address}`, onclick: () => copy(e.address) }, 'Copier')),
        refresh))),
      h('div', { class: 'actions spread' },
        remaining,
        next && h('a', { class: 'button primary', href: platformHref(next.id) }, `Suivante : ${next.name}`)),
      sheetImport(platform),
    ]);
  }

  function sheetImport(platform) {
    const result = h('div', { 'aria-live': 'polite' });
    const area = h('textarea', { rows: 5, class: 'mono', spellcheck: 'false', id: 'sheet-input', placeholder: 'mail\tcompte ?\tusername' });
    area.addEventListener('input', () => {
      const { rows, error } = Store.parseSheet(area.value);
      if (error === 'headers') {
        result.replaceChildren(h('p', { class: 'hint' }, "Je ne trouve pas de colonne « mail ». Copie aussi la ligne des titres."));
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
          onclick: () => withUndo(`${plural(rows.length, 'ligne importée', 'lignes importées')}`, () => Store.importSheet(platform.id, rows), location.hash),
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

  function viewEmail(email, explicit) {
    const { platforms } = Store.state;
    const remaining = remainingButton(platforms.map((p) => [p.id, email.id]));
    const summary = h('p', { class: 'hint' });

    function refresh(first) {
      const tally = Store.emailTally(email.id);
      summary.textContent = tally.accounts ? plural(tally.accounts, 'compte') : 'Aucun compte noté';
      remaining.refresh(tally.unknown);
      if (!first) $('side').replaceChildren(sideList('adresses', email.id));
    }
    refresh(true);

    return splitView('adresses', email.id, explicit, [
      h('div', { class: 'page-head', color: email.color },
        h('div', {},
          h('h1', { tabindex: '-1', class: 'address' }, h('i', { class: 'dot' }), email.label || email.address),
          email.label && h('p', { class: 'mono' }, email.address),
          summary),
        h('div', { class: 'actions' },
          h('button', { type: 'button', class: 'button', onclick: () => copy(email.address) }, 'Copier'),
          editPanel('Modifier', () => emailForm(email)),
          h('button', {
            type: 'button', class: 'button danger',
            onclick: () => withUndo(`${email.address} supprimée`, () => Store.removeEmail(email.id), '#/adresses'),
          }, 'Supprimer'))),
      h('ul', { class: 'rows' }, platforms.map((p) => linkRow(p, email,
        h('div', { class: 'row-who' }, h('a', { href: platformHref(p.id) }, h('b', {}, p.name))),
        refresh))),
      h('div', { class: 'actions' }, remaining),
    ]);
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
      class: 'panel stack',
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
    h('button', { class: 'button primary' }, 'Enregistrer'));
  }

  // --- Recherche ---

  function viewSearch(query) {
    const results = Store.search(query);
    return h('section', { class: 'page' },
      h('h1', {}, results.length ? plural(results.length, 'compte trouvé', 'comptes trouvés') : 'Aucun compte trouvé'),
      results.length
        ? h('ul', { class: 'results' }, results.map(({ platform, email, account }) => h('li', {},
          h('a', { href: platformHref(platform.id, email.id), color: email.color },
            h('b', {}, platform.name),
            h('span', { class: 'mono' }, account.username || '(pas de pseudo noté)'),
            h('span', { class: 'who' }, h('i', { class: 'dot' }), h('span', { class: 'mono' }, email.address)),
            account.note && h('small', {}, account.note)))))
        : h('p', { class: 'lead' }, `Rien ne correspond à « ${query} » parmi les comptes que tu as notés. Il est peut-être encore marqué « ? ».`));
  }

  // --- Sauvegarde ---

  function viewData() {
    const { lastBackup, changedSinceBackup, emails } = Store.state;
    const when = lastBackup && new Date(lastBackup).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
    let status = "Tu n'as pas encore fait de sauvegarde.";
    if (when) status = `Dernière sauvegarde : ${when}. ${changedSinceBackup ? 'Tu as fait des modifications depuis.' : 'Elle est à jour.'}`;
    return h('section', { class: 'page narrow' },
      h('h1', { tabindex: '-1' }, 'Sauvegarde'),
      h('p', { class: 'lead' }, "Tes données sont enregistrées dans ce navigateur, sur cet appareil, et nulle part ailleurs. Si tu vides les données du navigateur, elles disparaissent : garde un fichier de côté."),
      h('p', {}, emails.length ? status : "Il n'y a encore rien à sauvegarder."),
      h('div', { class: 'actions' },
        emails.length > 0 && h('button', { type: 'button', class: 'button primary', onclick: downloadBackup }, 'Télécharger une sauvegarde'),
        backupPicker('Restaurer un fichier', 'button')),
      h('p', { class: 'hint' }, "Pour passer sur un autre appareil : télécharge ici, restaure là-bas. Restaurer remplace tout ce qui est dans le navigateur."),
      emails.length > 0 && h('div', { class: 'danger-zone' },
        h('button', {
          type: 'button', class: 'button danger',
          onclick: () => withUndo('Tout est effacé', Store.clear, '#/tableau'),
        }, 'Tout effacer')));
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
    if (view === 'donnees') return ['donnees', 'Sauvegarde', viewData()];
    if (!emails.length) return ['', 'Bienvenue', viewAddEmails(true)];
    if (view === 'ajouter-adresses') return ['adresses', 'Ajouter des adresses', viewAddEmails(false)];
    if (!platforms.length) return ['', 'Choisir les plateformes', viewAddPlatforms(true)];
    if (view === 'ajouter-plateformes') return ['plateformes', 'Ajouter des plateformes', viewAddPlatforms(false)];
    if (view === 'plateformes') {
      const found = Store.platform(id);
      const shown = found ?? platforms[0];
      return ['plateformes', found ? found.name : 'Plateformes', viewPlatform(shown, Boolean(found))];
    }
    if (view === 'adresses') {
      const found = Store.email(id);
      const shown = found ?? emails[0];
      return ['adresses', found ? found.address : 'Adresses', viewEmail(shown, Boolean(found))];
    }
    return ['tableau', 'Tableau', viewTable()];
  }

  function refreshBackupBadge() {
    $('data-link').classList.toggle('needs-backup', Store.state.emails.length > 0 && Store.state.changedSinceBackup);
  }

  function render() {
    const query = searchBox.value.trim();
    const [tab, title, content] = query ? ['', 'Recherche', viewSearch(query)] : currentView(route());
    const ready = Store.state.emails.length > 0 && Store.state.platforms.length > 0;
    $('tabs').hidden = !ready;
    searchBox.hidden = !ready;
    for (const anchor of document.querySelectorAll('[data-tab]')) {
      if (anchor.dataset.tab === tab) anchor.setAttribute('aria-current', 'page');
      else anchor.removeAttribute('aria-current');
    }
    refreshBackupBadge();
    document.title = `${title} · cpts`;
    main.replaceChildren(content);
  }

  function onNavigate() {
    searchBox.value = '';
    render();
    window.scrollTo(0, 0);
    const { extra } = route();
    const row = extra && [...main.querySelectorAll('.row')].find((r) => r.dataset.email === extra);
    if (row) {
      row.classList.add('target');
      row.scrollIntoView({ block: 'center' });
      const field = row.querySelector('.username');
      (field.offsetParent ? field : row.querySelector('input:checked')).focus({ preventScroll: true });
    } else {
      main.querySelector('h1')?.focus({ preventScroll: true });
      // Dans la liste de gauche, garder l'élément courant visible.
      main.querySelector('#side [aria-current]')?.scrollIntoView({ block: 'nearest' });
    }
  }

  window.addEventListener('hashchange', onNavigate);
  searchBox.addEventListener('input', render);
  // Cliquer sur le lien de la page déjà affichée ne change pas l'URL : on quitte quand même la recherche.
  document.addEventListener('click', (event) => {
    const anchor = event.target.closest('a[href^="#"]');
    if (anchor && anchor.getAttribute('href') === location.hash && searchBox.value) onNavigate();
  });
  document.addEventListener('keydown', (event) => {
    const typing = event.target.closest('input, textarea');
    if (event.key === '/' && !typing && !searchBox.hidden) {
      event.preventDefault();
      searchBox.focus();
    } else if (event.key === 'Escape' && event.target === searchBox) {
      searchBox.value = '';
      render();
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
    refreshBackupBadge();
    if (!ok) showToast("Le navigateur refuse d'enregistrer. Télécharge une sauvegarde avant de fermer la page.");
  });

  Store.load();
  render();
})();
