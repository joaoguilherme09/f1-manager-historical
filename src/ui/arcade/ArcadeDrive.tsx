import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  type ArcadeSession, type SessionSummary, createSession, drsAllowed, finish, requestPit, restartLap, saveSession, seasonEntries, setPaused, stepSession, summarize,
} from '../../engine/arcade';
import { arcadeKV, useArcade } from '../../store/arcade';
import { useGame } from '../../store/game';
import { Modal } from '../components/ui';
import Hud from './Hud';
import HudSettings from './HudSettings';
import { KEY_HELP, readControls, useKeyboard } from './input';
import PitPanel from './PitPanel';
import { buildTrackPaths, cameraFor, drawWorld } from './render';

const DT = 1 / 120;

interface Confirm { text: string; run: () => void }
