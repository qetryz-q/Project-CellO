const SVGS = {
  sandbox: `<circle cx="12" cy="12" r="9.5" fill="#182218" stroke="#76c92e" stroke-width="1.6"/>
    <circle cx="9.2" cy="10.2" r="3.4" fill="#9be564" stroke="#4d8a22" stroke-width="1.1"/>
    <circle cx="9.6" cy="10" r="1.2" fill="#2c5914"/>
    <circle cx="15.2" cy="13.8" r="2.7" fill="#5cc8ff" stroke="#2478a8" stroke-width="1.0"/>
    <circle cx="15.4" cy="13.7" r="0.95" fill="#154766"/>
    <circle cx="14.5" cy="8.2" r="1.5" fill="#d9f99d" opacity="0.85"/>`,
  trophy: `<path d="M6.5 5H4.2a2.2 2.2 0 0 0 2.3 5.2M17.5 5h2.3a2.2 2.2 0 0 1-2.3 5.2" fill="none" stroke="#e8a923" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M9.5 16.5h5M12 14.5v4.5M8.2 19.5h7.6" stroke="#e8a923" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="12" cy="9.5" r="5.6" fill="#ffd166" stroke="#b87612" stroke-width="1.5"/>
    <circle cx="12" cy="9.5" r="2.1" fill="#7a4805"/>
    <circle cx="10.2" cy="7.5" r="1.0" fill="#fff7d6" opacity="0.8"/>`,
  target: `<circle cx="12" cy="12" r="9" fill="none" stroke="#76c92e" stroke-width="1.3" stroke-dasharray="3 2"/>
    <path d="M12 1.8v3.2M12 19v3.2M1.8 12H5M19 12h3.2" stroke="#9be564" stroke-width="1.5" stroke-linecap="round"/>
    <circle cx="12" cy="12" r="4.6" fill="#9be564" stroke="#437d1b" stroke-width="1.3"/>
    <circle cx="12" cy="12" r="1.7" fill="#21450c"/>`,
  lock: `<path d="M8.2 10.2V7.6a3.8 3.8 0 0 1 7.6 0v2.6" fill="none" stroke="#d49b2a" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="12" cy="14.5" r="6.2" fill="#3a2e1c" stroke="#c98a1c" stroke-width="1.5"/>
    <circle cx="12" cy="14.5" r="3.9" fill="none" stroke="#ffd166" stroke-width="1.1" stroke-dasharray="2.5 1.8"/>
    <circle cx="12" cy="14.5" r="1.6" fill="#ffd166"/>`,
  unlock: `<path d="M8.5 9.8V7.2a3.6 3.6 0 0 1 6.7-1.8" fill="none" stroke="#9be564" stroke-width="1.7" stroke-linecap="round"/>
    <circle cx="12" cy="14.4" r="6.0" fill="#263818" stroke="#76c92e" stroke-width="1.5"/>
    <circle cx="12" cy="14.4" r="2.6" fill="#a3e635"/>
    <circle cx="12" cy="14.4" r="1.0" fill="#1e3d0c"/>`,
  star: `<circle cx="12" cy="12" r="5.2" fill="#9d8df1" stroke="#5b4bc4" stroke-width="1.4"/>
    <path d="M12 2.2v3.6M12 18.2v3.6M2.2 12h3.6M18.2 12h3.6M5.1 5.1l2.5 2.5M16.4 16.4l2.5 2.5M18.9 5.1l-2.5 2.5M7.6 16.4l-2.5 2.5" stroke="#c4b5fd" stroke-width="1.5" stroke-linecap="round"/>
    <circle cx="12" cy="12" r="1.9" fill="#32247a"/>`,
  hint: `<circle cx="12" cy="12" r="5.2" fill="#a3e635" stroke="#4d8a22" stroke-width="1.4"/>
    <circle cx="10.2" cy="10.4" r="1.1" fill="#3b7016"/><circle cx="14.1" cy="11.2" r="1.1" fill="#3b7016"/><circle cx="11.6" cy="14.1" r="1.1" fill="#3b7016"/>
    <path d="M12 2.4v2.4M12 19.2v2.4M2.4 12h2.4M19.2 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M18.7 5.3L17 7M7 17l-1.7 1.7" stroke="#ffd166" stroke-width="1.5" stroke-linecap="round"/>`,
  skull: `<path d="M5.5 9.2A7 7 0 0 1 14 5.2M18.6 10.5A7 7 0 0 1 15.2 18.2M10.2 18.7A7 7 0 0 1 5.3 13.8" fill="none" stroke="#f87171" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="12" cy="12" r="2.2" fill="#ef4444" opacity="0.8"/>
    <circle cx="7.5" cy="7" r="1.1" fill="#fca5a5"/><circle cx="17.5" cy="16.5" r="1.0" fill="#fca5a5"/>`,
  crown: `<path d="M4.5 10.5L7 5.5l5 3.2 5-3.2 2.5 5z" fill="#ffd166" stroke="#b87612" stroke-width="1.3" stroke-linejoin="round"/>
    <circle cx="12" cy="15.2" r="5.4" fill="#9be564" stroke="#4d8a22" stroke-width="1.4"/>
    <circle cx="12" cy="15.2" r="2.0" fill="#2c5914"/>`,
  globe: `<circle cx="12" cy="12" r="9.2" fill="#e8eef5" stroke="#76c92e" stroke-width="1.7"/>
    <path d="M5 7.5A8.5 8.5 0 0 1 19 7.5" fill="none" stroke="#ffd166" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="10" cy="13" r="2.4" fill="#76c92e" stroke="#3c6e18" stroke-width="1"/>
    <circle cx="15" cy="11.5" r="1.8" fill="#5cc8ff" stroke="#1e6591" stroke-width="0.9"/>`,
  inspect: `<circle cx="10.5" cy="10.5" r="6.8" fill="#1b261b" stroke="#9be564" stroke-width="1.7"/>
    <circle cx="10.5" cy="10.5" r="3.4" fill="#76c92e" stroke="#3c6e18" stroke-width="1"/>
    <circle cx="10.5" cy="10.5" r="1.2" fill="#1e3d0c"/>
    <path d="M15.8 15.8l5 5" stroke="#9be564" stroke-width="2.2" stroke-linecap="round"/>`,
  dna: `<circle cx="12" cy="12" r="9.2" fill="#1a242c" stroke="#5cc8ff" stroke-width="1.5"/>
    <path d="M8 6.5c4 2 4 9 0 11M16 6.5c-4 2-4 9 0 11M9 9h6M9 15h6" fill="none" stroke="#9be564" stroke-width="1.5" stroke-linecap="round"/>`,
  gear: `<circle cx="12" cy="12" r="6.4" fill="#2b3822" stroke="#9be564" stroke-width="1.5"/>
    <path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.9 1.9M16.8 16.8l1.9 1.9M18.7 5.3l-1.9 1.9M7.2 16.8l-1.9 1.9" stroke="#76c92e" stroke-width="2" stroke-linecap="round"/>
    <circle cx="12" cy="12" r="2.4" fill="#a3e635"/>`,
  bolt: `<circle cx="12" cy="12" r="8.8" fill="#1d2438" stroke="#38bdf8" stroke-width="1.5"/>
    <path d="M13 5.5L8.2 12.6h3.4L10.8 18.5l5-7.2h-3.4z" fill="#ffd166" stroke="#b87612" stroke-width="0.8" stroke-linejoin="round"/>`,
  check: `<circle cx="12" cy="12" r="8.5" fill="#263818" stroke="#76c92e" stroke-width="1.6"/>
    <path d="M8.2 12.2l2.6 2.7 5.2-5.4" fill="none" stroke="#a3e635" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  book: `<circle cx="12" cy="12" r="9" fill="#1c271c" stroke="#76c92e" stroke-width="1.5"/>
    <circle cx="9.3" cy="11.5" r="2.6" fill="#9be564"/><circle cx="15" cy="10.2" r="2.1" fill="#f87171"/><circle cx="14.2" cy="15.2" r="1.9" fill="#5cc8ff"/>`
};
export function ico(name, size = 16) {
  return `<svg class="ci-ico" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${SVGS[name] || SVGS.sandbox}</svg>`;
}
