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

export function PortalLogo({ id, size = 'md' }: { id: PortalId; size?: 'sm' | 'md' | 'lg' }) {
  const p = PORTALS[id];
  const s = size === 'sm' ? 'h-6 text-[10px] px-1.5' : size === 'lg' ? 'h-12 text-lg px-3' : 'h-8 text-xs px-2';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md shrink-0 ${s}`} style={{ background: p.logo.bg, color: p.logo.fg, border: `1px solid ${p.logo.accent}55` }} title={`${p.name} — inspirado em ${p.inspiredBy}`}>
      <span className={`${FONT[p.logo.font]} leading-none`} style={{ color: p.logo.accent }}>{p.logo.glyph}</span>
      <span className={`${FONT[p.logo.font]} leading-none whitespace-nowrap`}>{p.name}</span>
    </span>
  );
}

function KindBadge({ kind }: { kind: ArticleKind }) {
  return <span className="chip text-[10px] uppercase tracking-wider" style={{ background: `${KIND_COLOR[kind]}22`, color: KIND_COLOR[kind] }}>{KIND_LABEL[kind]}</span>;
}

const fmtDate = (d: string) => { const [y, m, dd] = d.slice(0, 10).split('-'); return `${dd}/${m}/${y} · ${d.slice(11, 16)}`; };
const stars = (n: number) => '●'.repeat(n) + '○'.repeat(5 - n);

function ArticleImage({ a, className = '' }: { a: Article; className?: string }) {
  const c = useCareer();
  if (a.image?.kind === 'track') {
    const t = getTrack(a.image.ref);
    if (t) return <div className={`bg-[#0b0e13] grid place-items-center overflow-hidden ${className}`}><TrackArt track={t} className="w-full h-full p-2" /></div>;
  }
  if (a.image?.kind === 'car' && c.teams[a.image.ref]) {
    const t = c.teams[a.image.ref];
    return <div className={`grid place-items-center overflow-hidden ${className}`} style={{ background: `linear-gradient(135deg, ${t.color}33, #0b0e13 70%)` }}><CarSvg year={c.year} color={t.color} color2={t.color2} teamId={t.id} className="w-full h-full p-1" /></div>;
  }
  return <div className={`grid place-items-center text-3xl ${className}`} style={{ background: `linear-gradient(135deg, ${PORTALS[a.portal].logo.bg}55, #0b0e13 80%)` }}>{CATEGORY_ICON[a.category]}</div>;
}

function ArticleCard({ a, onOpen, big }: { a: Article; onOpen: (a: Article) => void; big?: boolean }) {
  return (
    <button onClick={() => onOpen(a)} className={`text-left w-full panel overflow-hidden hover:border-accent/60 transition flex ${big ? 'flex-col' : 'gap-3 p-3'}`}>
      {big ? <ArticleImage a={a} className="h-36 w-full" /> : <ArticleImage a={a} className="w-20 h-16 rounded-md shrink-0" />}
      <div className={`min-w-0 flex-1 ${big ? 'p-3' : ''}`}>
        <div className="flex flex-wrap items-center gap-1.5 mb-1"><PortalLogo id={a.portal} size="sm" /><KindBadge kind={a.kind} /></div>
        <div className={`font-bold leading-snug ${big ? 'text-lg' : 'text-sm'}`}>{a.headline}</div>
        {a.sub && <div className="text-xs text-muted mt-0.5 line-clamp-1">{a.sub}</div>}
        <div className="text-[11px] text-muted mt-1">{CATEGORY_ICON[a.category]} {CATEGORY_LABEL[a.category]} · {fmtDate(a.date)}</div>
      </div>
    </button>
  );
}

