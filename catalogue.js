'use strict';

// Plateformes proposées au départ. Pour en ajouter une à la liste de base,
// il suffit d'écrire son nom dans la bonne catégorie.
// (Les plateformes absentes d'ici peuvent aussi être créées depuis le site.)
const CATALOGUE = [
  {
    category: 'Lanceurs et consoles',
    icon: 'gamepad',
    names: [
      'Steam', 'Epic Games', 'Riot Games', 'Battle.net', 'EA', 'Ubisoft Connect',
      'Rockstar Games', 'GOG', 'Xbox', 'PlayStation', 'Nintendo', 'itch.io',
    ],
  },
  {
    category: 'Jeux',
    icon: 'dice',
    names: [
      'Minecraft', 'Roblox', 'Brawl Stars', 'Clash Royale', 'Clash of Clans',
      'Pokémon GO', 'HoYoverse', 'osu!', 'FACEIT', 'Chess.com', 'Lichess', 'Wargaming',
    ],
  },
  {
    category: 'Réseaux sociaux',
    icon: 'heart',
    names: [
      'Instagram', 'TikTok', 'Snapchat', 'X (Twitter)', 'Facebook', 'Threads',
      'Bluesky', 'Reddit', 'Pinterest', 'LinkedIn', 'BeReal',
    ],
  },
  {
    category: 'Discussion',
    icon: 'bubble',
    names: ['Discord', 'WhatsApp', 'Telegram', 'Signal', 'TeamSpeak'],
  },
  {
    category: 'Vidéo et musique',
    icon: 'play',
    names: [
      'YouTube', 'Twitch', 'Kick', 'Netflix', 'Disney+', 'Prime Video',
      'Crunchyroll', 'ADN', 'Canal+', 'Spotify', 'Deezer', 'SoundCloud',
    ],
  },
  {
    category: 'Création, code et outils',
    icon: 'code',
    names: [
      'GitHub', 'GitLab', 'Figma', 'Canva', 'Adobe', 'Notion', 'ChatGPT', 'Claude',
      'Microsoft', 'Apple', 'Dropbox', 'MEGA',
    ],
  },
  {
    category: 'Achats',
    icon: 'bag',
    names: [
      'Amazon', 'PayPal', 'Vinted', 'Leboncoin', 'eBay', 'AliExpress',
      'Instant Gaming', 'Fnac', 'Cdiscount', 'Uber Eats',
    ],
  },
];
