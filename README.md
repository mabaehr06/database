# cpts

Un site pour se rappeler quelle adresse mail est reliée à quel compte, sur quelle plateforme et avec quel pseudo.

Le site est statique (HTML, CSS et JavaScript, sans dépendance ni compilation). Les données restent dans le `localStorage` du navigateur : rien n'est envoyé en ligne et rien n'est écrit dans ce dépôt.

## Mettre en ligne

Sur GitHub : **Settings → Pages → Deploy from a branch**, puis branche `main` et dossier `/ (root)`.

## Essayer en local

```bash
python3 -m http.server 4173
```

Puis ouvrir <http://localhost:4173>. Les données saisies en local ne suivent pas sur le site en ligne : pour les transférer, utiliser la page **Sauvegarde**.

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `catalogue.js` | Liste des plateformes proposées, à compléter librement |
| `store.js` | Données : lecture, enregistrement, recherche, import et export |
| `app.js` | Affichage et navigation |
| `style.css` | Apparence, en clair et en sombre |

## Sauvegardes

Les fichiers `cpts-sauvegarde-*.json` contiennent tes adresses et tes pseudos. Ils sont exclus par `.gitignore` pour ne pas finir dans un dépôt public par accident.
