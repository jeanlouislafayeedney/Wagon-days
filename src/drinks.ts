// The 25 drinks, most popular first. Units are UK alcohol units for a typical serving.
export type Drink = { id: string; name: string; plural: string; units: number; icon: string };

const S = 'stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"';
const svg = (stroke: string, body: string, viewBox = '0 0 40 40') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" ${S} stroke="${stroke}">${body}</svg>`;

const PINT = (s: string, f: string, extra = '') =>
  `<path d="M10 9h20l-2 25a2 2 0 0 1-2 2H14a2 2 0 0 1-2-2Z" fill="${f}"/><path d="M10 9a4 4 0 0 1 5-4 5 5 0 0 1 9 0 4 4 0 0 1 6 4Z" fill="#fff"/>${extra}`;
const CAN = (f: string) => `<rect x="11" y="5" width="18" height="31" rx="4" fill="${f}"/><path d="M11 12h18M11 29h18"/>`;
const WINE = `<path d="M12 5h16c0 9-2 15-8 15S12 14 12 5Z"/><path d="M13 11h14c-.6 5-3 7.5-7 7.5S13.6 16 13 11Z" fill="#B8476A" stroke="none"/><path d="M20 20v12M14 35h12"/>`;
const BIGWINE = `<path d="M10 4h20c0 11-3 17-10 17S10 15 10 4Z"/><path d="M10.6 8h18.8c-.5 7-3.5 11.5-9.4 11.5S11.1 15 10.6 8Z" fill="#B8476A" stroke="none"/><path d="M20 21v11M13 35h14"/>`;
const WINEBOTTLE = (f: string) => `<path d="M17 3h6v9c4 2 5 4 5 7v15a2 2 0 0 1-2 2H14a2 2 0 0 1-2-2V19c0-3 1-5 5-7Z" fill="${f}"/><path d="M12 22h16v8H12Z" fill="#fff"/>`;
const SPIRITBOTTLE = (f: string) => `<path d="M16 3h8v7c3 1 4 3 4 6v18a2 2 0 0 1-2 2H14a2 2 0 0 1-2-2V16c0-3 1-5 4-6Z" fill="${f}"/><path d="M12 20h16v8H12Z" fill="#fff"/>`;
const SHORT = (fill: string) => `<path d="M13 14h14l-2 20H15Z"/><path d="M14.2 26h11.6l-.8 8H15Z" fill="${fill}" stroke="none"/>`;

