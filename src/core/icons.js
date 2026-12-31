/**
 * 핸드메이드 2px 잉크 외곽선 인라인 SVG 아이콘 모음
 * UI 전반에서 이모지 대신 일관된 탐험 수첩 그래픽을 사용한다.
 */

const PATHS = {
  wood: `
    <ellipse cx="7" cy="12" rx="3.2" ry="5.2" fill="#e6c391" stroke="#2b2623" stroke-width="1.8"/>
    <path d="M7 6.8h10a3.2 5.2 0 0 1 0 10.4H7" fill="#9c6639" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M11 10.2h4.2M10.5 14h3.5" stroke="#6f4522" stroke-width="1.4" stroke-linecap="round"/>
    <circle cx="7" cy="12" r="1.2" fill="#9c6639"/>
  `,
  meat: `
    <path d="M15.8 6.4a4.8 4.8 0 0 1 1.6 7.8l-3.1 2.9c-2.6 2.3-7.1 2.1-9.1-.4-1.6-2-1.2-5.1 1-6.9l3.1-2.8a4.8 4.8 0 0 1 6.5-.6Z" fill="#c84b3e" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <circle cx="14.2" cy="10.2" r="2.1" fill="#faf5e8" stroke="#2b2623" stroke-width="1.5"/>
    <circle cx="14.2" cy="10.2" r="0.7" fill="#d8c8ad"/>
    <path d="M5.5 14.5c1.1 1.3 3.2 1.8 4.8 1.2" stroke="#f09b8e" stroke-width="1.5" stroke-linecap="round"/>
  `,
  stone: `
    <path d="M4.2 16.5 6.8 8.2 12.6 5.4 18.6 9.2 19.8 16.5Z" fill="#97a7b3" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M6.8 8.2 12.2 11.4 18.6 9.2" fill="none" stroke="#2b2623" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M12.2 11.4 12.8 16.5" fill="none" stroke="#2b2623" stroke-width="1.4"/>
    <path d="M7.8 9.2 12.2 6.8 16.2 9.1" stroke="#dce5ec" stroke-width="1.4" stroke-linecap="round"/>
  `,
  money: `
    <rect x="3" y="6.2" width="18" height="11.6" rx="2.4" fill="#68a863" stroke="#2b2623" stroke-width="1.8"/>
    <rect x="5.4" y="8.4" width="13.2" height="7.2" rx="1.2" fill="#88c282" stroke="#2b2623" stroke-width="1.2"/>
    <circle cx="12" cy="12" r="2.6" fill="#faf5e8" stroke="#2b2623" stroke-width="1.4"/>
    <path d="M12 10.6v2.8M11 11.5h2" stroke="#2b2623" stroke-width="1.2" stroke-linecap="round"/>
  `,
  axe: `
    <path d="M5 19 16 8" stroke="#9c6639" stroke-width="3" stroke-linecap="round"/>
    <path d="M5 19 16 8" stroke="#2b2623" stroke-width="1.1" stroke-linecap="round" opacity="0.25"/>
    <path d="M11.6 5.2c3.2.2 6.2 2.2 7.8 5.2-1.8 1.8-4.2 2.7-6.6 2.2l1.8-3.8-3-3.6Z" fill="#cbd7e0" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
  `,
  truck: `
    <rect x="3.5" y="9" width="11.5" height="7.5" rx="2" fill="#e09f3e" stroke="#2b2623" stroke-width="1.8"/>
    <path d="M15 11h3.6l2.2 3.2v2.3H15Z" fill="#3a86a8" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M21 12.2l2 2.3-2 2.2" fill="none" stroke="#2b2623" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="7.5" cy="17.2" r="2.4" fill="#43403c" stroke="#2b2623" stroke-width="1.5"/>
    <circle cx="16.8" cy="17.2" r="2.4" fill="#43403c" stroke="#2b2623" stroke-width="1.5"/>
    <rect x="5.5" y="11" width="5.5" height="3" rx="0.8" fill="#d9eef7" stroke="#2b2623" stroke-width="1.2"/>
  `,
  house: `
    <path d="M3.8 11.2 12 4.2l8.2 7" fill="#c84b3e" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <rect x="5.8" y="10.8" width="12.4" height="9" rx="1.6" fill="#faf5e8" stroke="#2b2623" stroke-width="1.8"/>
    <rect x="10.2" y="14" width="3.6" height="5.8" rx="0.8" fill="#9c6639" stroke="#2b2623" stroke-width="1.4"/>
    <rect x="14.6" y="12.8" width="2.3" height="2.3" fill="#e09f3e" stroke="#2b2623" stroke-width="1.1"/>
  `,
  sword: `
    <path d="M18.5 5.5 9.2 14.8l-1.9-1.9L16.6 3.6c1-.9 2.8.9 1.9 1.9Z" fill="#dce6ee" stroke="#2b2623" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M6.4 11.8 12.2 17.6" stroke="#e09f3e" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M8.3 15.7 5.2 18.8" stroke="#9c6639" stroke-width="2.4" stroke-linecap="round"/>
  `,
  bear: `
    <circle cx="7.4" cy="7.5" r="2.2" fill="#f7f2e8" stroke="#2b2623" stroke-width="1.7"/>
    <circle cx="16.6" cy="7.5" r="2.2" fill="#f7f2e8" stroke="#2b2623" stroke-width="1.7"/>
    <circle cx="12" cy="12.6" r="6.4" fill="#f7f2e8" stroke="#2b2623" stroke-width="1.8"/>
    <ellipse cx="12" cy="14.6" rx="2.6" ry="1.9" fill="#e6dfd1" stroke="#2b2623" stroke-width="1.2"/>
    <circle cx="12" cy="14" r="0.9" fill="#2b2623"/>
    <circle cx="9.6" cy="11.6" r="0.9" fill="#2b2623"/>
    <circle cx="14.4" cy="11.6" r="0.9" fill="#2b2623"/>
  `,
  raider: `
    <path d="M5.5 19.5c.4-4.2 3-7 6.5-7s6.1 2.8 6.5 7Z" fill="#c84b3e" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <circle cx="12" cy="8.8" r="4" fill="#f3d2b3" stroke="#2b2623" stroke-width="1.8"/>
    <path d="M8.2 8.2c1-2.8 6.6-2.8 7.6 0Z" fill="#3a3330" stroke="#2b2623" stroke-width="1.4"/>
    <path d="M10 9.4h1.4M12.6 9.4H14" stroke="#2b2623" stroke-width="1.4" stroke-linecap="round"/>
  `,
  radar: `
    <circle cx="12" cy="12" r="8.5" fill="#dff0ef" stroke="#2b2623" stroke-width="1.8"/>
    <circle cx="12" cy="12" r="5" fill="none" stroke="#2f7a78" stroke-width="1.4" stroke-dasharray="2.5 2"/>
    <path d="M12 12 17.6 6.8" stroke="#c84b3e" stroke-width="2" stroke-linecap="round"/>
    <circle cx="12" cy="12" r="1.8" fill="#2b2623"/>
  `,
  radio: `
    <path d="M15.5 3.6v4.6" stroke="#2b2623" stroke-width="1.8" stroke-linecap="round"/>
    <rect x="6.5" y="8" width="11" height="12.2" rx="2.4" fill="#e09f3e" stroke="#2b2623" stroke-width="1.8"/>
    <rect x="8.8" y="10.2" width="6.4" height="3.8" rx="0.8" fill="#dff0ef" stroke="#2b2623" stroke-width="1.3"/>
    <path d="M9 16.5h6M9 18.2h6" stroke="#2b2623" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M18.4 6.2a4 4 0 0 1 0 5.6" fill="none" stroke="#2f7a78" stroke-width="1.6" stroke-linecap="round"/>
  `,
  compass: `
    <circle cx="12" cy="12" r="8.5" fill="#faf5e8" stroke="#2b2623" stroke-width="1.8"/>
    <path d="M12 6.2 14.3 12 12 17.8 9.7 12Z" fill="#3a86a8" stroke="#2b2623" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M12 6.2 14.3 12H9.7Z" fill="#c84b3e" stroke="#2b2623" stroke-width="1.4" stroke-linejoin="round"/>
    <circle cx="12" cy="12" r="1.2" fill="#faf5e8"/>
  `,
  map: `
    <path d="M3.8 6.4 9.2 4.6l5.6 2 5.4-1.8v12.8l-5.4 1.8-5.6-2-5.4 1.8Z" fill="#faf5e8" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M9.2 4.6v12.8M14.8 6.6v12.8" stroke="#2b2623" stroke-width="1.4"/>
    <circle cx="12" cy="11.2" r="1.6" fill="#c84b3e"/>
  `,
  save: `
    <path d="M5 4.8h11l3 3v11.4a1.6 1.6 0 0 1-1.6 1.6H5a1.6 1.6 0 0 1-1.6-1.6V6.4A1.6 1.6 0 0 1 5 4.8Z" fill="#3a86a8" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <rect x="7" y="4.8" width="7.2" height="5" fill="#faf5e8" stroke="#2b2623" stroke-width="1.4"/>
    <rect x="6.8" y="13" width="10.4" height="7.8" rx="1" fill="#faf5e8" stroke="#2b2623" stroke-width="1.4"/>
  `,
  soundOn: `
    <path d="M4.5 9.5H8l4.5-3.8v12.6L8 14.5H4.5Z" fill="#faf5e8" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M15.8 9a4.4 4.4 0 0 1 0 6M18.4 6.6a7.8 7.8 0 0 1 0 10.8" fill="none" stroke="#2b2623" stroke-width="1.8" stroke-linecap="round"/>
  `,
  soundOff: `
    <path d="M4.5 9.5H8l4.5-3.8v12.6L8 14.5H4.5Z" fill="#dedad2" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M15.6 9.6 20 14.4M20 9.6 15.6 14.4" stroke="#c84b3e" stroke-width="2" stroke-linecap="round"/>
  `,
  flag: `
    <path d="M6 20.5V4.2" stroke="#2b2623" stroke-width="2" stroke-linecap="round"/>
    <path d="M6 4.8h12.2l-2.6 4 2.6 4H6Z" fill="#c84b3e" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
  `,
  sos: `
    <path d="M12 4 20 19H4Z" fill="#e09f3e" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M12 9.5v4.5" stroke="#2b2623" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="12" cy="16.5" r="1.2" fill="#2b2623"/>
  `,
  spark: `
    <path d="M12 3.2 14.6 9.4 20.8 12 14.6 14.6 12 20.8 9.4 14.6 3.2 12 9.4 9.4Z" fill="#e09f3e" stroke="#2b2623" stroke-width="1.7" stroke-linejoin="round"/>
  `,
  crown: `
    <path d="M3.8 17.5 5 7.4l4.8 4.4L12 5.4l2.2 6.4L19 7.4l1.2 10.1Z" fill="#e09f3e" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <rect x="4" y="17.4" width="16" height="2.4" rx="1" fill="#c88524" stroke="#2b2623" stroke-width="1.4"/>
  `,
  users: `
    <circle cx="9" cy="8.8" r="3" fill="#faf5e8" stroke="#2b2623" stroke-width="1.7"/>
    <path d="M3.8 18.8c.4-3.2 2.4-5.2 5.2-5.2s4.8 2 5.2 5.2Z" fill="#3a86a8" stroke="#2b2623" stroke-width="1.7" stroke-linejoin="round"/>
    <circle cx="15.8" cy="9.6" r="2.5" fill="#faf5e8" stroke="#2b2623" stroke-width="1.6"/>
    <path d="M14.2 14.2c2.5-.3 5.2 1.2 5.8 4.6h-4.6" fill="#2f7a78" stroke="#2b2623" stroke-width="1.6" stroke-linejoin="round"/>
  `,
  lock: `
    <path d="M8 10.4V8a4 4 0 0 1 8 0v2.4" fill="none" stroke="#2b2623" stroke-width="2" stroke-linecap="round"/>
    <rect x="5.4" y="10.4" width="13.2" height="9.4" rx="2.2" fill="#e09f3e" stroke="#2b2623" stroke-width="1.8"/>
    <circle cx="12" cy="14.8" r="1.4" fill="#2b2623"/>
  `,
  check: `
    <path d="M4.8 12.6 9.8 17.4 19.4 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  grid: `
    <rect x="4" y="4" width="16" height="16" rx="2.5" fill="#faf5e8" stroke="#2b2623" stroke-width="1.8"/>
    <path d="M4 9.5h16M4 14.5h16M9.5 4v16M14.5 4v16" stroke="#2b2623" stroke-width="1.4"/>
    <rect x="9.5" y="9.5" width="5" height="5" fill="#c84b3e" opacity="0.8"/>
  `,
  flame: `
    <path d="M12.4 3.5c1.8 3.6 5.6 5.6 5.6 10.1a6 6 0 0 1-12 0c0-2.6 1.5-4.7 2.8-6.2.1 1.6 1.2 2.4 1.8 2.4-.5-2.1.4-4.5 1.8-6.3Z" fill="#e0633e" stroke="#2b2623" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M12 12.6c1.2 1.2 2.2 2.2 2.2 3.6a2.2 2.2 0 0 1-4.4 0c0-1.4 1-2.4 2.2-3.6Z" fill="#f5c962"/>
  `,
  home: `
    <path d="M10.5 5 4 12l6.5 7M4.5 12H20" fill="none" stroke="#2b2623" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  fort: `
    <path d="M5 19.5V8h2.5V5.5h3V8h3V5.5h3V8H19v11.5Z" fill="#8b423b" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M10 19.5v-4.2a2 2 0 0 1 4 0v4.2" fill="#2b2623"/>
    <rect x="10.8" y="10.2" width="2.4" height="2.4" fill="#f1bc66" stroke="#2b2623" stroke-width="1.1"/>
  `,
  treasure: `
    <rect x="4" y="9" width="16" height="10.5" rx="2" fill="#9c6639" stroke="#2b2623" stroke-width="1.8"/>
    <path d="M4 11.5c0-3 3.2-5 8-5s8 2 8 5Z" fill="#bc8250" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M4 12.2h16" stroke="#2b2623" stroke-width="1.8"/>
    <rect x="10.2" y="11" width="3.6" height="4" rx="0.8" fill="#e09f3e" stroke="#2b2623" stroke-width="1.4"/>
  `,
  deal: `
    <path d="M4 10h12l-2.8-2.8M20 14H8l2.8 2.8" fill="none" stroke="#2b2623" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  anvil: `
    <path d="M4 10h12l4-1.5c-.5 2.6-2.5 4.2-5 4.5v3.5l2.5 2.5H6.5L9 16.5V13c-3 0-5-1.2-5-3Z" fill="#6b7882" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
  `,
  snowman: `
    <circle cx="12" cy="15.8" r="4.6" fill="#fffdf8" stroke="#2b2623" stroke-width="1.7"/>
    <circle cx="12" cy="8.8" r="3.2" fill="#fffdf8" stroke="#2b2623" stroke-width="1.7"/>
    <path d="M12 9 16 10" stroke="#e0633e" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M9.4 11.8h5.2" stroke="#c84b3e" stroke-width="2" stroke-linecap="round"/>
  `,
  pin: `
    <path d="M12 20s6-5.5 6-10.2A6 6 0 0 0 6 9.8C6 14.5 12 20 12 20Z" fill="#c84b3e" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <circle cx="12" cy="9.8" r="2.2" fill="#faf5e8" stroke="#2b2623" stroke-width="1.3"/>
  `,
  clock: `
    <circle cx="12" cy="12" r="8.2" fill="#faf5e8" stroke="#2b2623" stroke-width="1.8"/>
    <path d="M12 7.5v4.8l3.2 2" fill="none" stroke="#2b2623" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  copy: `
    <rect x="8.5" y="8.5" width="11" height="11" rx="2" fill="#faf5e8" stroke="#2b2623" stroke-width="1.8"/>
    <path d="M15.5 8.5V6.5a2 2 0 0 0-2-2H6.5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" fill="none" stroke="#2b2623" stroke-width="1.8"/>
  `,
  tree: `
    <path d="M12 3.5 6.5 11.2h11Z" fill="#2f7a78" stroke="#2b2623" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M12 8.2 4.8 16.8h14.4Z" fill="#3f9995" stroke="#2b2623" stroke-width="1.7" stroke-linejoin="round"/>
    <rect x="10.4" y="16.8" width="3.2" height="3.8" fill="#8b5a2b" stroke="#2b2623" stroke-width="1.4"/>
  `,
  snow: `
    <path d="M12 4v16M5 8l14 8M19 8 5 16" stroke="#3a86a8" stroke-width="2" stroke-linecap="round"/>
    <circle cx="12" cy="12" r="2.2" fill="#faf5e8" stroke="#2b2623" stroke-width="1.3"/>
  `,
  refresh: `
    <path d="M19 12a7 7 0 1 1-2.2-5.1L19 9V4m0 5h-5" fill="none" stroke="#2b2623" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  iron: `
    <path d="M4.5 16.5 7 9.5h10l2.5 7Z" fill="#7c8f9e" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M7 9.5 9.2 6.8h5.6L17 9.5Z" fill="#a8bbc9" stroke="#2b2623" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M8.5 13h7" stroke="#dbe6ee" stroke-width="1.5" stroke-linecap="round"/>
  `,
  crystal: `
    <path d="M12 3.2 18.2 9.5 15.8 20.4H8.2L5.8 9.5Z" fill="#6cc8e8" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M12 3.2v17.2M5.8 9.5h12.4" fill="none" stroke="#d9f4ff" stroke-width="1.4"/>
  `,
  wall: `
    <path d="M4 19V7h3.2v2.4h3.2V7h3.2v2.4h3.2V7H20v12Z" fill="#9c6639" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M4 13.5h16M9.5 13.5V19M14.5 13.5V19" stroke="#2b2623" stroke-width="1.4"/>
  `,
  tower: `
    <path d="M7.5 19.5 9 9.5h6l1.5 10Z" fill="#b7c2ca" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M6.5 9.5V5.5h2.5v2h2v-2h2v2h2v-2h2.5v4Z" fill="#3a86a8" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <rect x="10.7" y="13" width="2.6" height="4" rx="1" fill="#2b2623"/>
  `,
  bag: `
    <path d="M9 7V5.6a3 3 0 0 1 6 0V7" fill="none" stroke="#2b2623" stroke-width="1.8" stroke-linecap="round"/>
    <rect x="5" y="7" width="14" height="13" rx="3" fill="#bc8250" stroke="#2b2623" stroke-width="1.8"/>
    <path d="M5 11.5h14" stroke="#2b2623" stroke-width="1.6"/>
    <rect x="10.2" y="10.5" width="3.6" height="3.2" rx="0.8" fill="#e09f3e" stroke="#2b2623" stroke-width="1.4"/>
  `,
  shield: `
    <path d="M12 3.8 19 6.6v5.2c0 4.4-2.8 7.5-7 8.8-4.2-1.3-7-4.4-7-8.8V6.6Z" fill="#3a86a8" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M12 7v9.5M8.5 11h7" stroke="#faf5e8" stroke-width="1.8" stroke-linecap="round"/>
  `,
  bomb: `
    <circle cx="11" cy="14" r="6.2" fill="#3a3633" stroke="#2b2623" stroke-width="1.8"/>
    <path d="M14.8 9.2 17.5 6.4" stroke="#9c6639" stroke-width="2" stroke-linecap="round"/>
    <path d="M18 4.2 19.6 6.2 17.4 7.2Z" fill="#e0633e" stroke="#2b2623" stroke-width="1.2"/>
    <circle cx="9" cy="12" r="1.4" fill="#7c8791"/>
  `,
  stew: `
    <path d="M5 11h14v2a7 7 0 0 1-14 0Z" fill="#c84b3e" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M4 11h16" stroke="#2b2623" stroke-width="2" stroke-linecap="round"/>
    <path d="M9 7.8c0-1 .8-1.4.8-2.3M12 7.8c0-1 .8-1.4.8-2.3M15 7.8c0-1 .8-1.4.8-2.3" fill="none" stroke="#b3771e" stroke-width="1.6" stroke-linecap="round"/>
  `,
  wrench: `
    <path d="M14.6 5.4a4.2 4.2 0 0 0-4.9 5.9L5.2 15.8a1.8 1.8 0 0 0 2.6 2.6l4.5-4.5a4.2 4.2 0 0 0 5.9-4.9l-2.4 2.4-2.4-2.4Z" fill="#b7c2ca" stroke="#2b2623" stroke-width="1.8" stroke-linejoin="round"/>
  `,
  star: `
    <path d="M12 3.6 14.6 9l6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6-4.4-4.2 6-.8Z" fill="#f1bc66" stroke="#2b2623" stroke-width="1.7" stroke-linejoin="round"/>
  `,
  relic: `
    <circle cx="12" cy="12" r="7.6" fill="#f1bc66" stroke="#2b2623" stroke-width="1.8"/>
    <path d="M12 6.8 14.4 12 12 17.2 9.6 12Z" fill="#3a86a8" stroke="#2b2623" stroke-width="1.5" stroke-linejoin="round"/>
  `,
};

export function icon(name, size = 20, className = '') {
  const inner = PATHS[name] || PATHS.spark;
  const cls = className ? `icon ${className}` : 'icon';
  return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
}
