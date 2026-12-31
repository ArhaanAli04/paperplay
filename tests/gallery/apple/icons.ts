/** Signs with round ends and one weight. They're drawn here: Apple's own signs may only be used in apps for Apple's devices. */
const icon = (inside: string, weight = 2.1) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${weight}" stroke-linejoin="round" stroke-linecap="round">${inside}</svg>`;
const full = (inside: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${inside}</svg>`;
export const LEFT = icon(`<path d="M14.600 5.200 7.900 12l6.700 6.800"/>`, 2.4);
export const CROSS = icon(`<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>`, 2.4);
export const PAGE = icon(`<path d="M7.600 3.200h5.900l5.300 5.300v9.700a2.600 2.600 0 0 1-2.600 2.600H7.600A2.600 2.600 0 0 1 5 18.200V5.800a2.600 2.600 0 0 1 2.600-2.600zM13.300 3.500v3.400a1.900 1.900 0 0 0 1.900 1.900h3.300"/>`, 1.9);
export const LOOK = icon(`<circle cx="10.600" cy="10.600" r="6.400"/><path d="m15.400 15.400 4.600 4.600"/>`, 2.2);
export const START = full(`<path d="M7 4.900v14.200c0 1.100 1.200 1.800 2.200 1.200l11.500-7.100a1.400 1.400 0 0 0 0-2.400L9.200 3.700C8.200 3.100 7 3.800 7 4.900z"/>`);
export const HOLD = full(`<rect x="5.600" y="4" width="4.700" height="16" rx="1.500"/><rect x="13.700" y="4" width="4.700" height="16" rx="1.500"/>`);
export const REPEAT = icon(`<path d="M5.200 12.600a6.900 6.900 0 1 0 2.200-5.300M8.700 3.300 7.200 7.500l4.300 1.200"/>`, 2.3);
export const EARLIER = full(`<path d="M19 6v12c0 1-1.100 1.600-1.900 1L8.900 13a1.200 1.200 0 0 1 0-2l8.200-6c.8-.6 1.900 0 1.900 1z"/><rect x="4.600" y="4.800" width="2.500" height="14.400" rx="1.250"/>`);
export const LATER = full(`<path d="M5 6v12c0 1 1.100 1.600 1.900 1l8.200-6a1.200 1.200 0 0 0 0-2L6.900 5C6.100 4.400 5 5 5 6z"/><rect x="16.900" y="4.800" width="2.500" height="14.400" rx="1.250"/>`);
export const CODE = icon(`<path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.600 5l-3.200 14"/>`);
export const OUT = icon(`<path d="M7.500 16.500l9-9M9 7.500h7.500V15"/>`, 2.2);
export const TICK = icon(`<path d="m5.500 12.700 4.200 4.200 8.800-9.600"/>`, 2.6);
export const DOWN = icon(`<path d="m5.500 14.500 6.500-6 6.500 6"/>`, 2.4);
