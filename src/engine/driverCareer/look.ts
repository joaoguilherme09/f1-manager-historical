// Aparência do piloto: desenhos de capacete e paleta de cores prontas para a criação.
import type { DCHelmetDesign, DCLook } from './types';

/** Desenhos de capacete inspirados nos estilos comuns do automobilismo (sem copiar capacetes reais). */
export const HELMET_DESIGNS: { id: DCHelmetDesign; label: string }[] = [
  { id: 'liso', label: 'Liso' }, { id: 'faixa', label: 'Faixa' }, { id: 'listras', label: 'Listras' }, { id: 'estrela', label: 'Estrela' },
  { id: 'dividido', label: 'Dividido' }, { id: 'diagonal', label: 'Diagonal' }, { id: 'chevron', label: 'Chevron' }, { id: 'coroa', label: 'Coroa' },
  { id: 'chamas', label: 'Chamas' }, { id: 'xadrez', label: 'Quadriculado' }, { id: 'raio', label: 'Raio' }, { id: 'degrade', label: 'Degradê' },
  { id: 'bolinhas', label: 'Bolinhas' }, { id: 'alvo', label: 'Alvo' }, { id: 'filetes', label: 'Filetes' }, { id: 'arco', label: 'Arco' },
];

/** Cores prontas do capacete (principal e secundária). */
export const HELMET_COLORS: { hex: string; label: string }[] = [
  { hex: '#f5f5f5', label: 'Branco' }, { hex: '#111111', label: 'Preto' }, { hex: '#8e8e93', label: 'Cinza' }, { hex: '#c0c4c8', label: 'Prata' },
  { hex: '#e10600', label: 'Vermelho' }, { hex: '#7a1022', label: 'Vinho' }, { hex: '#ff8000', label: 'Laranja' }, { hex: '#ffd400', label: 'Amarelo' },
  { hex: '#c9a227', label: 'Dourado' }, { hex: '#00a650', label: 'Verde' }, { hex: '#9be22d', label: 'Verde-limão' }, { hex: '#3ec6f0', label: 'Azul-claro' },
  { hex: '#0057d9', label: 'Azul' }, { hex: '#0b1f4b', label: 'Azul-marinho' }, { hex: '#6b2fbf', label: 'Roxo' }, { hex: '#ff4fa3', label: 'Rosa' },
];

/** Confere se o capacete usa um desenho e cores da lista. */
export function validateLook(l: DCLook): string | null {
  if (!HELMET_DESIGNS.some((d) => d.id === l.design)) return 'Escolha um desenho de capacete.';
  if (!HELMET_COLORS.some((c) => c.hex === l.helmet)) return 'Escolha a cor principal do capacete.';
  if (!HELMET_COLORS.some((c) => c.hex === l.helmet2)) return 'Escolha a cor secundária do capacete.';
  return null;
}
