// Vetores 2D e utilidades geométricas da pilotagem arcade (unidades: metros, segundos, radianos).
// O mundo usa o mesmo sistema do TrackMap/canvas: x para a direita, y para baixo.

export interface Vec { x: number; y: number }

export const vec = (x: number, y: number): Vec => ({ x, y });