function ArticleModal({ a, onClose, onOpen }: { a: Article | null; onClose: () => void; onOpen: (a: Article) => void }) {
  const c = useCareer();
  if (!a) return null;
  const all = allArticles(c);
  const others = all.filter((x) => x.event === a.event && x.id !== a.id);
  const related = all.filter((x) => x.event !== a.event && x.id !== a.id && (x.teams.some((t) => a.teams.includes(t)) || x.drivers.some((d) => a.drivers.includes(d)))).slice(0, 5);
  const p = PORTALS[a.portal];
  return (
    <Modal open onClose={onClose} title={p.name} wide>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2"><PortalLogo id={a.portal} /><KindBadge kind={a.kind} /><span className="text-[11px] text-muted">{CATEGORY_ICON[a.category]} {CATEGORY_LABEL[a.category]}</span><span className="text-[11px] text-muted ml-auto" title="Importância">{stars(a.importance)}</span></div>
        {a.kind === 'rumor' && <div className="text-xs rounded-md px-3 py-2 bg-[#ff9f0a]/10 text-[#ffbf5a] border border-[#ff9f0a]/30">Rumor: informação não confirmada oficialmente.</div>}
        <h2 className="text-2xl font-black leading-tight">{a.headline}</h2>
        {a.sub && <div className="text-muted">{a.sub}</div>}
        <ArticleImage a={a} className="h-44 w-full rounded-lg" />
        <div className="text-[11px] text-muted">{fmtDate(a.date)} · {a.year}, {a.round === 0 && a.date < `${a.year}-03-15` ? 'pré-temporada' : `etapa ${a.round + 1}`}</div>
        <div className="text-sm leading-relaxed whitespace-pre-line">{a.body}</div>
        {(a.drivers.length > 0 || a.teams.length > 0) && (
          <div className="flex flex-wrap gap-1.5 text-xs">
            {a.teams.map((t) => <span key={t} className="chip bg-panel2"><TeamDot color={c.teams[t]?.color ?? '#555'} color2={c.teams[t]?.color2} size={10} />{tn(c, t)}</span>)}
            {a.drivers.map((d) => <span key={d} className="chip bg-panel2">{DRIVERS[d]?.nat} {DRIVERS[d]?.name ?? d}</span>)}
          </div>
        )}
        {others.length > 0 && (
          <div><div className="panel-h px-0">Outras coberturas do mesmo fato</div><div className="space-y-2">{others.map((x) => <ArticleCard key={x.id} a={x} onOpen={onOpen} />)}</div></div>
        )}
        {related.length > 0 && (
          <div><div className="panel-h px-0">Notícias relacionadas</div><div className="space-y-2">{related.map((x) => <ArticleCard key={x.id} a={x} onOpen={onOpen} />)}</div></div>
        )}
        <div className="text-[11px] text-muted">{p.name} é um portal fictício (inspirado em {p.inspiredBy}). Credibilidade {p.credibility}/100 · sensacionalismo {p.sensationalism}/100.</div>
      </div>
    </Modal>
  );
}

// ---------- Indicadores ----------
function MetersPanel() {
  const c = useCareer();
  const p = paddock(c);
  const boss = rep(c, 'chefe'), team = rep(c, `t:${c.playerTeamId}`);
  const me = playerDriver(c);
  return (
    <Panel title="Imagem pública e pressão">
      <div className="grid sm:grid-cols-2 gap-3">
        <Meter label={`Reputação do chefe · ${repLabel(boss)}`} value={boss} color="#0a84ff" />
        <Meter label={`Imagem da equipe · ${repLabel(team)}`} value={team} color="#64d2ff" />
        {me && <Meter label={`Imagem de ${DRIVERS[me].name} · ${repLabel(rep(c, `d:${me}`))}`} value={rep(c, `d:${me}`)} color="#bf5af2" />}
        <Meter label="Pressão da imprensa" value={p.meters.pressure} color={p.meters.pressure > 70 ? '#ff453a' : '#ff9f0a'} />
        <Meter label="Expectativa da torcida" value={p.meters.fans} color="#ffd60a" />
        <Meter label="Satisfação dos proprietários" value={p.meters.owners} color="#30d158" />
        <Meter label="Confiança dos funcionários" value={p.meters.staff} color="#a3e635" />
        <Meter label="Interesse dos patrocinadores" value={p.meters.sponsors} color="#5e5ce6" />
      </div>
      <div className="text-[11px] text-muted mt-3">Declarações, resultados e promessas mexem nesses números aos poucos. Patrocinadores e imagem influenciam a receita; a reputação do chefe pesa nas negociações com pilotos.</div>
    </Panel>
  );
}

