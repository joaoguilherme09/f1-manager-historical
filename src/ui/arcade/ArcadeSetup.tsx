import { useEffect, useMemo, useState } from 'react';
import { DRIVERS } from '../../data/drivers';
import { getRegs } from '../../data/regulations';
import {
  type GearMode, type Records, arcadeCompounds, arcadeTracks, arcadeYears, buildSpec, fmtLap, loadRecords, missingTracks, practiceMinutes,
  recordKey, seasonEntries, seasonTeam, tyreContext,
} from '../../engine/arcade';
import { arcadeKV, useArcade } from '../../store/arcade';
import { Panel, TeamDot, Tyre } from '../components/ui';
import { KEY_HELP } from './input';

const clampChoice = <T,>(list: T[], v: T | undefined, fb: T) => (v !== undefined && list.includes(v) ? v : fb);
