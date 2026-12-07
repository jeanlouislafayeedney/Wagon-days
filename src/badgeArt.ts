// Wagon Badge artwork (SVG strings for SvgXml). Higher badges are bigger and more colourful.
import { LOGO_SVG } from './logoSvg';
import type { BadgeId } from './logic';

const LOGO = LOGO_SVG.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const DISPLAY = 'BricolageGrotesque_800ExtraBold';
const BODY = 'Inter_700Bold';

type Look = {
  l: string; rim: string[]; disc: string[]; rib: string[]; ring?: string; stars: number;
  rays?: string; laurel?: string; crown?: boolean; scale: number;
};
export const LOOK: Record<BadgeId, Look> = {
  weekday: { l: 'WEEKDAY', rim: ['#5DADE2', '#1F5F99'], disc: ['#EAF4FC', '#BFDDF5'], rib: ['#2E7DC1', '#1B4F80'], stars: 0, scale: 0.8 },
  weekend: { l: 'WEEKEND', rim: ['#48D1BE', '#0E7466'], disc: ['#E6FAF6', '#B5ECE3'], rib: ['#F08A24', '#B85C0F'], stars: 0, scale: 0.84 },
  week: { l: 'WEEK', rim: ['#F7D774', '#B8860B'], disc: ['#E8F7EE', '#B6E6C6'], rib: ['#1E9450', '#11613A'], ring: '#1E9450', stars: 1, scale: 0.88 },
  '2weeks': { l: '2 WEEKS', rim: ['#F7D774', '#B8860B'], disc: ['#F4E9FB', '#D9BDF0'], rib: ['#E0408A', '#7E44AD'], ring: '#7E44AD', stars: 2, scale: 0.92 },
  month: { l: 'MONTH', rim: ['#F2B582', '#8A4513'], disc: ['#FFF1E3', '#F7CFA6'], rib: ['#B0304F', '#6E1A30'], ring: '#B9652A', stars: 3, rays: '#F2B582', scale: 0.97 },
  '3m': { l: '3 MONTHS', rim: ['#FFFFFF', '#8C9AA8'], disc: ['#E8F1FA', '#B9CFE6'], rib: ['#13998A', '#2E7DC1'], ring: '#4E6B86', stars: 3, rays: '#DDE6EE', laurel: '#9FB0BF', scale: 1.03 },
  '6m': { l: '6 MONTHS', rim: ['#FFF0A8', '#C49A1C'], disc: ['#FFF8DC', '#F7DE8A'], rib: ['#D2392F', '#8E1F1A'], ring: '#C49A1C', stars: 4, rays: '#FFE27A', laurel: '#D9B23A', scale: 1.09 },
  year: { l: 'YEAR', rim: ['#FF6B6B', '#FFD93D', '#6BCB77', '#4D96FF', '#B266FF'], disc: ['#FFF8E6', '#FFE3B3'], rib: ['#B266FF', '#4D96FF'], ring: '#C49A1C', stars: 5, rays: '#FFE27A', laurel: '#E2B93B', crown: true, scale: 1.16 },
};
// main colour of each badge, for backgrounds
export const BADGE_COLOR: Record<BadgeId, [string, string]> = {
  weekday: ['#2E7DC1', '#123F66'], weekend: ['#13998A', '#08493F'], week: ['#1E9450', '#0B4A28'], '2weeks': ['#7E44AD', '#3A1A55'],
  month: ['#B9652A', '#5E2E10'], '3m': ['#4E6B86', '#1F2E3D'], '6m': ['#C49A1C', '#5E4706'], year: ['#B266FF', '#3B1F73'],
};

const f = (n: number) => n.toFixed(1);
const grey = (hex: string) => {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const v = Math.round(0.3 * r + 0.59 * g + 0.11 * b);
  const m = Math.round(v * 0.55 + 105).toString(16).padStart(2, '0');
  return `#${m}${m}${m}`;
};

const cache: Record<string, string> = {};

