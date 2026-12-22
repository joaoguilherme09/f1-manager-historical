import type { PartId } from '../../engine/types';

// Desenho lateral do carro, paramétrico por era e pelas cores da equipe.
// Detalhes de época: barbatana (2010, 2017), bico alto (2010–11), bico em degrau (2012–13),
// bico "dedo" (2014), carros largos (2017+), Halo (2018+), asas 2019, corte no assoalho (2021).
// Sprites em pixel art que substituem o desenho vetorial para uma equipe/ano específicos.
// Chave: `${teamId}-${ano}`; arquivo em /public/cars. Exibidos na orientação original da imagem.
const SPRITES: Record<string, string> = {
  'rbr-2010': '/cars/rbr-2010.png',
  'mclaren-2010': '/cars/mclaren-2010.png',
  'ferrari-2010': '/cars/ferrari-2010.png',
  'mercedes-2010': '/cars/mercedes-2010.png',
  'enstone-2010': '/cars/enstone-2010.png',
  'silverstone-2010': '/cars/silverstone-2010.png',
  'caterham-2010': '/cars/caterham-2010.png',
  'faenza-2010': '/cars/faenza-2010.png',
  'williams-2010': '/cars/williams-2010.png',
  'hrt-2010': '/cars/hrt-2010.png',
  'hinwil-2010': '/cars/hinwil-2010.png',
  'marussia-2010': '/cars/marussia-2010.png',
};

/** Sprite cadastrado para a equipe/ano (também usado pela pilotagem arcade para ler a pintura). */
export function spriteFor(teamId: string | undefined, year: number): string | undefined {
  return teamId ? SPRITES[`${teamId}-${year}`] : undefined;
}

