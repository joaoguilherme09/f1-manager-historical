import { useEffect, useMemo, useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { CATEGORY_ICON, CATEGORY_LABEL, KIND_COLOR, KIND_LABEL, PORTALS, PORTAL_IDS, RUMOR_LEVEL_LABEL } from '../../data/portals';
import { SUPPLIER_NAME } from '../../data/regulations';
import { getTrack } from '../../data/tracks';
import { openDecisions, paddock, paddockSync, playerDriver, voteDecision } from '../../engine/paddock';
import { MOMENT_LABEL, TONE_LABEL, answerQuestion, skipConference } from '../../engine/paddock/interviews';
import { rep, repLabel } from '../../engine/paddock/reputation';
import { RIVALRY_KIND_LABEL, rivalryHeat } from '../../engine/paddock/rivalries';
import { allArticles, tn } from '../../engine/paddock/state';
import type { Article, ArticleKind, Career, EngineSupplier, PaddockCategory, PortalId, Rivalry, Rumor } from '../../engine/types';
import { useGame, type Screen } from '../../store/game';
import { useCareer } from '../App';
import CarSvg from '../components/CarSvg';
import TrackArt from '../components/TrackArt';
import { Empty, Meter, Modal, PageTitle, Panel, Tabs, TeamDot } from '../components/ui';

type Tab = 'inicio' | 'portais' | 'feed' | 'rumores' | 'entrevistas' | 'rivalidades' | 'politica';

let pendingTab: Tab | null = null;
/** Abre o paddock direto numa aba (usado pelo aviso de coletiva na sede). */
export function openPaddock(setScreen: (s: Screen) => void, tab: Tab) { pendingTab = tab; setScreen('paddock'); }

// ---------- Identidade visual ----------
const FONT: Record<string, string> = {
  serif: 'font-serif font-black', sans: 'font-sans font-extrabold', mono: 'font-mono font-bold', italic: 'font-sans font-black italic',
  round: 'font-sans font-black tracking-tight', block: 'font-sans font-black uppercase tracking-widest',
};
