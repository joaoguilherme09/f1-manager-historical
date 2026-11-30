// Informações enciclopédicas dos circuitos (não influenciam a simulação).
export interface TrackInfo {
  city: string;
  since: number; // ano do primeiro GP de F1 no local
  corners?: number;
  spot: string; // trecho mais famoso
  fact: string;
}

const I = (city: string, since: number, corners: number | undefined, spot: string, fact: string): TrackInfo => ({ city, since, corners, spot, fact });

export const TRACK_INFO: Record<string, TrackInfo> = {
};