export default function CarSvg({ year, color, color2, highlight, label, teamId, className = '' }: { year: number; color: string; color2: string; highlight?: PartId | null; label?: string; teamId?: string; className?: string }) {
  const sprite = spriteFor(teamId, year);
  if (sprite) {
    return (
      <svg viewBox="0 0 640 190" className={className} role="img" aria-label={label ?? `Carro ${year}`}>
        <ellipse cx="330" cy="166" rx="300" ry="10" fill="#000" opacity="0.45" />
        <image href={sprite} x="24" y="28" width="596" height="132" preserveAspectRatio="xMidYMid meet" style={{ imageRendering: 'pixelated' }} />
      </svg>
    );
  }
  const wide = year >= 2017;
  const rWheel = wide ? 33 : 30;
  const fWheel = wide ? 31 : 28;
  const rwTop = year <= 2016 ? 28 : year <= 2018 ? 50 : 38;
  const hl = (p: PartId) => (highlight === p ? { stroke: '#ff3b30', strokeWidth: 3, filter: 'url(#glow)' } : {});
  const dark = '#15171c';

  let nose = '';
  if (year <= 2011) nose = 'M345 82 L455 88 L566 104 L566 112 L455 112 L345 114 Z';
  else if (year <= 2013) nose = 'M345 80 L405 80 L412 94 L568 108 L568 116 L455 116 L345 116 Z';
  else if (year === 2014) nose = 'M345 84 L470 98 L520 114 L590 124 L590 128 L520 124 L470 116 L345 116 Z';
  else if (year <= 2016) nose = 'M345 84 L470 98 L572 116 L572 124 L470 120 L345 117 Z';
  else nose = 'M345 82 L470 96 L578 114 L580 124 L470 122 L345 118 Z';

  const bigFin = year === 2010 || year === 2017;
  const fin = bigFin ? `M252 58 L84 ${rwTop + 8} L84 92 L160 80 Z` : year <= 2016 ? 'M240 62 L180 66 L178 76 Z' : 'M245 60 L150 66 L120 86 L170 80 Z';

  return (
    <svg viewBox="0 0 640 190" className={className} role="img" aria-label={label ?? `Carro ${year}`}>
      <defs>
        <filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        <linearGradient id="body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} /><stop offset="1" stopColor={color} stopOpacity="0.82" /></linearGradient>
      </defs>
      <ellipse cx="330" cy="166" rx="300" ry="10" fill="#000" opacity="0.45" />

      {/* assoalho */}
      <g id="floor" {...hl('floor')}>
        <path d={year >= 2021 ? 'M70 140 L150 140 L172 146 L505 146 L505 140 L182 140 L160 134 L70 134 Z' : 'M70 140 L505 140 L505 146 L70 146 Z'} fill={dark} />
        {year >= 2021 && <path d="M150 140 L172 146 L150 146 Z" fill="#0b0d12" />}
      </g>
      {/* difusor */}
      <path d="M48 146 L95 146 L95 128 L60 120 Z" fill="#22252c" {...hl('diffuser')} />

      {/* asa traseira */}
      <g {...hl('rearWing')}>
        <rect x="28" y={rwTop} width="54" height={wide ? 84 - (rwTop - 28) : 82} rx="3" fill={color2} />
        <rect x="22" y={rwTop - 2} width="66" height="9" rx="2" fill={dark} />
        <rect x="24" y={rwTop + 10} width="62" height="7" rx="2" fill={dark} />
        <rect x="70" y={rwTop + 20} width="10" height="70" fill={dark} />
      </g>

      {/* barbatana */}
      <path d={fin} fill={color} opacity="0.95" {...hl('engine')} />
      {year === 2017 && <rect x="88" y="96" width="34" height="4" rx="2" fill={dark} />}

      {/* rodas traseiras e suspensão */}
      <g {...hl('suspension')}>
        <line x1="120" y1="122" x2="190" y2="112" stroke="#444" strokeWidth="4" />
        <line x1="120" y1="122" x2="190" y2="128" stroke="#444" strokeWidth="4" />
        <line x1="482" y1="124" x2="420" y2="110" stroke="#444" strokeWidth="4" />
        <line x1="482" y1="124" x2="420" y2="126" stroke="#444" strokeWidth="4" />
      </g>

      {/* corpo / cobertura do motor */}
      <path d="M70 122 L92 96 L170 70 L248 54 L268 54 L272 66 L292 74 L345 80 L345 118 L190 132 L70 132 Z" fill="url(#body)" {...hl('gearbox')} />
      {/* faixa da pintura */}
      <path d="M92 104 L250 74 L345 92 L345 100 L250 84 L100 112 Z" fill={color2} opacity="0.9" />
      {/* sidepod */}
      <path d={wide ? 'M180 96 C230 88 300 88 330 94 L334 120 C300 130 230 134 196 132 Z' : 'M180 98 L326 96 L330 122 L196 130 Z'} fill={color} stroke="#000" strokeOpacity="0.25" {...hl('sidepods')} />
      <path d="M318 96 L334 96 L336 116 L322 118 Z" fill="#0b0d12" {...hl('cooling')} />
      {/* entrada de ar / motor */}
      <path d="M248 54 L268 54 L270 66 L252 66 Z" fill="#0b0d12" {...hl('engine')} />

      {/* bico */}
      <path d={nose} fill={color} {...hl('nose')} />
      <path d={nose} fill="none" stroke="#000" strokeOpacity="0.25" />

      {/* piloto e Halo */}
      <circle cx="300" cy="70" r="11" fill={color2} stroke="#000" strokeOpacity="0.4" />
      <rect x="296" y="66" width="13" height="5" rx="2" fill="#111" />
      {year >= 2018 && <path d="M258 64 C280 52 318 52 336 64 L344 82 L338 82 L330 68 C314 60 284 60 264 70 Z" fill="#1d1f24" stroke="#555" strokeWidth="1" />}
      {year >= 2014 && year <= 2016 && <rect x="340" y="80" width="4" height="10" fill="#333" />}

      {/* asa dianteira */}
      <g {...hl('frontWing')}>
        {year >= 2019 ? (
          <>
            <rect x="505" y="128" width="112" height="6" rx="3" fill={dark} />
            <rect x="510" y="138" width="110" height="6" rx="3" fill={dark} />
            <rect x="598" y="118" width="20" height="30" rx="3" fill={color2} />
          </>
        ) : (
          <>
            <rect x="505" y="134" width="108" height="5" rx="2" fill={dark} />
            <rect x="512" y="140" width="104" height="4" rx="2" fill={dark} />
            <rect x="520" y="128" width="80" height="4" rx="2" fill={dark} />
            <rect x="528" y="122" width="60" height="4" rx="2" fill={dark} />
            <rect x="600" y="124" width="16" height="24" rx="3" fill={color2} />
          </>
        )}
      </g>

      {/* rodas */}
      {[{ x: 120, y: 150 - rWheel + 4, r: rWheel }, { x: 482, y: 150 - fWheel + 4, r: fWheel }].map((w, i) => (
        <g key={i}>
          <circle cx={w.x} cy={w.y} r={w.r} fill="#0e0e10" />
          <circle cx={w.x} cy={w.y} r={w.r - 4} fill="none" stroke="#ffd60a" strokeOpacity="0.5" strokeWidth="1.5" strokeDasharray="12 8" />
          <circle cx={w.x} cy={w.y} r={w.r * 0.48} fill="#2b2e35" />
          <circle cx={w.x} cy={w.y} r={w.r * 0.48} fill="none" stroke="#e10600" strokeOpacity={highlight === 'brakes' ? 1 : 0} strokeWidth="4" filter={highlight === 'brakes' ? 'url(#glow)' : undefined} />
          <circle cx={w.x} cy={w.y} r={4} fill="#888" />
        </g>
      ))}
      {label && <text x="200" y="118" fontSize="13" fontWeight="700" fill={color2} fontFamily="Titillium Web" opacity="0.95">{label}</text>}
    </svg>
  );
}
