// Aparência do piloto: desenhos de capacete e paleta de cores prontas para a criação.
import type { DCHelmetDesign, DCLook } from './types';

/** Desenhos de capacete inspirados nos estilos comuns do automobilismo (sem copiar capacetes reais). */
export const HELMET_DESIGNS: { id: DCHelmetDesign; label: string }[] = [
  { id: 'liso', label: 'Liso' }, { id: 'faixa', label: 'Faixa' }, { id: 'listras', label: 'Listras' }, { id: 'estrela', label: 'Estrela' },
  { id: 'dividido', label: 'Dividido' }, { id: 'diagonal', label: 'Diagonal' }, { id: 'chevron', label: 'Chevron' }, { id: 'coroa', label: 'Coroa' },
  { id: 'chamas', label: 'Chamas' }, { id: 'xadrez', label: 'Quadriculado' }, { id: 'raio', label: 'Raio' }, { id: 'degrade', label: 'Degradê' },
  { id: 'bolinhas', label: 'Bolinhas' }, { id: 'alvo', label: 'Alvo' }, { id: 'filetes', label: 'Filetes' }, { id: 'arco', label: 'Arco' },
];
