// DEV only (round 21, F0): "inspetor da tablatura". Shows which keys of the last downloaded raw tab the parser reads
// and which it ignores, with counts and value types only (never a title, artist or note), and copies that text.
// Open it with Ctrl+Alt+I, or load the app with `?tela=inspetor-tab`. main.tsx mounts it behind `import.meta.env.DEV`.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { formatKeyReport, inspectRawTabKeys } from '../../supabase/functions/_shared/score/readKeys';
import { latestRawTabReport, subscribeRawTab } from '../services/devRawTab';
import { rawDemo } from '../services/demoSong';

export const DevTabInspector: React.FC = () => {
  const [open, setOpen] = useState(() => new URLSearchParams(window.location.search).get('tela') === 'inspetor-tab');
  const [demo, setDemo] = useState(false);
  const [copied, setCopied] = useState(false);
  const downloaded = useSyncExternalStore(subscribeRawTab, latestRawTabReport);
  const report = demo ? inspectRawTabKeys(rawDemo) : downloaded;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.altKey && event.key.toLowerCase() === 'i') setOpen((value) => !value);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!open) return null;
  const text = report ? formatKeyReport(report) : '';
  const unread = report?.filter((item) => !item.read).length ?? 0;

  const copy = () => {
    void navigator.clipboard.writeText(text).then(() => setCopied(true));
  };

  return (
    <section
      aria-label="Inspetor da tablatura (só em desenvolvimento)"
      className="fixed bottom-4 right-4 z-[100] flex max-h-[70vh] w-[min(40rem,calc(100vw-2rem))] flex-col gap-2 rounded-xl border border-amp-500 bg-ink-900 p-3 text-xs text-ink-100 shadow-panel"
    >
      <header className="flex items-center gap-2">
        <h2 className="font-display text-sm">Inspetor da tablatura</h2>
        <span className="font-mono text-ink-300">{report ? `${report.length} chaves, ${unread} ignoradas` : 'nada baixado ainda'}</span>
        <button type="button" className="ml-auto min-h-11 rounded-lg border border-ink-600 px-3" onClick={() => setOpen(false)}>Fechar</button>
      </header>
      <div className="flex gap-2">
        <button type="button" className="min-h-11 rounded-lg bg-amp-500 px-3 text-ink-950 disabled:opacity-50" disabled={!report} onClick={copy}>
          {copied ? 'Copiado' : 'Copiar relatório'}
        </button>
        <button type="button" className="min-h-11 rounded-lg border border-ink-600 px-3" onClick={() => { setDemo((value) => !value); setCopied(false); }}>
          {demo ? 'Ver a última baixada' : 'Ver o exercício de demonstração'}
        </button>
      </div>
      <p className="text-ink-300">Só nomes de chaves, contagens e tipos. Nenhum valor (título, artista, notas) entra no relatório.</p>
      <pre className="overflow-auto whitespace-pre font-mono text-[0.7rem] leading-relaxed">{text || 'Busque uma música no acervo para ver o relatório.'}</pre>
    </section>
  );
};
