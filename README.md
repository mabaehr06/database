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
| `catalogue.js` | Plateformes proposées, rangées par catégorie, à compléter librement |
| `logos.js` | Logos des plateformes, issus de [Simple Icons](https://simpleicons.org) (CC0). Sans logo, le site affiche les initiales |
| `store.js` | Données : lecture, enregistrement, recherche, import et export |
| `app.js` | Affichage et navigation |
| `display.js` | Réglages d'accessibilité et du mode secret |
| `secret.js` | Mode secret : raccourcit les adresses et les pseudos affichés |
| `vault.js` | Coffre des mots de passe : chiffrement et ouverture |
| `style.css` | Apparence |
| `fonts/` | Police [Urbanist](https://github.com/coreyhu/Urbanist), licence OFL |

## Mots de passe

Les mots de passe sont chiffrés dans le navigateur avec Web Crypto : AES-GCM 256 bits, et une clé tirée du mot de passe principal avec PBKDF2-SHA-256 (1 000 000 d'itérations). Le mot de passe principal n'est enregistré nulle part : s'il est oublié, les mots de passe sont perdus.

Le chiffrement protège les données enregistrées et les sauvegardes. Il ne protège pas d'un appareil infecté ou d'une extension malveillante pendant que le coffre est ouvert.

## Sauvegardes

Les fichiers `cpts-sauvegarde-*.json` contiennent tes adresses, tes pseudos et tes mots de passe chiffrés. Ils sont exclus par `.gitignore` pour ne pas finir dans un dépôt public par accident.
