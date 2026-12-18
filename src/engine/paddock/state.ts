// Estado do paddock: criação sob demanda (saves antigos), gerador próprio, publicação e histórico.
import { DRIVERS } from '../../data/drivers';
import { PORTALS } from '../../data/portals';
import { Rng } from '../rng';
import type { Article, Career, PaddockState, PortalId } from '../types';

/** Limite do feed recente; as publicações importantes ficam no arquivo permanente. */
export const FEED_LIMIT = 220;
export const ARCHIVE_LIMIT = 450;
export const INTERVIEW_LIMIT = 160;
export const RUMOR_LIMIT = 220;