// ---------- Coletiva ----------
function ConferencePanel() {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate), toast = useGame((s) => s.toast);
  const conf = paddock(c).conference;
  if (!conf) return <Panel title="Coletiva de imprensa"><Empty>Nenhuma coletiva no momento. A imprensa aparece depois dos GPs, na pré-temporada e no fim do ano.</Empty></Panel>;
  const who = conf.role === 'chefe' ? 'Você responde como chefe da equipe' : `Você responde como ${DRIVERS[conf.subject]?.name ?? 'seu piloto'}`;
  return (
    <Panel title={`🎙️ ${MOMENT_LABEL[conf.moment]}`} right={<button className="btn-ghost btn-sm" onClick={() => mutate((cc) => skipConference(cc))}>Dispensar</button>}>
      <div className="text-xs text-muted mb-3">{conf.context} {who}. Dispensar sem responder aumenta um pouco a pressão.</div>
      <div className="space-y-4">
        {conf.questions.map((q, qi) => {
          const ans = conf.answers[qi];
          return (
            <div key={q.id} className="rounded-lg border border-line p-3">
              <div className="flex items-center gap-2 mb-1"><PortalLogo id={q.portal} size="sm" /><span className="text-xs text-muted">{q.journalist}</span></div>
              <div className="font-semibold text-sm mb-2">“{q.text}”</div>
              <div className="grid gap-1.5">
                {q.options.map((o, oi) => (
                  <button key={oi} disabled={ans !== null}
                    onClick={() => { const r = mutate((cc) => answerQuestion(cc, qi, oi)); if (r && !r.ok) toast(r.msg ?? 'Erro', 'err'); else if (r?.effects.length) toast(r.effects.join(' · '), 'info'); }}
                    className={`text-left text-sm rounded-md px-3 py-2 border transition ${ans === oi ? 'border-accent bg-accent/15' : ans !== null ? 'border-line opacity-40' : 'border-line bg-panel2 hover:border-accent/60'}`}>
                    <span className="text-[10px] uppercase tracking-wider text-muted mr-2">{TONE_LABEL[o.tone]}</span>{o.text}
                  </button>
                ))}
              </div>
              {ans !== null && conf.effects?.[qi]?.length ? <div className="text-[11px] text-muted mt-2">{conf.effects[qi].join(' · ')}</div> : null}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function InterviewHistory() {
  const c = useCareer();
  const [aiToo, setAi] = useState(false);
  const list = paddock(c).interviews.filter((i) => aiToo || !i.ai);
  return (
    <Panel title="Histórico de entrevistas" right={<label className="text-xs text-muted flex items-center gap-1"><input type="checkbox" checked={aiToo} onChange={(e) => setAi(e.target.checked)} /> incluir outras equipes</label>}>
      {!list.length ? <Empty>Nenhuma entrevista registrada.</Empty> : (
        <ul className="divide-y divide-line">
          {list.slice(0, 40).map((i) => (
            <li key={i.id} className="py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted mb-1">
                <TeamDot color={c.teams[i.teamId]?.color ?? '#555'} color2={c.teams[i.teamId]?.color2} size={10} />
                <span className="font-semibold text-white">{i.role === 'chefe' ? `Chefe da ${tn(c, i.teamId)}` : DRIVERS[i.subject]?.name}</span>
                <span>{MOMENT_LABEL[i.moment]} · {i.year}, etapa {i.round + 1}</span>{i.ai && <span className="chip bg-panel2">IA</span>}
              </div>
              {i.qa.map((x, k) => (
                <div key={k} className="mb-1.5">
                  <div className="text-muted text-xs">{PORTALS[x.portal].name}: “{x.q}”</div>
                  <div>“{x.a}” <span className="text-[10px] uppercase tracking-wider text-muted">· {TONE_LABEL[x.tone]}</span></div>
                  {x.effects.length > 0 && <div className="text-[11px] text-muted">{x.effects.join(' · ')}</div>}
                </div>
              ))}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ---------- Rumores ----------
function RumorRow({ r }: { r: Rumor }) {
  const c = useCareer();
  const color = r.status === 'confirmado' ? '#30d158' : r.status === 'desmentido' ? '#ff453a' : r.status === 'segredo' ? '#bf5af2' : r.status === 'ativo' ? '#ff9f0a' : '#8a93a6';
  return (
    <li className="py-3 text-sm">
      <div className="flex flex-wrap items-center gap-2 mb-1">
        <PortalLogo id={r.portal} size="sm" />
        <span className="chip text-[10px] uppercase" style={{ background: `${color}22`, color }}>{r.status === 'segredo' ? 'confidencial' : r.status}</span>
        <span className="text-[11px] text-muted">{RUMOR_LEVEL_LABEL[r.level]} · {r.year}, etapa {r.round + 1}</span>
      </div>
      <div className="flex gap-0.5 mb-1">{[1, 2, 3, 4, 5, 6].map((n) => <span key={n} className="h-1.5 w-6 rounded-full" style={{ background: n <= r.level ? color : '#2a2f3a' }} />)}</div>
      <div>{r.text.charAt(0).toUpperCase() + r.text.slice(1)}</div>
      {r.outcome && <div className="text-xs text-muted mt-0.5">Desfecho: {r.outcome}{r.resolvedYear ? ` (${r.resolvedYear})` : ''}</div>}
      {r.teams.length > 0 && <div className="text-[11px] text-muted mt-0.5">{r.teams.map((t) => tn(c, t)).join(' · ')}</div>}
    </li>
  );
}

function RumorsTab() {
  const c = useCareer();
  const rs = paddock(c).rumors;
  const secret = rs.filter((r) => r.status === 'segredo');
  const active = rs.filter((r) => r.status === 'ativo');
  const done = rs.filter((r) => r.status !== 'ativo' && r.status !== 'segredo');
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <div className="space-y-4">
        {secret.length > 0 && <Panel title="🔒 Bastidores confidenciais"><div className="text-xs text-muted mb-2">Só você sabe disso, por enquanto. Pode vazar.</div><ul className="divide-y divide-line">{secret.map((r) => <RumorRow key={r.id} r={r} />)}</ul></Panel>}
        <Panel title="Rumores em circulação">{active.length ? <ul className="divide-y divide-line">{active.map((r) => <RumorRow key={r.id} r={r} />)}</ul> : <Empty>O paddock está estranhamente quieto.</Empty>}</Panel>
      </div>
      <Panel title="Confirmados, desmentidos e encerrados">{done.length ? <ul className="divide-y divide-line">{done.slice(0, 60).map((r) => <RumorRow key={r.id} r={r} />)}</ul> : <Empty>Nenhum rumor resolvido ainda.</Empty>}</Panel>
    </div>
  );
}

// ---------- Rivalidades ----------
function rivalName(c: Career, r: Rivalry, id: string) {
  if (r.kind === 'pilotos' || r.kind === 'companheiros') return DRIVERS[id]?.name ?? id;
  if (r.kind === 'fabricantes') return SUPPLIER_NAME[id as EngineSupplier] ?? id;
  return tn(c, id);
}

function RivalriesTab() {
  const c = useCareer();
  const all = [...paddock(c).rivalries].filter((r) => r.active || r.events.length >= 2).sort((a, b) => Number(b.active) - Number(a.active) || b.intensity - a.intensity);
  if (!all.length) return <Panel title="Rivalidades"><Empty>Nenhuma rivalidade por enquanto. Elas nascem de toques, ordens ignoradas, disputas apertadas e declarações.</Empty></Panel>;
  return (
    <div className="grid md:grid-cols-2 gap-3">
      {all.map((r) => (
        <Panel key={r.id} title={`${rivalName(c, r, r.a)} × ${rivalName(c, r, r.b)}`} right={<span className={`chip text-[10px] ${r.active ? 'bg-accent/20 text-accent-soft' : 'bg-panel2 text-muted'}`}>{r.active ? rivalryHeat(r.intensity) : 'Adormecida'}</span>}>
          <div className="text-xs text-muted mb-2">{RIVALRY_KIND_LABEL[r.kind]} · desde {r.since} · origem: {r.cause.toLowerCase()}</div>
          <Meter value={r.intensity} color={r.intensity >= 55 ? '#ff453a' : '#ff9f0a'} label="Intensidade" />
          <ul className="mt-2 space-y-1 text-xs">{r.events.slice(-5).reverse().map((e, i) => <li key={i}><span className="text-muted">{e.year} · etapa {e.round + 1}:</span> {e.text}</li>)}</ul>
        </Panel>
      ))}
    </div>
  );
}

// ---------- Política ----------
function PoliticsTab() {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate), toast = useGame((s) => s.toast);
  const ds = paddock(c).decisions;
  const open = openDecisions(c);
  return (
    <div className="space-y-4">
      {open.map((d) => (
        <Panel key={d.id} title={`🗳️ Em votação: ${d.title}`}>
          <div className="text-sm mb-2">{d.text}</div>
          <div className="text-xs text-muted mb-3">Votação na etapa {(d.voteRound ?? 0) + 1}. Vale a partir de {d.effectYear}. {d.playerVote ? `Seu voto: ${d.playerVote === 'sim' ? 'a favor' : 'contra'}.` : 'Sua equipe ainda não votou.'}</div>
          <div className="flex gap-2">
            <button className={d.playerVote === 'sim' ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'} onClick={() => { const e = mutate((cc) => voteDecision(cc, d.id, 'sim')); if (e) toast(e, 'err'); }}>Votar a favor</button>
            <button className={d.playerVote === 'nao' ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'} onClick={() => { const e = mutate((cc) => voteDecision(cc, d.id, 'nao')); if (e) toast(e, 'err'); }}>Votar contra</button>
          </div>
        </Panel>
      ))}
      <Panel title="Decisões da categoria">
        {!ds.length ? <Empty>Nenhuma decisão registrada ainda.</Empty> : (
          <ul className="divide-y divide-line">
            {ds.map((d) => (
              <li key={d.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="font-semibold">{d.title}</span>
                  <span className={`chip text-[10px] ${d.status === 'aprovada' ? 'bg-[#30d158]/20 text-[#30d158]' : d.status === 'rejeitada' ? 'bg-accent/20 text-accent-soft' : 'bg-[#ff9f0a]/20 text-[#ff9f0a]'}`}>{d.status}</span>
                  {d.historical && <span className="chip bg-panel2 text-[10px]">registro histórico</span>}
                </div>
                <div className="text-muted text-xs">{d.text}</div>
                <div className="text-[11px] text-muted mt-0.5">{d.year}{d.votes ? ` · ${d.votes.yes} a favor, ${d.votes.no} contra` : ''}{d.effectYear ? ` · vale em ${d.effectYear}` : ''}</div>
              </li>
            ))}
          </ul>
        )}
        <div className="text-[11px] text-muted mt-2">Nas temporadas históricas o regulamento segue a vida real: as decisões aparecem como registro da época. Votações dinâmicas (como a expansão do grid) mudam o campeonato a partir do ano seguinte.</div>
      </Panel>
    </div>
  );
}

// ---------- Feed e portais ----------
function useFiltered(c: Career, f: { portal?: PortalId | ''; category?: PaddockCategory | ''; kind?: ArticleKind | ''; team?: string; driver?: string; year?: number | ''; q?: string }) {
  return useMemo(() => allArticles(c).filter((a) =>
    (!f.portal || a.portal === f.portal) && (!f.category || a.category === f.category) && (!f.kind || a.kind === f.kind) &&
    (!f.team || a.teams.includes(f.team)) && (!f.driver || a.drivers.includes(f.driver)) && (!f.year || a.year === f.year) &&
    (!f.q || (a.headline + ' ' + a.body).toLowerCase().includes(f.q.toLowerCase()))), [c, c.paddock?.seq, f.portal, f.category, f.kind, f.team, f.driver, f.year, f.q]); // eslint-disable-line react-hooks/exhaustive-deps
}

function FeedTab({ onOpen, initialPortal }: { onOpen: (a: Article) => void; initialPortal?: PortalId | '' }) {
  const c = useCareer();
  const [portal, setPortal] = useState<PortalId | ''>(initialPortal ?? '');
  const [category, setCategory] = useState<PaddockCategory | ''>('');
  const [kind, setKind] = useState<ArticleKind | ''>('');
  const [team, setTeam] = useState('');
  const [driver, setDriver] = useState('');
  const [year, setYear] = useState<number | ''>('');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(40);
  const list = useFiltered(c, { portal, category, kind, team, driver, year, q });
  const years = [...new Set(allArticles(c).map((a) => a.year))].sort((a, b) => b - a);
  const driverIds = [...new Set(allArticles(c).flatMap((a) => a.drivers))].filter((d) => DRIVERS[d]).sort((a, b) => DRIVERS[a].name.localeCompare(DRIVERS[b].name));
  const teamIds = [...new Set(allArticles(c).flatMap((a) => a.teams))].sort((a, b) => tn(c, a).localeCompare(tn(c, b)));
  const sel = 'bg-panel2 border border-line rounded-md px-2 py-1.5 text-sm min-w-0';
  return (
    <div className="space-y-3">
      <Panel>
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2 pt-3">
          <input className={sel} placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className={sel} value={portal} onChange={(e) => setPortal(e.target.value as PortalId | '')}><option value="">Todos os portais</option>{PORTAL_IDS.map((p) => <option key={p} value={p}>{PORTALS[p].name}</option>)}</select>
          <select className={sel} value={category} onChange={(e) => setCategory(e.target.value as PaddockCategory | '')}><option value="">Todas as categorias</option>{(Object.keys(CATEGORY_LABEL) as PaddockCategory[]).map((k) => <option key={k} value={k}>{CATEGORY_LABEL[k]}</option>)}</select>
          <select className={sel} value={kind} onChange={(e) => setKind(e.target.value as ArticleKind | '')}><option value="">Todos os tipos</option>{(Object.keys(KIND_LABEL) as ArticleKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
          <select className={sel} value={team} onChange={(e) => setTeam(e.target.value)}><option value="">Todas as equipes</option>{teamIds.map((t) => <option key={t} value={t}>{tn(c, t)}</option>)}</select>
          <select className={sel} value={driver} onChange={(e) => setDriver(e.target.value)}><option value="">Todos os pilotos</option>{driverIds.map((d) => <option key={d} value={d}>{DRIVERS[d].name}</option>)}</select>
          <select className={sel} value={year} onChange={(e) => setYear(e.target.value ? Number(e.target.value) : '')}><option value="">Todas as temporadas</option>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select>
        </div>
      </Panel>
      {!list.length ? <Panel><Empty>Nenhuma publicação com esses filtros.</Empty></Panel> : (
        <div className="grid md:grid-cols-2 gap-2">{list.slice(0, limit).map((a) => <ArticleCard key={a.id} a={a} onOpen={onOpen} />)}</div>
      )}
      {list.length > limit && <div className="text-center"><button className="btn-ghost btn-sm" onClick={() => setLimit(limit + 40)}>Carregar mais ({list.length - limit} restantes)</button></div>}
    </div>
  );
}

function PortalPage({ id, onOpen, onBack }: { id: PortalId; onOpen: (a: Article) => void; onBack: () => void }) {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate);
  const p = PORTALS[id];
  const list = allArticles(c).filter((a) => a.portal === id);
  const top = [...list].filter((a) => a.year === c.year).sort((a, b) => b.importance - a.importance || (a.date < b.date ? 1 : -1)).slice(0, 3);
  const pick = (k: ArticleKind[]) => list.filter((a) => k.includes(a.kind)).slice(0, 4);
  const followed = paddock(c).followed === id;
  const sections: { title: string; items: Article[] }[] = [
    { title: 'Notícias recentes', items: list.slice(0, 8) },
    { title: 'Reportagens especiais', items: pick(['reportagem', 'exclusiva']) },
    { title: 'Análises e opinião', items: pick(['analise', 'opiniao']) },
    { title: 'Entrevistas', items: list.filter((a) => a.category === 'entrevistas').slice(0, 4) },
    { title: 'Rumores', items: pick(['rumor']) },
  ].filter((s) => s.items.length);
  const cats = [...new Set(list.map((a) => a.category))];
  return (
    <div className="space-y-4">
      <section className="rounded-xl overflow-hidden border border-line" style={{ background: `linear-gradient(120deg, ${p.logo.bg}, #0b0e13 85%)` }}>
        <div className="p-4 flex flex-wrap items-center gap-3">
          <button className="btn-ghost btn-sm" onClick={onBack}>← Portais</button>
          <PortalLogo id={id} size="lg" />
          <div className="flex-1 min-w-[180px]"><div className="text-sm" style={{ color: p.logo.fg }}>{p.slogan}</div><div className="text-[11px] text-white/60">{p.specialty} · inspirado em {p.inspiredBy}</div></div>
          <button className={followed ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'} onClick={() => mutate((cc) => { paddock(cc).followed = followed ? null : id; })}>{followed ? '★ Acompanhando' : '☆ Acompanhar'}</button>
        </div>
        <div className="px-4 pb-3 flex flex-wrap gap-1.5 text-[11px]">{cats.map((k) => <span key={k} className="chip bg-black/30 text-white/80">{CATEGORY_ICON[k]} {CATEGORY_LABEL[k]}</span>)}</div>
      </section>
      {!list.length ? <Panel><Empty>O {p.name} ainda não publicou nada nesta carreira.</Empty></Panel> : (
        <>
          <div className="grid md:grid-cols-3 gap-3">{top.map((a) => <ArticleCard key={a.id} a={a} onOpen={onOpen} big />)}</div>
          <div className="grid lg:grid-cols-2 gap-4">
            {sections.map((s) => <Panel key={s.title} title={s.title}><div className="space-y-2">{s.items.map((a) => <ArticleCard key={a.id} a={a} onOpen={onOpen} />)}</div></Panel>)}
          </div>
          <Panel title="Arquivo de publicações"><FeedTab onOpen={onOpen} initialPortal={id} /></Panel>
        </>
      )}
    </div>
  );
}

function PortalsTab({ onOpen }: { onOpen: (a: Article) => void }) {
  const c = useCareer();
  const [sel, setSel] = useState<PortalId | null>(paddock(c).followed ?? null);
  if (sel) return <PortalPage id={sel} onOpen={onOpen} onBack={() => setSel(null)} />;
  const all = allArticles(c);
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {PORTAL_IDS.map((id) => {
        const p = PORTALS[id];
        const last = all.find((a) => a.portal === id);
        return (
          <button key={id} onClick={() => setSel(id)} className="panel p-4 text-left hover:border-accent/60 transition">
            <div className="flex items-center justify-between gap-2 mb-2"><PortalLogo id={id} />{paddock(c).followed === id && <span className="text-[#ffd60a]">★</span>}</div>
            <div className="text-xs text-muted">{p.specialty}</div>
            <div className="text-[11px] text-muted mt-1">Inspirado em {p.inspiredBy} · credibilidade {p.credibility} · humor {p.humor}</div>
            {last && <div className="text-sm font-semibold mt-2 line-clamp-2">{last.headline}</div>}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Página principal ----------
function HomeTab({ onOpen, go }: { onOpen: (a: Article) => void; go: (t: Tab) => void }) {
  const c = useCareer();
  const p = paddock(c);
  const all = allArticles(c);
  const season = all.filter((a) => a.year === c.year);
  const top = [...season].filter((a) => a.kind !== 'rumor').sort((a, b) => b.importance - a.importance || (a.date < b.date ? 1 : -1)).slice(0, 3);
  const recent = all.slice(0, 10);
  const mine = all.filter((a) => a.teams.includes(c.playerTeamId)).slice(0, 5);
  const followed = p.followed ? all.filter((a) => a.portal === p.followed).slice(0, 4) : [];
  const hot = p.rumors.filter((r) => r.status === 'ativo').slice(0, 4);
  const rivals = p.rivalries.filter((r) => r.active).sort((a, b) => b.intensity - a.intensity).slice(0, 3);
  const votes = openDecisions(c);
  return (
    <div className="space-y-4">
      {p.conference && (
        <button onClick={() => go('entrevistas')} className="w-full panel border-accent p-3 text-left text-sm flex items-center gap-3 hover:bg-panel2">
          <span className="text-2xl">🎙️</span><div className="flex-1"><div className="font-bold">{MOMENT_LABEL[p.conference.moment]} aguardando você</div><div className="text-muted text-xs">{p.conference.context}</div></div><span>→</span>
        </button>
      )}
      {votes.length > 0 && <button onClick={() => go('politica')} className="w-full panel p-3 text-left text-sm hover:bg-panel2">🗳️ <b>Votação aberta:</b> {votes[0].title}. Sua equipe pode votar.</button>}
      {!all.length ? <Panel><Empty>A imprensa ainda não publicou nada. As primeiras notícias aparecem depois do primeiro GP.</Empty></Panel> : (
        <div className="grid md:grid-cols-3 gap-3">{top.map((a) => <ArticleCard key={a.id} a={a} onOpen={onOpen} big />)}</div>
      )}
      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-4">
        <div className="space-y-4">
          <Panel title="Últimas publicações" right={<button className="btn-ghost btn-sm" onClick={() => go('feed')}>Ver todas</button>}><div className="space-y-2">{recent.map((a) => <ArticleCard key={a.id} a={a} onOpen={onOpen} />)}</div></Panel>
          {followed.length > 0 && <Panel title={`Acompanhando: ${PORTALS[p.followed!].name}`}><div className="space-y-2">{followed.map((a) => <ArticleCard key={a.id} a={a} onOpen={onOpen} />)}</div></Panel>}
        </div>
        <div className="space-y-4">
          <MetersPanel />
          {mine.length > 0 && <Panel title="Sobre a sua equipe"><div className="space-y-2">{mine.map((a) => <ArticleCard key={a.id} a={a} onOpen={onOpen} />)}</div></Panel>}
          <Panel title="Rumores quentes" right={<button className="btn-ghost btn-sm" onClick={() => go('rumores')}>Todos</button>}>{hot.length ? <ul className="divide-y divide-line">{hot.map((r) => <RumorRow key={r.id} r={r} />)}</ul> : <Empty>Nenhum rumor no ar.</Empty>}</Panel>
          {rivals.length > 0 && <Panel title="Rivalidades em alta" right={<button className="btn-ghost btn-sm" onClick={() => go('rivalidades')}>Todas</button>}>
            <ul className="space-y-2 text-sm">{rivals.map((r) => <li key={r.id} className="flex items-center justify-between gap-2"><span className="truncate">{rivalName(c, r, r.a)} × {rivalName(c, r, r.b)}</span><span className="chip bg-accent/20 text-accent-soft text-[10px]">{rivalryHeat(r.intensity)}</span></li>)}</ul>
          </Panel>}
        </div>
      </div>
    </div>
  );
}

export default function Paddock() {
  const c = useCareer();
  const mutate = useGame((s) => s.mutate);
  const [tab, setTab] = useState<Tab>(() => { const t = pendingTab ?? 'inicio'; pendingTab = null; return t; });
  const [open, setOpen] = useState<Article | null>(null);
  useEffect(() => { mutate((cc) => paddockSync(cc)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const p = paddock(c);
  const tabs: { id: Tab; label: string }[] = [
    { id: 'inicio', label: 'Página principal' }, { id: 'portais', label: 'Portais' }, { id: 'feed', label: 'Todas as notícias' },
    { id: 'rumores', label: `Rumores${p.rumors.some((r) => r.status === 'segredo') ? ' 🔒' : ''}` }, { id: 'entrevistas', label: `Entrevistas${p.conference ? ' •' : ''}` },
    { id: 'rivalidades', label: 'Rivalidades' }, { id: 'politica', label: `Política${openDecisions(c).length ? ' •' : ''}` },
  ];
  return (
    <div className="space-y-4">
      <PageTitle title="Paddock" sub="Imprensa, rumores, entrevistas, rivalidades e política da categoria" />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'inicio' && <HomeTab onOpen={setOpen} go={setTab} />}
      {tab === 'portais' && <PortalsTab onOpen={setOpen} />}
      {tab === 'feed' && <FeedTab onOpen={setOpen} />}
      {tab === 'rumores' && <RumorsTab />}
      {tab === 'entrevistas' && <div className="grid lg:grid-cols-2 gap-4"><div className="space-y-4"><ConferencePanel /><MetersPanel /></div><InterviewHistory /></div>}
      {tab === 'rivalidades' && <RivalriesTab />}
      {tab === 'politica' && <PoliticsTab />}
      <ArticleModal a={open} onClose={() => setOpen(null)} onOpen={setOpen} />
    </div>
  );
}
