import { useCareer } from '../App';
import { PageTitle, Panel } from '../components/ui';

const ICON = { info: 'ℹ️', good: '✅', bad: '❌', race: '🏁', market: '🤝', board: '🏛️', engine: '🔩', paddock: '🏢' } as const;

export default function News() {
  const c = useCareer();
  return (
    <div className="space-y-4">
      <PageTitle title="Avisos da equipe" sub="Registro da sua equipe: mercado, diretoria e desenvolvimento. A imprensa fica no Paddock." />
      <Panel>
        <ul className="divide-y divide-line">
          {c.news.map((n) => (
            <li key={n.id} className="py-3 flex gap-3 text-sm"><span>{ICON[n.type]}</span><div className="flex-1">{n.text}<div className="text-[11px] text-muted mt-0.5">{n.year} · etapa {Math.min(n.round + 1, 30)}</div></div></li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
