import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import { getSupabase, sendMagicLink, signOut, supabaseConfigured } from '../lib/supabase';
import { getPushState, pushSupported, subscribePush, testNotification, unsubscribePush, updatePushPerson, vapidPublicKey, type PushState } from '../lib/push';
import { notificationPermission, requestNotificationPermission } from '../lib/notifications';
import { Card, Chip } from '../components/ui';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

export function AjustesScreen() {
  const store = useStore();
  const s = store.settings;
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState(s.supabaseEmail);
  const [pushState, setPushState] = useState<PushState>('not-subscribed');
  const [notifPerm, setNotifPerm] = useState(notificationPermission());
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [importText, setImportText] = useState('');
  const [newCat, setNewCat] = useState('');
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    void getPushState().then(setPushState);
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    const sb = getSupabase();
    void sb?.auth.getUser().then(({ data }) => setUserEmail(data.user?.email ?? null));
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  async function doSync() {
    setBusy(true);
    setMsg('Sincronizando…');
    const r = await store.syncNow();
    setMsg(r.message);
    setBusy(false);
  }

  async function doMagicLink() {
    if (!email.trim()) {
      setMsg('Digite o e-mail para receber o link de login.');
      return;
    }
    setBusy(true);
    store.saveSettings({ supabaseEmail: email.trim() });
    const r = await sendMagicLink(email.trim());
    setMsg(r.message);
    setBusy(false);
  }

  async function doTestNotification() {
    const r = await testNotification();
    setNotifPerm(notificationPermission());
    setMsg(r.message);
  }

  async function doSubscribePush() {
    setBusy(true);
    const r = await subscribePush();
    setMsg(r.message);
    setPushState(await getPushState());
    setBusy(false);
  }

  async function doUnsubscribePush() {
    setBusy(true);
    const r = await unsubscribePush();
    setMsg(r.message);
    setPushState(await getPushState());
    setBusy(false);
  }

  function exportBackup() {
    const blob = new Blob([store.exportJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nossa-agenda-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    setMsg('Backup baixado. Guarde esse arquivo — ele é a sua cópia de segurança.');
  }

  function importFile(file: File) {
    void file.text().then((raw) => {
      const r = store.importJson(raw);
      setMsg(r.message);
    });
  }

  return (
    <div>
      <h1>Ajustes</h1>
      {msg && <div className="banner" role="status">{msg}</div>}

      <h2>Aparência</h2>
      <Card>
        <label className="lbl">Tema</label>
        <div className="chips" style={{ margin: '4px 0 12px' }}>
          <Chip label="Claro" active={s.theme === 'light'} onClick={() => store.saveSettings({ theme: 'light' })} />
          <Chip label="Escuro" active={s.theme === 'dark'} onClick={() => store.saveSettings({ theme: 'dark' })} />
        </div>
        <label className="lbl">Cor de destaque</label>
        <div className="chips" style={{ margin: '4px 0 0' }}>
          <Chip label="Sálvia" active={s.accent === 'sage'} onClick={() => store.saveSettings({ accent: 'sage' })} />
          <Chip label="Terracota" active={s.accent === 'terracotta'} onClick={() => store.saveSettings({ accent: 'terracotta' })} />
        </div>
      </Card>

      <h2>Nós dois</h2>
      <Card>
        <label className="lbl" htmlFor="aj-a">Primeira pessoa (“eu”)</label>
        <input id="aj-a" className="field" value={s.nameA} onChange={(e) => store.saveSettings({ nameA: e.target.value || 'Eu' })} placeholder="Eu" />
        <label className="lbl" htmlFor="aj-b">Segunda pessoa (“ela”)</label>
        <input id="aj-b" className="field" value={s.nameB} onChange={(e) => store.saveSettings({ nameB: e.target.value || 'Ela' })} placeholder="Ela" />
        <p className="muted small" style={{ margin: 0 }}>Os nomes aparecem nos selos “de quem é” cada tarefa.</p>
        <label className="lbl" style={{ display: 'block', marginTop: 12 }}>Este aparelho é de</label>
        <div className="chips" style={{ margin: '4px 0 0' }}>
          <Chip label={s.nameA} active={s.devicePerson === 'a'} onClick={() => { store.saveSettings({ devicePerson: 'a' }); void updatePushPerson('a'); }} />
          <Chip label={s.nameB} active={s.devicePerson === 'b'} onClick={() => { store.saveSettings({ devicePerson: 'b' }); void updatePushPerson('b'); }} />
        </div>
        <p className="muted small" style={{ margin: '8px 0 0' }}>Isto decide para quem tocam os lembretes neste aparelho: só as tarefas dessa pessoa e as de “nós dois”. Cada celular marca a sua.</p>
      </Card>

      <h2>Lembretes</h2>
      <Card>
        <label className="lbl" htmlFor="aj-lead">Avisar antes da hora</label>
        <select id="aj-lead" className="field" value={s.leadMinutes} onChange={(e) => store.saveSettings({ leadMinutes: Number(e.target.value) })}>
          {[0, 5, 10, 15, 30, 60].map((m) => <option key={m} value={m}>{m === 0 ? 'Na hora' : `${m} min antes`}</option>)}
        </select>
        <label className="lbl" htmlFor="aj-snooze">Soneca padrão (“me dê mais tempo”)</label>
        <select id="aj-snooze" className="field" value={s.snoozeMinutes} onChange={(e) => store.saveSettings({ snoozeMinutes: Number(e.target.value) })}>
          {[5, 10, 15, 30, 60].map((m) => <option key={m} value={m}>{m} minutos</option>)}
        </select>
        <p className="muted small" style={{ margin: 0 }}>
          Os lembretes aparecem com o app aberto. Com o app fechado, quem avisa é o push (abaixo) — e no iPhone, o calendário (veja o cartão “Notificações no iPhone”).
        </p>
      </Card>

      <h2>Notificações no iPhone</h2>
      <Card>
        <p style={{ marginTop: 0, lineHeight: 1.55 }}>
          <strong>Como funciona no iPhone, em linguagem simples:</strong> o iPhone não deixa nenhum site ou app
          tocar alarme em tela cheia nem passar por cima do silencioso. O que funciona aqui é o <strong>push</strong>:
          quando uma tarefa vence, o servidor manda um aviso que aparece na tela bloqueada — e manda de novo a cada
          10 minutos até você confirmar. Para isso, o app precisa estar <strong>instalado na Tela de Início</strong>,
          no <strong>iOS 16.4 ou mais novo</strong>, e com a <strong>permissão de notificações</strong> aceita.
        </p>
        <p style={{ lineHeight: 1.55 }}>
          A saída mais confiável no iPhone é o <strong>calendário</strong>: ao salvar uma tarefa, toque em
          “Baixar .ics (Apple)” — o evento entra no Calendário do iPhone com alarme, toca na tela bloqueada e
          funciona com o app fechado.
        </p>
        <div className="chips">
          <button type="button" className="btn" onClick={() => void doTestNotification()}>Testar uma notificação</button>
          <button type="button" className="btn-ghost" onClick={() => void requestNotificationPermission().then((p) => { setNotifPerm(p); setMsg(p === 'granted' ? 'Permissão concedida.' : 'Permissão não concedida.'); })}>Pedir permissão</button>
        </div>
        <p className="muted small" style={{ margin: '10px 0 0' }}>
          Permissão agora: <strong>{notifPerm === 'granted' ? 'concedida' : notifPerm === 'denied' ? 'negada' : 'ainda não pedida'}</strong> · Push: <strong>{pushState}</strong>
        </p>
      </Card>

      <h2>Push (app fechado)</h2>
      <Card>
        <p className="sub" style={{ marginTop: 0 }}>
          O push faz o lembrete chegar com o app fechado. Funciona bem no Android; no iPhone, só com os 3 requisitos do cartão acima.
          Só tocam aqui as tarefas desta pessoa (ver “Este aparelho é de” acima) e as de “nós dois”.
          {pushSupported() ? '' : ' Este navegador não suporta Web Push.'}
          {!vapidPublicKey() ? ' Falta a chave VAPID pública — sem ela não dá para ativar o push (veja o README).' : ''}
        </p>
        <div className="chips">
          {pushState === 'subscribed'
            ? <button type="button" className="btn-ghost" disabled={busy} onClick={() => void doUnsubscribePush()}>Desativar push neste aparelho</button>
            : <button type="button" className="btn" disabled={busy || !pushSupported() || !vapidPublicKey()} onClick={() => void doSubscribePush()}>Ativar push neste aparelho</button>}
        </div>
        <p className="muted small" style={{ margin: '10px 0 0' }}>Estado: {pushState === 'subscribed' ? 'ativado' : pushState === 'denied' ? 'negado no sistema' : pushState === 'unsupported' ? 'não suportado aqui' : pushState === 'no-config' ? 'sem chave VAPID configurada' : 'desativado'}</p>
      </Card>

      {installEvent && (
        <div>
          <h2>Instalar o app</h2>
          <Card>
            <p className="sub" style={{ marginTop: 0 }}>Instale na tela inicial para abrir em tela cheia e receber notificações.</p>
            <button type="button" className="btn" onClick={() => { void installEvent.prompt(); setInstallEvent(null); }}>Instalar Nossa Agenda</button>
          </Card>
        </div>
      )}

      <h2>Categorias</h2>
      <Card>
        <div className="chips" style={{ marginBottom: 10 }}>
          {store.data.categories.map((c) => (
            <span key={c} className="chip">{c} <button type="button" onClick={() => store.removeCategory(c)} aria-label={`Excluir ${c}`} style={{ fontWeight: 800 }}>✕</button></span>
          ))}
        </div>
        <div className="row">
          <input className="field" style={{ margin: 0 }} value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Nova categoria" />
          <button type="button" className="btn" disabled={!newCat.trim()} onClick={() => { store.addCategory(newCat); setNewCat(''); }}>Adicionar</button>
        </div>
      </Card>

      <h2>Assistente (Gemini) — opcional</h2>
      <Card>
        <p className="sub" style={{ marginTop: 0 }}>Sem chave, o Comando funciona offline com o modo simples. Com a sua chave, a IA entende frases mais livres. A chave fica só neste aparelho.</p>
        <label className="lbl" htmlFor="aj-key">Chave do Gemini</label>
        <input id="aj-key" className="field" type="password" value={s.geminiKey} onChange={(e) => store.saveSettings({ geminiKey: e.target.value.trim() })} placeholder="Cole a sua chave aqui" autoComplete="off" />
        <label className="lbl" htmlFor="aj-model">Modelo</label>
        <input id="aj-model" className="field" value={s.geminiModel} onChange={(e) => store.saveSettings({ geminiModel: e.target.value.trim() || 'gemini-flash-latest' })} />
      </Card>

      <h2>Sincronização (Supabase) — opcional</h2>
      <Card>
        <p className="sub" style={{ marginTop: 0 }}>
          Desligada por padrão: tudo fica só neste aparelho. Para sincronizar com o outro celular, crie o projeto gratuito no Supabase,
          rode o <code>supabase/schema.sql</code> e configure as variáveis no deploy (ver README).
        </p>
        {!supabaseConfigured && <p className="warn">Supabase não configurado neste deploy (falta VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).</p>}
        <div className="chips" style={{ marginBottom: 12 }}>
          <Chip label="Sincronização ligada" active={s.supabaseEnabled} onClick={() => store.saveSettings({ supabaseEnabled: !s.supabaseEnabled })} />
        </div>
        {s.supabaseEnabled && supabaseConfigured && (
          <>
            <label className="lbl" htmlFor="aj-email">E-mail (login por link mágico)</label>
            <input id="aj-email" className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@exemplo.com" />
            <div className="chips">
              <button type="button" className="btn" disabled={busy} onClick={() => void doMagicLink()}>Enviar link de login</button>
              <button type="button" className="btn-ghost" disabled={busy} onClick={() => void doSync()}>Sincronizar agora</button>
              {userEmail && <button type="button" className="btn-ghost" onClick={() => { void signOut(); setUserEmail(null); setMsg('Saiu da conta. Os dados locais continuam no aparelho.'); }}>Sair ({userEmail})</button>}
            </div>
            {userEmail && <p className="muted small">Logado como {userEmail}. Use o mesmo login no outro celular para compartilhar a mesma casa.</p>}
          </>
        )}
      </Card>

      <h2>Backup</h2>
      <Card>
        <p className="sub" style={{ marginTop: 0 }}>O app original não tinha backup — se o celular fosse perdido, tudo sumia. Aqui você exporta tudo em JSON e importa de volta quando quiser.</p>
        <div className="chips">
          <button type="button" className="btn" onClick={exportBackup}>Baixar backup (.json)</button>
          <label className="btn-ghost" style={{ cursor: 'pointer' }}>
            Importar arquivo
            <input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
          </label>
        </div>
        <label className="lbl" htmlFor="aj-import" style={{ display: 'block', marginTop: 12 }}>Ou cole o JSON do backup aqui</label>
        <textarea id="aj-import" className="field" rows={3} value={importText} onChange={(e) => setImportText(e.target.value)} placeholder='Cole o conteúdo do arquivo .json' />
        <button type="button" className="btn-ghost" disabled={!importText.trim()} onClick={() => { const r = store.importJson(importText); setMsg(r.message); setImportText(''); }}>Importar do texto colado</button>
        <p className="muted small">Importar substitui os dados deste aparelho pelo conteúdo do backup.</p>
      </Card>

      <h2>Sobre</h2>
      <Card>
        <p className="muted" style={{ margin: 0 }}>
          Nossa Agenda 1.0 — PWA offline-first para duas pessoas. {store.data.tasks.length} tarefas, {store.data.lists.length} listas, {store.data.routines.length} lembretes neste aparelho.
        </p>
        {!confirmWipe ? (
          <button type="button" className="btn-danger" style={{ marginTop: 10 }} onClick={() => setConfirmWipe(true)}>Apagar todos os dados deste aparelho…</button>
        ) : (
          <div style={{ marginTop: 10 }}>
            <p><strong>Tem certeza?</strong> Isto apaga tarefas, listas e lembretes deste aparelho. Exporte o backup antes.</p>
            <div className="chips">
              <button type="button" className="btn-danger" onClick={() => { store.importJson('{"version":1,"tasks":[],"routines":[],"lists":[],"categories":["Casa","Trabalho","Pessoal","Saúde","Finanças"],"routineCounts":{},"reasons":{}}'); setConfirmWipe(false); setMsg('Dados apagados deste aparelho.'); }}>Sim, apagar tudo</button>
              <button type="button" className="btn-ghost" onClick={() => setConfirmWipe(false)}>Cancelar</button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