/** Full badge SVG. Height is 1.2 × width; `scaleOf(id)` gives the relative size. */
export function badgeXml(id: BadgeId, locked = false): string {
  const key = id + (locked ? 'L' : '');
  if (cache[key]) return cache[key];
  const t = LOOK[id], u = 'b' + id.replace(/\W/g, '') + (locked ? 'L' : '');
  const stops = (a: string[]) => a.map((c, i) => `<stop offset="${i / (a.length - 1)}" stop-color="${c}"/>`).join('');
  let rim = '';
  for (let i = 0; i < 40; i++) {
    const r = i % 2 ? 46 : 50, a = (i * Math.PI) / 20;
    rim += `${f(60 + r * Math.sin(a))},${f(62 - r * Math.cos(a))} `;
  }
  let rays = '';
  if (t.rays) for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    rays += `<path d="M60 62 L${f(60 + 72 * Math.sin(a - 0.09))} ${f(62 - 72 * Math.cos(a - 0.09))} L${f(60 + 72 * Math.sin(a + 0.09))} ${f(62 - 72 * Math.cos(a + 0.09))}Z" fill="${t.rays}" opacity="0.55"/>`;
  }
  const star = (x: number, y: number, r: number) => {
    let p = '';
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r * 0.45 : r, a = (i * Math.PI) / 5;
      p += `${f(x + rr * Math.sin(a))},${f(y - rr * Math.cos(a))} `;
    }
    return `<polygon points="${p}" fill="#FFD84A" stroke="#7A5A0A" stroke-width="0.8"/>`;
  };
  let stars = '';
  for (let i = 0; i < t.stars; i++) {
    const a = (i - (t.stars - 1) / 2) * 0.32;
    stars += star(60 + 58 * Math.sin(a), 62 - 58 * Math.cos(a) + (t.crown ? -4 : 0), t.stars > 3 ? 6 : 7);
  }
  let laurel = '';
  if (t.laurel) for (const d of [-1, 1]) for (let i = 0; i < 7; i++) {
    const deg = 110 + i * 17, a = (deg * Math.PI) / 180, x = 60 + d * 54 * Math.sin(a), y = 62 - 54 * Math.cos(a);
    laurel += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="7" ry="3.2" fill="${t.laurel}" stroke="#6E5512" stroke-width="0.7" transform="rotate(${d * (deg + 70)} ${f(x)} ${f(y)})"/>`;
  }
  const crown = t.crown
    ? '<g transform="translate(0 -9)"><path d="M44 6 l6 10 l10 -12 l10 12 l6 -10 l-3 18 h-26Z" fill="#FFD84A" stroke="#8A6A0A" stroke-width="1.6" stroke-linejoin="round"/><circle cx="60" cy="14" r="2.4" fill="#E0408A"/><circle cx="50" cy="18" r="1.8" fill="#4D96FF"/><circle cx="70" cy="18" r="1.8" fill="#6BCB77"/></g>'
    : '';
  const fsz = t.l.length <= 4 ? 13 : t.l.length <= 7 ? 11 : 9.5;
  let xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -6 120 150"><defs>
<linearGradient id="${u}r" x1="0" y1="0" x2="1" y2="1">${stops(t.rim)}</linearGradient>
<radialGradient id="${u}d" cx="0.5" cy="0.35" r="0.7">${stops(t.disc)}</radialGradient>
<linearGradient id="${u}b" x1="0" y1="0" x2="1" y2="0">${stops(t.rib)}</linearGradient>
<clipPath id="${u}c"><circle cx="60" cy="62" r="33"/></clipPath>
<path id="${u}p" d="M24.5 62 a35.5 35.5 0 0 1 71 0"/></defs>
${rays}${laurel}
<path d="M40 96 30 136l14-9 9 11 6-38Z" fill="url(#${u}b)"/><path d="M80 96l10 40-14-9-9 11-6-38Z" fill="url(#${u}b)"/>
<polygon points="${rim}" fill="url(#${u}r)" stroke="#00000040" stroke-width="1"/>
<circle cx="60" cy="62" r="41" fill="${t.ring || t.rib[0]}"/>
<circle cx="60" cy="62" r="33" fill="url(#${u}d)"/>
<g clip-path="url(#${u}c)"><g transform="translate(23 27) scale(0.37)">${LOGO}</g></g>
<text font-family="${BODY}" font-size="5.6" letter-spacing="1.4" fill="#FFFFFF" text-anchor="middle"><textPath href="#${u}p" startOffset="50%">· WAGON BADGE ·</textPath></text>
<path d="M10 88 h100 l-8 9 8 9 h-100 l8 -9Z" fill="url(#${u}b)" stroke="#00000033" stroke-width="1"/>
<text x="60" y="${f(100.5 + (13 - fsz) / 3)}" text-anchor="middle" font-family="${DISPLAY}" font-size="${fsz}" fill="#FFFFFF" letter-spacing="0.5">${t.l}</text>
<ellipse cx="46" cy="40" rx="18" ry="8" fill="#FFFFFF" opacity="0.28" transform="rotate(-30 46 40)"/>
${stars}${crown}</svg>`;
  if (locked) xml = xml.replace(/#[0-9A-Fa-f]{6}/g, (h) => (h.toUpperCase() === '#FFFFFF' ? h : grey(h)));
  cache[key] = xml;
  return xml;
}

export const scaleOf = (id: BadgeId) => LOOK[id].scale;

/** The logo monk going wild on a tilted wagon, holding his beer and the badge up high. */
export function berserkXml(id: BadgeId): string {
  const extra = '<path d="M72 96 C58 88 54 72 54 60" fill="none" stroke="#7A5232" stroke-width="14" stroke-linecap="round"/><circle cx="54" cy="58" r="7" fill="#F4C9A0" stroke="#3B2414" stroke-width="4"/>'
    + '<path d="M38 50 l-12 -6 M40 38 l-10 -12 M52 30 l-4 -14 M166 76 l14 2 M162 88 l12 8" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/>';
  const body = LOGO
    .replace('<path d="M90 66 q10 10 20 0"', '<path d="M89 65 q11 16 22 0 Z"')
    .replace('<g transform="translate(0,10)">', '<g transform="translate(0,10)">' + extra);
  const badge = badgeXml(id).replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -20 220 230"><g transform="rotate(-7 100 150)"><g transform="translate(28 6) scale(0.42) rotate(-14 50 59)">${badge}</g>${body}</g>`
    + '<ellipse cx="40" cy="196" rx="14" ry="6" fill="#FFFFFF" opacity="0.35"/><ellipse cx="22" cy="190" rx="9" ry="4" fill="#FFFFFF" opacity="0.25"/></svg>';
}
