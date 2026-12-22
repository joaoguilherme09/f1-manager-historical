import { useEffect, useRef, useState } from 'react';
import { type EraShape, type Livery, cachedLivery, loadLivery } from './livery';
import { drawCarShape } from './render';

const NOSE: Record<EraShape['nose'], string> = { alto: 'bico alto', degrau: 'bico em degrau', dedo: 'bico "dedo"', curto: 'bico curto', largo: 'bico largo' };
