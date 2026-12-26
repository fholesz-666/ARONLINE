/* eslint-disable @next/next/no-img-element */
/** Letecký snímek radnice v Jablonci n. N. (ortofoto © ČÚZK, CC BY 4.0) s obrysem z RÚIAN a kótami. */
const ALT = "Letecký snímek jablonecké radnice s vyznačeným obrysem budovy, délkou 55,5 m, šířkou 46,3 m a výškou 25 m";

/** Výřezy: souřadnice SVG odpovídají snímku (4 jednotky = 1 m, počátek = adresní bod radnice). */
const CROPS = {
  wide: { src: "/ukazka/radnice-ortofoto.webp", viewBox: "-500 -190 800 420", width: 2048, height: 1075 },
  narrow: { src: "/ukazka/radnice-ortofoto-mobil.webp", viewBox: "-180 -136 370 336", width: 950, height: 863 },
} as const;

export function SamplePhoto({ crop, className = "", overlay, eager = false }: { crop: keyof typeof CROPS; className?: string; overlay?: React.ReactNode; eager?: boolean }) {
  const c = CROPS[crop];
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <img src={c.src} alt={ALT} width={c.width} height={c.height} loading={eager ? "eager" : "lazy"} className="absolute inset-0 h-full w-full object-cover" />
      <svg viewBox={c.viewBox} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
        {overlay ?? <BuildingOverlay />}
      </svg>
    </div>
  );
}

export const BUILDING_PATH =
  "M-80 96l-16 -2 -2 0 2 -23 19 -152 -2 -1 2 -17 32 4 1 -7 5 0 -1 4 15 2 0 -4 17 2 0 3 46 6 0 -3 17 2 0 3 14 2 1 -3 4 0 0 7 32 4 -1 14 -3 0 -12 104 1 0 -3 27 -2 0 -6 48 -18 -2 -2 14 -54 -6 0 5 -35 -4 1 -5 -54 -7 0 -5 2 -10zM-54 44l0 5 22 3 4 -37 -23 -3 -1 9 1 0 0 5 -2 0 -2 17 1 1zM50 56l2 0 6 -39 -14 -1 -1 8 -10 -1 -5 37 21 2 1 -6z";

function BuildingOverlay() {
  return (
    <>
        <path d="M-80 96l-16 -2 -2 0 2 -23 19 -152 -2 -1 2 -17 32 4 1 -7 5 0 -1 4 15 2 0 -4 17 2 0 3 46 6 0 -3 17 2 0 3 14 2 1 -3 4 0 0 7 32 4 -1 14 -3 0 -12 104 1 0 -3 27 -2 0 -6 48 -18 -2 -2 14 -54 -6 0 5 -35 -4 1 -5 -54 -7 0 -5 2 -10zM-54 44l0 5 22 3 4 -37 -23 -3 -1 9 1 0 0 5 -2 0 -2 17 1 1zM50 56l2 0 6 -39 -14 -1 -1 8 -10 -1 -5 37 21 2 1 -6z" fill="#f2b705" fillOpacity="0.13" stroke="#14213d" strokeWidth="7" strokeLinejoin="round">
        </path>
        <path d="M-80 96l-16 -2 -2 0 2 -23 19 -152 -2 -1 2 -17 32 4 1 -7 5 0 -1 4 15 2 0 -4 17 2 0 3 46 6 0 -3 17 2 0 3 14 2 1 -3 4 0 0 7 32 4 -1 14 -3 0 -12 104 1 0 -3 27 -2 0 -6 48 -18 -2 -2 14 -54 -6 0 5 -35 -4 1 -5 -54 -7 0 -5 2 -10zM-54 44l0 5 22 3 4 -37 -23 -3 -1 9 1 0 0 5 -2 0 -2 17 1 1zM50 56l2 0 6 -39 -14 -1 -1 8 -10 -1 -5 37 21 2 1 -6z" fill="none" stroke="#ffd02e" strokeWidth="4" strokeLinejoin="round">
        </path>
        <g fontWeight="700" fontSize="15">
        <path d="M-105.7 136.1L78.0 158.3" stroke="#14213d" strokeWidth="4.2">
        </path>
        <path d="M-105.7 136.1L78.0 158.3" stroke="#fff" strokeWidth="1.8">
        </path>
        <path d="M-98.2 -108.9L-124.9 111.6" stroke="#14213d" strokeWidth="4.2">
        </path>
        <path d="M-98.2 -108.9L-124.9 111.6" stroke="#fff" strokeWidth="1.8">
        </path>
        <path d="M-106.54095787184254 129.1L-105.7 143.1" stroke="#14213d" strokeWidth="4.2">
        </path>
        <path d="M-106.54095787184254 129.1L-105.7 143.1" stroke="#fff" strokeWidth="1.8">
        </path>
        <path d="M77.15904212815747 151.3L78.0 165.3" stroke="#14213d" strokeWidth="4.2">
        </path>
        <path d="M77.15904212815747 151.3L78.0 165.3" stroke="#fff" strokeWidth="1.8">
        </path>
        <path d="M-105.2 -108.9L-91.2 -108.9" stroke="#14213d" strokeWidth="4.2">
        </path>
        <path d="M-105.2 -108.9L-91.2 -108.9" stroke="#fff" strokeWidth="1.8">
        </path>
        <path d="M-131.9 111.6L-117.9 111.6" stroke="#14213d" strokeWidth="4.2">
        </path>
        <path d="M-131.9 111.6L-117.9 111.6" stroke="#fff" strokeWidth="1.8">
        </path>
        <text x="-16.2" y="167.3" textAnchor="middle" fill="#fff" paintOrder="stroke" stroke="#14213d" strokeWidth="4.8" strokeLinejoin="round" transform="rotate(6.9 -16.2 167.3)">46,3 m</text>
        <text x="-119.0" y="0.4" textAnchor="middle" fill="#fff" paintOrder="stroke" stroke="#14213d" strokeWidth="4.8" strokeLinejoin="round" transform="rotate(-83.1 -119.0 0.4)">55,5 m</text>
        <text x="14" y="-58" textAnchor="middle" fill="#fff" paintOrder="stroke" stroke="#14213d" strokeWidth="4.8" strokeLinejoin="round" >výška 25 m</text>
        <text x="-44" y="110" textAnchor="middle" fill="#fff" paintOrder="stroke" stroke="#14213d" strokeWidth="4.8" strokeLinejoin="round" >věž 51 m</text>
        </g>
    </>
  );
}
