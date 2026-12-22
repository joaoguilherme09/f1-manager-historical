// Pinturas dos carros na visão de cima, a partir dos designs históricos já cadastrados no jogo:
// - o formato vem da mesma divisão por era do desenho lateral (CarSvg): bico alto (2010–11),
//   bico em degrau (2012–13), bico "dedo" (2014), bico curto (2015–16), carros largos com bico
//   largo (2017+), barbatana (2010 e 2017), T-wing (2017), Halo (2018+), asas 2019, corte no assoalho (2021);
// - as cores vêm do sprite original da equipe/ano (public/cars, mesmo mapa do CarSvg), lidas coluna a
//   coluna do bico à traseira, ou, sem sprite, das cores da equipe na temporada (color/color2).
import { spriteFor } from '../components/CarSvg';

export type NoseKind = 'alto' | 'degrau' | 'dedo' | 'curto' | 'largo';
