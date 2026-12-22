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
