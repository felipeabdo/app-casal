import { useEffect, useRef, useState } from 'react';
import { useStore } from '../lib/store';
import { processCommand, type CommandResult } from '../lib/command';
import { Card } from '../components/ui';

interface SpeechRecognitionResult {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}
interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionResult) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognition(): SpeechRecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function ComandoScreen() {
  const store = useStore();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [result, setResult] = useState<CommandResult | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const SR = getSpeechRecognition();

  useEffect(() => () => recRef.current?.stop(), []);

  async function run(value: string) {
    const v = value.trim();
    if (!v || busy) return;
    setBusy(true);
    setText('');
    try {
      const r = await processCommand(v, {
        data: store.data,
        geminiKey: store.settings.geminiKey,
        geminiModel: store.settings.geminiModel,
        addTask: (t) => store.addTask(t),
        completeTaskByTitle: (s) => store.completeTaskByTitle(s),
        addToShoppingList: (n, items) => store.addToShoppingList(n, items),
        addRoutine: (r) => store.addRoutine(r),
      });
      setResult(r);
      setHistory((h) => [`“${v}” → ${r.reply.split('\n')[0]}`, ...h].slice(0, 10));
    } finally {
      setBusy(false);
    }
  }

  function listen() {
    if (!SR) return;
    const rec = new SR();
    rec.lang = 'pt-BR';
    rec.interimResults = false;
    rec.onresult = (e) => {
      const transcript = e.results[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setText(transcript);
        void run(transcript);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  }

  return (
    <div>
      <h1>Comando</h1>
      <p className="sub">
        Fale ou digite um pedido e o app cria ou conclui por você. Funciona offline com o modo simples; com a sua chave do Gemini em Ajustes, a IA entende frases mais livres.
      </p>
      <Card>
        <label className="lbl" htmlFor="cmd-text">Seu pedido</label>
        <textarea
          id="cmd-text" className="field" rows={3} value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={'Ex.: Comprar pão amanhã às 9h\nEx.: Já fiz a tarefa do banco\nEx.: Adicionar leite e pão na lista'}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void run(text); } }}
        />
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn" disabled={busy || !text.trim()} onClick={() => void run(text)}>
            {busy ? 'Pensando…' : 'Enviar'}
          </button>
          {SR && (
            <button type="button" className="btn-ghost" onClick={listen} disabled={listening}>
              {listening ? 'Ouvindo… toque para parar' : '🎤 Falar'}
            </button>
          )}
        </div>
        {!SR && <p className="muted small">Este navegador não tem reconhecimento de voz — digite o comando.</p>}
      </Card>

      {result && (
        <Card>
          <div style={{ whiteSpace: 'pre-line', lineHeight: 1.55 }}>{result.reply}</div>
          {result.done.length > 0 && (
            <ul style={{ margin: '10px 0 0', paddingLeft: 18 }}>
              {result.done.map((d, i) => <li key={i}>{d}</li>)}
            </ul>
          )}
        </Card>
      )}

      <h2>Exemplos</h2>
      <div className="chips">
        {['Comprar pão amanhã às 9h', 'Ligar para o banco hoje às 14h30', 'Já fiz a tarefa do banco', 'Adicionar leite e pão na lista', 'Lembrar de beber água a cada 90 minutos', 'O que tenho hoje?'].map((ex) => (
          <button key={ex} type="button" className="chip" onClick={() => void run(ex)}>{ex}</button>
        ))}
      </div>

      {history.length > 0 && (
        <div>
          <h2>Últimos comandos</h2>
          {history.map((h, i) => <p key={i} className="muted small" style={{ margin: '4px 0' }}>{h}</p>)}
        </div>
      )}
    </div>
  );
}
