'use strict';

// Plateformes proposées au départ. Pour en ajouter une à la liste de base,
// il suffit d'écrire son nom dans la bonne catégorie.
// (Les plateformes absentes d'ici peuvent aussi être créées depuis le site.)
const CATALOGUE = [
  {
    category: 'Lanceurs et consoles',
    names: [
      'Steam', 'Epic Games', 'Riot Games', 'Battle.net', 'EA', 'Ubisoft Connect',
      'Rockstar Games', 'GOG', 'Xbox', 'PlayStation', 'Nintendo', 'itch.io',
    ],
  },
  {
    category: 'Jeux',
    names: [
      'Minecraft', 'Roblox', 'Brawl Stars', 'Clash Royale', 'Clash of Clans',
      'Pokémon GO', 'HoYoverse', 'osu!', 'FACEIT', 'Chess.com', 'Lichess', 'Wargaming',
    ],
  },
  {
    category: 'Réseaux sociaux',
    names: [
      'Instagram', 'TikTok', 'Snapchat', 'X (Twitter)', 'Facebook', 'Threads',
      'Bluesky', 'Reddit', 'Pinterest', 'LinkedIn', 'BeReal',
    ],
  },
  {
    category: 'Discussion',
    names: ['Discord', 'WhatsApp', 'Telegram', 'Signal', 'TeamSpeak'],
  },
  {
    category: 'Vidéo et musique',
    names: [
      'YouTube', 'Twitch', 'Kick', 'Netflix', 'Disney+', 'Prime Video',
      'Crunchyroll', 'ADN', 'Canal+', 'Spotify', 'Deezer', 'SoundCloud',
    ],
  },
  {
    category: 'Création, code et outils',
    names: [
      'GitHub', 'GitLab', 'Figma', 'Canva', 'Adobe', 'Notion', 'ChatGPT', 'Claude',
      'Microsoft', 'Apple', 'Dropbox', 'MEGA',
    ],
  },
  {
    category: 'Achats',
    names: [
      'Amazon', 'PayPal', 'Vinted', 'Leboncoin', 'eBay', 'AliExpress',
      'Instant Gaming', 'Fnac', 'Cdiscount', 'Uber Eats',
    ],
  },
];
