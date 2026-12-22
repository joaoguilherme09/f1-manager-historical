import { useEffect, useRef, useState } from 'react';
import { type EraShape, type Livery, cachedLivery, loadLivery } from './livery';
import { drawCarShape } from './render';

const NOSE: Record<EraShape['nose'], string> = { alto: 'bico alto', degrau: 'bico em degrau', dedo: 'bico "dedo"', curto: 'bico curto', largo: 'bico largo' };

/** Resumo das características de época do desenho (mostrado na ficha). */
export function shapeNotes(sh: EraShape) {
  const out = [NOSE[sh.nose], sh.wide ? 'carro largo (2,0 m)' : 'carro estreito (1,8 m)'];
  if (sh.fin) out.push('barbatana');
  if (sh.tWing) out.push('T-wing');
  if (sh.halo) out.push('Halo');
  if (sh.simpleFrontWing) out.push('asa dianteira 2019');
  if (sh.floorCut) out.push('corte no assoalho');
  return out;
}

/** O carro visto de cima, como aparece na pista: formato da era e pintura da equipe na temporada. */
export default function CarPreview({ teamId, year, color, color2, length, width }: { teamId: string; year: number; color: string; color2: string; length: number; width: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [liv, setLiv] = useState<Livery>(() => cachedLivery(teamId, year, color, color2));
  useEffect(() => {
    let alive = true;
    setLiv(cachedLivery(teamId, year, color, color2));
    void loadLivery(teamId, year, color, color2).then((l) => { if (alive) setLiv(l); });
    return () => { alive = false; };
  }, [teamId, year, color, color2]);
  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    const k = (cv.width - 16) / length;
    ctx.translate(cv.width / 2, cv.height / 2);
    ctx.scale(k, k);
    drawCarShape(ctx, { x: 0, y: 0, h: 0, steer: 0, L: length, W: width }, liv, null);
  }, [liv, length, width]);
  return (
    <div>
      <canvas ref={ref} width={300} height={130} className="w-full max-w-[300px] block mx-auto" aria-label={`Carro ${year} visto de cima`} />
      <div className="text-[11px] text-muted text-center">
        {liv.source === 'sprite' ? 'Pintura lida do desenho original da equipe' : 'Cores da equipe na temporada'} · {shapeNotes(liv.shape).join(' · ')}
      </div>
    </div>
  );
}
