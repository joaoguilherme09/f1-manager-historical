// Geração de notícias: transforma um acontecimento da simulação em publicações de vários portais.
// Cada portal tem um ângulo próprio (cobertura geral, estratégia, mercado, polêmica, fofoca,
// comunicado). O humor está só na forma de escrever: nomes, posições, números e contratos vêm
// sempre do acontecimento real.
import { PORTALS } from '../../data/portals';
import { SUPPLIER_NAME } from '../../data/regulations';
import { getTrack } from '../../data/tracks';
import { PART_NAME } from '../car';
import type { Rng } from '../rng';
import type { Article, ArticleKind, Career, EngineSupplier, PaddockCategory, PartId, PortalId, Rivalry } from '../types';
import { findRivalry } from './rivalries';
import { dn, publish, surname, tn, tshort } from './state';
