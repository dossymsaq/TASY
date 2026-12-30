import React from 'react';
import { Pressable, View } from 'react-native';
import { api, date, money, phone } from '../api';
import { Empty, Scroll, alertError, confirm, openLink, prompt, useLoad } from '../common';
import { useNav } from '../nav';
import { Badge, Button, Card, Chips, Err, H, Input, Line, Stat, T, s, useTheme } from '../ui';

const COLOR = { new: 'assigned', talks: 'open', connected: 'ready', active: 'delivered', lost: 'cancelled' };
const due = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)} ${d.slice(11)}`;
const title = (c) => c.shop_name || c.name;

function Task({ t, now, onDone, onOpen }) {
  const th = useTheme();
  const done = async () => { try { await api('POST', `/crm/tasks/${t.id}/done`); onDone(); } catch (e) { alertError(e); } };
  return (
    <View style={[s.between, { paddingVertical: 6 }]}>
      <Pressable onPress={onOpen} disabled={!onOpen} style={{ flex: 1 }}>
        <T bold size={14}>{t.title}</T>
        <T size={13} color={t.due_at <= now ? th.bad : th.muted}>{t.name ? title(t) + ' · ' : ''}{due(t.due_at)}</T>
      </Pressable>
      <Button small kind="ghost" title="Орындалды" onPress={done} />
    </View>
  );
}

export function Crm() {
  const th = useTheme();
  const { push } = useNav();
  const [q, setQ] = React.useState('');
  const [stage, setStage] = React.useState('');
  const { data, error, refreshing, load } = useLoad(async () => {
    const [c, t] = await Promise.all([api('GET', '/crm'), api('GET', '/crm/tasks')]);
    return { ...c, tasks: t.tasks };
  });
  const text = q.trim().toLowerCase(), digits = text.replace(/\D/g, '');
  const list = data?.contacts.filter((c) => (!stage || (stage === 'sleeping' ? c.sleeping : c.stage === stage))
    && (!text || [c.name, c.shop_name, c.instagram, c.tiktok].some((v) => v?.toLowerCase().includes(text)) || (digits.length > 2 && c.phone?.includes(digits))));
  const count = (k) => data.contacts.filter((c) => c.stage === k).length;
  const open = (c) => push('contact', { id: c.id, title: title(c) });
  return (
    <Scroll refreshing={refreshing} onRefresh={load} error={error}>
      {data ? <>
        <Button title="Клиент қосу" onPress={() => push('newContact', { title: 'Жаңа клиент', sources: data.source_names })} />
        {data.tasks.length ? <Card><H>Тапсырмалар</H>{data.tasks.slice(0, 5).map((t) => <Task key={t.id} t={t} now={data.now} onDone={load} onOpen={() => open({ ...t, id: t.contact_id })} />)}{data.tasks.length > 5 ? <T muted size={13}>Тағы {data.tasks.length - 5} тапсырма бар</T> : null}</Card> : null}
        <Input accessibilityLabel="Клиент іздеу" placeholder="Аты, дүкені немесе телефоны" value={q} onChangeText={setQ} style={{ backgroundColor: th.card }} />
        <Chips value={stage} onChange={setStage} options={[['', `Барлығы ${data.contacts.length}`], ...Object.entries(data.stages).map(([k, v]) => [k, `${v} ${count(k)}`]), ['sleeping', `${data.sleep_days}+ күн тапсырыссыз`]]} />
        {!list.length ? <Empty>Клиент табылмады</Empty> : null}
        {list.map((c) => (
          <Pressable key={c.id} accessibilityRole="button" onPress={() => open(c)}>
            <Card>
              <View style={s.between}><T bold style={{ flex: 1 }}>{title(c)}</T><Badge status={COLOR[c.stage]} text={data.stages[c.stage]} /></View>
              <T muted size={14}>{c.shop_name ? c.name + ' · ' : ''}{phone(c.phone) || '@' + (c.instagram || c.tiktok)}</T>
              {c.orders ? <T size={14}>Тапсырыс: {c.orders} · {money(c.revenue)}</T> : null}
              {c.sleeping ? <T size={13} bold color={th.warn}>{c.idle_days} күн тапсырыс жоқ</T> : null}
              {c.next_task_at ? <T size={13} color={c.next_task_at <= data.now ? th.bad : th.muted}>Тапсырма: {due(c.next_task_at)}</T> : null}
            </Card>
          </Pressable>
        ))}
      </> : null}
    </Scroll>
  );
}

const plus = (now, days, time) => new Date(Date.parse(now + 'Z') + days * 864e5).toISOString().slice(0, 11) + time;

export function Contact({ id }) {
  const { user, pop } = useNav();
  const { data, error, refreshing, load } = useLoad(async () => {
    const [d, all] = await Promise.all([api('GET', '/crm/contacts/' + id), api('GET', '/crm')]);
    return { ...d, stages: all.stages, sources: all.source_names };
  }, [id]);
  const [note, setNote] = React.useState('');
  const [kind, setKind] = React.useState('note');
  const [task, setTask] = React.useState('');
  const [when, setWhen] = React.useState('1');
  const act = (fn) => async () => { try { await fn(); await load(); } catch (e) { alertError(e); } };
  if (!data) return <Scroll error={error}><T muted>Жүктелуде…</T></Scroll>;
  const c = data.contact;
  const move = async (stage) => {
    if (stage === c.stage) return;
    let lost_reason;
    if (stage === 'lost') { lost_reason = await prompt('Бас тарту себебі', 'Мысалы: бағасы'); if (!lost_reason) return; }
    await act(() => api('PATCH', '/crm/contacts/' + id, { stage, lost_reason }))();
  };
  const at = { 0: plus(data.now, 0, '18:00'), 1: plus(data.now, 1, '10:00'), 3: plus(data.now, 3, '10:00'), 7: plus(data.now, 7, '10:00') };
  return (
    <Scroll refreshing={refreshing} onRefresh={load} error={error}>
      <Card style={{ gap: 8 }}>
        <T bold size={18}>{c.name}</T>
        {c.phone ? <T>{phone(c.phone)}</T> : null}
        <T muted size={14}>{data.sources[c.source] || 'Өзі тіркелген'} · {date(c.created_at)}</T>
        {c.instagram ? <Line icon="user">Instagram: @{c.instagram}</Line> : null}
        {c.tiktok ? <Line icon="user">TikTok: @{c.tiktok}</Line> : null}
        {c.lost_reason ? <T>Себебі: {c.lost_reason}</T> : null}
        {c.phone ? <View style={s.row}>
          <Button small title="Қоңырау" onPress={() => openLink('tel:+' + c.phone)} />
          <Button small kind="ghost" title="WhatsApp" onPress={() => openLink('https://wa.me/' + c.phone)} />
        </View> : null}
      </Card>
      {c.orders ? <View style={[s.row, { alignItems: 'stretch' }]}><Stat v={c.orders} l="тапсырыс" /><Stat v={money(c.revenue)} l="түсім" /></View> : null}
      <Card style={{ gap: 10 }}><H>Кезең</H><Chips value={c.stage} onChange={move} options={Object.entries(data.stages)} /></Card>
      <Card style={{ gap: 10 }}>
        <H>Тапсырма</H>
        {data.tasks.map((t) => <Task key={t.id} t={t} now={data.now} onDone={load} />)}
        <Input placeholder="Не істеу керек?" value={task} onChangeText={setTask} />
        <Chips value={when} onChange={setWhen} options={[...(at[0] > data.now ? [['0', 'Бүгін 18:00']] : []), ['1', 'Ертең 10:00'], ['3', '3 күннен кейін'], ['7', 'Бір аптадан кейін']]} />
        <Button title="Тапсырма қосу" disabled={!task.trim()} onPress={act(async () => { await api('POST', `/crm/contacts/${id}/tasks`, { title: task, due_at: at[when] }); setTask(''); })} />
      </Card>
      <Card style={{ gap: 10 }}>
        <H>Жазба</H>
        <Chips value={kind} onChange={setKind} options={[['note', 'Жазба'], ['call', 'Қоңырау'], ['chat', 'Хат алмасу']]} />
        <Input placeholder="Не туралы сөйлестіңіз?" multiline value={note} onChangeText={setNote} />
        <Button title="Сақтау" disabled={!note.trim()} onPress={act(async () => { await api('POST', `/crm/contacts/${id}/notes`, { kind, body: note }); setNote(''); })} />
      </Card>
      <Card><H>Тарих</H>{data.events.map((e, i) => <View key={i} style={{ paddingVertical: 4 }}><T size={14}>{e.body}</T><T muted size={12}>{date(e.created_at)}{e.actor ? ' · ' + e.actor : ''}</T></View>)}</Card>
      {user.role === 'admin' && !c.user_id ? <Button kind="ghost" title="Клиентті өшіру" onPress={async () => {
        if (!(await confirm('Клиентті өшіресіз бе?', 'Жазбалары мен тапсырмалары да өшеді.'))) return;
        try { await api('DELETE', '/crm/contacts/' + id); pop(); } catch (e) { alertError(e); }
      }} /> : null}
    </Scroll>
  );
}

export function NewContact({ sources }) {
  const { pop } = useNav();
  const [f, setF] = React.useState({ name: '', phone: '', shop_name: '', instagram: '', source: '', note: '' });
  const [err, setErr] = React.useState('');
  const set = (k) => (v) => setF({ ...f, [k]: v });
  return (
    <Scroll>
      <Card style={{ gap: 12 }}>
        <Input label="Аты" value={f.name} onChangeText={set('name')} />
        <Input label="Телефон" keyboardType="phone-pad" placeholder="+7 7XX XXX XX XX" value={f.phone} onChangeText={set('phone')} />
        <Input label="Дүкен" value={f.shop_name} onChangeText={set('shop_name')} />
        <Input label="Instagram" autoCapitalize="none" placeholder="@nik" value={f.instagram} onChangeText={set('instagram')} />
        <T bold size={14}>Қайдан келді</T>
        <Chips value={f.source} onChange={set('source')} options={Object.entries(sources)} />
        <Input label="Жазба" multiline value={f.note} onChangeText={set('note')} />
        <Err>{err}</Err>
        <Button title="Қосу" onPress={async () => { setErr(''); try { await api('POST', '/crm/contacts', f); pop(); } catch (e) { setErr(e.message); } }} />
      </Card>
    </Scroll>
  );
}
