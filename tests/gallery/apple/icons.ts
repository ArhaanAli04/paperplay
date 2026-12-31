/** Signs with round ends and one weight. They're drawn here: Apple's own signs may only be used in apps for Apple's devices. */
const icon = (inside: string, weight = 2.1) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${weight}" stroke-linejoin="round" stroke-linecap="round">${inside}</svg>`;
export const CROSS = icon(`<path d="M6.5 6.500l11 11M17.5 6.500l-11 11"/>`, 2.4);
export const PAGE = icon(`<path d="M7.6 3.200h5.900l5.3 5.300v9.700a2.6 2.6 0 0 1-2.6 2.600H7.600A2.6 2.6 0 0 1 5 18.200V5.800a2.6 2.6 0 0 1 2.6-2.600zM13.3 3.500v3.400a1.9 1.9 0 0 0 1.9 1.900h3.3"/>`, 1.9);
export const LOOK = icon(`<circle cx="10.6" cy="10.6" r="6.4"/><path d="m15.4 15.4 4.6 4.6"/>`, 2.2);
export const TICK = icon(`<path d="m5.5 12.7 4.2 4.2 8.8-9.6"/>`, 2.6);
export const DOWN = icon(`<path d="m5.5 14.5 6.5-6 6.5 6"/>`, 2.4);