export const DRINKS: Drink[] = [
  { id: 'pint', name: 'Pint of beer', plural: 'pints of beer', units: 2.3, icon: svg('#C97F12', PINT('#C97F12', '#F7E4C3')) },
  { id: 'wine', name: 'Glass of wine', plural: 'glasses of wine', units: 2.3, icon: svg('#8E2A4A', WINE) },
  { id: 'bottle', name: 'Bottle of beer', plural: 'bottles of beer', units: 1.7, icon: svg('#7A5A1E', `<path d="M17 3h6v8l3 5v19a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2V16l3-5Z" fill="#D9B46A"/><path d="M14 22h12v7H14Z" fill="#fff"/>`) },
  { id: 'can', name: 'Can of beer', plural: 'cans of beer', units: 2.2, icon: svg('#3D6B8C', CAN('#BFD7E8')) },
  { id: 'bigwine', name: 'Large glass of wine', plural: 'large glasses of wine', units: 3.3, icon: svg('#8E2A4A', BIGWINE) },
  { id: 'single', name: 'Single spirit', plural: 'single spirits', units: 1, icon: svg('#5B6E7A', SHORT('#E0B46A')) },
  { id: 'double', name: 'Double spirit', plural: 'double spirits', units: 2, icon: svg('#5B6E7A', `<path d="M11 12h18l-2 22H13Z"/><path d="M11.9 21h16.2l-1.1 13H13Z" fill="#E0B46A" stroke="none"/>`) },
  { id: 'gin', name: 'Gin & tonic', plural: 'gin & tonics', units: 1, icon: svg('#3A8C8C', `<path d="M11 8h18l-2 26a2 2 0 0 1-2 2H15a2 2 0 0 1-2-2Z" fill="#DDF1F1"/><circle cx="22" cy="18" r="4" fill="#9BC53D" stroke="none"/><path d="M15 26h10"/>`) },
  { id: 'cider', name: 'Pint of cider', plural: 'pints of cider', units: 2.6, icon: svg('#5F8A1E', `<path d="M10 9h20l-2 25a2 2 0 0 1-2 2H14a2 2 0 0 1-2-2Z" fill="#E4EFC4"/><circle cx="20" cy="22" r="5" fill="#9BC53D"/><path d="M20 17v-3"/>`) },
  { id: 'fizz', name: 'Glass of prosecco', plural: 'glasses of prosecco', units: 1.4, icon: svg('#B08A2E', `<path d="M15 4h10l-1 15a4 4 0 0 1-8 0Z" fill="#F5E6B0"/><path d="M20 23v10M15 35h10"/>`) },
  { id: 'cocktail', name: 'Cocktail', plural: 'cocktails', units: 2, icon: svg('#2D5FD8', `<path d="M7 9h26L20 22Z"/><path d="M11 13h18l-9 9Z" fill="#7FA3FF" stroke="none"/><path d="M20 22v11M14 34h12M26 5l3 6"/><circle cx="30" cy="9" r="3" fill="#E35D5D" stroke="none"/>`) },
  { id: 'winebottle', name: 'Bottle of wine', plural: 'bottles of wine', units: 9.8, icon: svg('#5E1C33', WINEBOTTLE('#8E2A4A')) },
  { id: 'half', name: 'Half pint of beer', plural: 'half pints of beer', units: 1.1, icon: svg('#C97F12', PINT('#C97F12', '#F7E4C3'), '-6 -10 52 52') },
  { id: 'smallwine', name: 'Small glass of wine', plural: 'small glasses of wine', units: 1.6, icon: svg('#8E2A4A', WINE, '-5 -6 50 50') },
  { id: 'cancider', name: 'Can of cider', plural: 'cans of cider', units: 2, icon: svg('#5F8A1E', CAN('#E4EFC4')) },
  { id: 'stout', name: 'Pint of stout', plural: 'pints of stout', units: 2.4, icon: svg('#3B2A1E', PINT('#3B2A1E', '#4A3426')) },
  { id: 'strong', name: 'Pint of strong lager', plural: 'pints of strong lager', units: 3, icon: svg('#A0611A', PINT('#A0611A', '#E9C27A')) },
  { id: 'seltzer', name: 'Hard seltzer', plural: 'hard seltzers', units: 1.5, icon: svg('#2E8C88', CAN('#D4F1EE')) },
  { id: 'alcopop', name: 'Alcopop', plural: 'alcopops', units: 1.4, icon: svg('#C2417E', `<path d="M17 3h6v7l3 4v21a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2V14l3-4Z" fill="#F7C6DD"/>`) },
  { id: 'proseccobottle', name: 'Bottle of prosecco', plural: 'bottles of prosecco', units: 8.3, icon: svg('#7A6420', WINEBOTTLE('#C9B24E')) },
  { id: 'whisky', name: 'Bottle of whisky', plural: 'bottles of whisky', units: 28, icon: svg('#6B4316', `<path d="M16 3h8v6h3v25a2 2 0 0 1-2 2H15a2 2 0 0 1-2-2V9h3Z" fill="#C98A3C"/><path d="M13 17h14v9H13Z" fill="#fff"/>`) },
  { id: 'vodka', name: 'Bottle of vodka', plural: 'bottles of vodka', units: 26.3, icon: svg('#5B6E7A', SPIRITBOTTLE('#E6EEF2')) },
  { id: 'ginbottle', name: 'Bottle of gin', plural: 'bottles of gin', units: 28, icon: svg('#2E7D7A', SPIRITBOTTLE('#D4F1EE')) },
  { id: 'port', name: 'Port or sherry', plural: 'ports or sherries', units: 1, icon: svg('#6B1E3A', SHORT('#8E2A4A')) },
  { id: 'sake', name: 'Glass of sake', plural: 'glasses of sake', units: 1.5, icon: svg('#5B6E7A', `<path d="M10 16h20l-3 16H13Z" fill="#F4F6F2"/><path d="M12 21h16"/>`) },
];

export const DRINK = Object.fromEntries(DRINKS.map((d) => [d.id, d])) as Record<string, Drink>;

const qty = (n: number) => {
  const whole = Math.floor(n + 1e-9), part = Math.round((n - whole) * 4) / 4;
  const g = part === 0.25 ? '¼' : part === 0.5 ? '½' : part === 0.75 ? '¾' : '';
  return g ? (whole ? String(whole) : '') + g : String(Math.round(n * 4) / 4);
};
export const describe = (id: string, n: number) => {
  const d = DRINK[id];
  const single = d.name.charAt(0).toLowerCase() + d.name.slice(1);
  if (n < 1) return `${qty(n)} ${single.replace(/^(pint|glass|bottle|can|half pint) of /, '$1 of ')}`;
  return `${qty(n)} ${n === 1 ? single : d.plural}`;
};
