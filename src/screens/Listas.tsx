import { useState } from 'react';
import { useStore } from '../lib/store';
import { TRAVEL_GROUPS } from '../lib/travel';
import { Card, Chip, Modal } from '../components/ui';
import type { CheckList } from '../lib/types';

export function ListasScreen() {
  const store = useStore();
  const [kind, setKind] = useState<'C' | 'V'>('C');
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [date, setDate] = useState('');
  const [withTemplate, setWithTemplate] = useState(true);
  const [newItem, setNewItem] = useState('');
  const [newQty, setNewQty] = useState('');
  const [newGroup, setNewGroup] = useState(TRAVEL_GROUPS[0]);

  const lists = store.data.lists.filter((l) => l.kind === kind);
  const open = store.data.lists.find((l) => l.id === openId) ?? null;

  function create() {
    if (!name.trim()) return;
    const list = store.addList(kind, name, destination, date || null, kind === 'V' && withTemplate);
    setCreating(false); setName(''); setDestination(''); setDate(''); setWithTemplate(true);
    setOpenId(list.id);
  }

  if (open) {
    const done = open.items.filter((i) => i.done).length;
    const isTrip = open.kind === 'V';
    const groups = isTrip ? [...TRAVEL_GROUPS, ...open.items.map((i) => i.group).filter((g) => g && !TRAVEL_GROUPS.includes(g))] : [];
    return (
      <div>
        <button type="button" className="btn-ghost" onClick={() => setOpenId(null)}>‹ Listas</button>
        <h1>{isTrip ? '🧳 ' : '🛒 '}{open.name}</h1>
        {isTrip && <p className="sub">{[open.destination, open.date ? open.date.split('-').reverse().join('/') : ''].filter(Boolean).join(' · ')}</p>}
        <Card>
          <div className="bar-track"><div className="bar-fill" style={{ width: `${open.items.length === 0 ? 0 : (done / open.items.length) * 100}%` }} /></div>
          <p className="muted" style={{ margin: '8px 0 0' }}>{done} de {open.items.length} {isTrip ? 'conferidos' : 'comprados'}</p>
          {done === open.items.length && open.items.length > 0 && <p style={{ color: 'var(--accent)', fontWeight: 700, margin: '6px 0 0' }}>{isTrip ? '✔ Tudo conferido. Boa viagem!' : '✔ Tudo comprado!'}</p>}
        </Card>
        <Card>
          <div className="row">
            <input className="field" style={{ margin: 0 }} value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="Novo item" onKeyDown={(e) => { if (e.key === 'Enter') { store.addListItem(open.id, newItem, newQty, isTrip ? newGroup : ''); setNewItem(''); setNewQty(''); } }} />
            {!isTrip && <input className="field" style={{ margin: 0, maxWidth: 80 }} value={newQty} onChange={(e) => setNewQty(e.target.value)} placeholder="Qtd" />}
          </div>
          {isTrip && (
            <div className="chips" style={{ marginTop: 10 }}>
              {TRAVEL_GROUPS.map((g) => <Chip key={g} label={g} active={newGroup === g} onClick={() => setNewGroup(g)} />)}
            </div>
          )}
          <div style={{ marginTop: 10 }}>
            <button type="button" className="btn" disabled={!newItem.trim()} onClick={() => { store.addListItem(open.id, newItem, newQty, isTrip ? newGroup : ''); setNewItem(''); setNewQty(''); }}>+ Adicionar</button>
          </div>
        </Card>
        {isTrip ? (
          <>
            {groups.map((g) => {
              const items = open.items.filter((i) => i.group === g);
              if (items.length === 0) return null;
              return (
                <div key={g}>
                  <h2>{g} ({items.length})</h2>
                  {items.map((i) => <ListRow key={i.id} list={open} itemId={i.id} />)}
                </div>
              );
            })}
            {open.items.filter((i) => !i.group).length > 0 && (
              <div>
                <h2>Outros</h2>
                {open.items.filter((i) => !i.group).map((i) => <ListRow key={i.id} list={open} itemId={i.id} />)}
              </div>
            )}
          </>
        ) : (
          [...open.items].sort((a, b) => Number(a.done) - Number(b.done)).map((i) => <ListRow key={i.id} list={open} itemId={i.id} />)
        )}
        <div className="row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
          {isTrip
            ? <button type="button" className="btn-ghost" disabled={done === 0} onClick={() => store.uncheckAllListItems(open.id)}>Desmarcar tudo</button>
            : <button type="button" className="btn-ghost" disabled={done === 0} onClick={() => store.clearDoneListItems(open.id)}>Limpar comprados</button>}
          <button type="button" className="btn-danger" onClick={() => { store.removeList(open.id); setOpenId(null); }}>Excluir lista</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1>Listas</h1>
      <div className="chips">
        <Chip label="🛒 Compras" active={kind === 'C'} onClick={() => setKind('C')} />
        <Chip label="🧳 Viagem" active={kind === 'V'} onClick={() => setKind('V')} />
      </div>
      <p className="sub">{kind === 'C' ? 'Listas de compras: mercado, farmácia, o que precisar.' : 'Check-up de viagem: confira tudo antes de sair, por categoria.'}</p>
      <button type="button" className="btn" onClick={() => setCreating(true)}>{kind === 'C' ? '+ Nova lista de compras' : '+ Nova viagem'}</button>
      {lists.length === 0 && (
        <Card><p className="muted" style={{ margin: 0 }}>{kind === 'C' ? 'Nenhuma lista ainda. Crie a primeira, por exemplo "Mercado".' : 'Nenhuma viagem ainda. Crie uma e use o modelo pronto de check-up.'}</p></Card>
      )}
      {lists.map((l) => {
        const done = l.items.filter((i) => i.done).length;
        return (
          <Card key={l.id}>
            <div onClick={() => setOpenId(l.id)} style={{ cursor: 'pointer' }}>
              <div style={{ fontWeight: 800, fontSize: 18 }}>{l.name}</div>
              {l.kind === 'V' && <div className="muted">{[l.destination, l.date ? l.date.split('-').reverse().join('/') : ''].filter(Boolean).join(' · ')}</div>}
              <div className="bar-track" style={{ marginTop: 8 }}><div className="bar-fill" style={{ width: `${l.items.length === 0 ? 0 : (done / l.items.length) * 100}%` }} /></div>
              <p className="muted" style={{ margin: '6px 0 0' }}>{done} de {l.items.length} {l.kind === 'C' ? 'comprados' : 'conferidos'}</p>
            </div>
          </Card>
        );
      })}
      {creating && (
        <Modal onClose={() => setCreating(false)}>
          <h2 style={{ marginTop: 0 }}>{kind === 'C' ? 'Nova lista de compras' : 'Nova viagem'}</h2>
          <label className="lbl" htmlFor="nl-name">Nome</label>
          <input id="nl-name" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === 'C' ? 'Ex.: Mercado' : 'Ex.: Férias de julho'} autoFocus />
          {kind === 'V' && (
            <>
              <label className="lbl" htmlFor="nl-dest">Destino (opcional)</label>
              <input id="nl-dest" className="field" value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Ex.: Praia" />
              <label className="lbl" htmlFor="nl-date">Data de ida (opcional)</label>
              <input id="nl-date" className="field" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <div className="chips" style={{ marginBottom: 12 }}>
                <Chip label="Começar com o modelo pronto (25 itens)" active={withTemplate} onClick={() => setWithTemplate(!withTemplate)} />
              </div>
            </>
          )}
          <button type="button" className="btn" style={{ width: '100%' }} disabled={!name.trim()} onClick={create}>Criar</button>
        </Modal>
      )}
    </div>
  );
}

function ListRow({ list, itemId }: { list: CheckList; itemId: string }) {
  const store = useStore();
  const item = list.items.find((i) => i.id === itemId);
  if (!item) return null;
  return (
    <Card>
      <div className="row">
        <button type="button" className={`check${item.done ? ' on' : ''}`} onClick={() => store.toggleListItem(list.id, item.id)} aria-label="Marcar item">{item.done ? '✓' : ''}</button>
        <div className="grow" onClick={() => store.toggleListItem(list.id, item.id)} style={{ cursor: 'pointer' }}>
          <div className="task-title" style={item.done ? { textDecoration: 'line-through', color: 'var(--ink-soft)' } : undefined}>{item.text}</div>
          {item.qty && <div className="muted">{item.qty}</div>}
        </div>
        <button type="button" className="muted" onClick={() => store.removeListItem(list.id, item.id)} aria-label="Excluir item" style={{ fontSize: 18, padding: 8 }}>✕</button>
      </div>
    </Card>
  );
}
