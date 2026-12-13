import { test, eq, ok } from './harness.js';
import { validData, migrate, normalize, load } from '../js/store.js';

// A pretend localStorage, so tests never touch the app's real saved data
const fakeStorage = items => ({ getItem: key => (key in items ? items[key] : null) });

// What a v2 save or backup file looks like
const v2 = {
  version: 2, xp: 120, streak: { count: 3, lastDay: '2026-11-08' }, prefs: { sound: true, theme: 'dark' },
  session: { screen: 'home' },
  texts: [{ id: 'abc', title: 'My talk', content: 'Hello world', createdAt: 1, lastPracticed: 2,
    settings: { step: 30, style: 'easy' }, progress: null }],
};

test('validData accepts a backup and rejects anything else', () => {
  ok(validData(v2));
  ok(!validData(null));
  ok(!validData({}));
  ok(!validData({ texts: [{ title: 'no id or content' }] }));
});

test('migrate: a v2 backup becomes v3 and keeps everything', () => {
  const m = migrate(v2);
  eq(m.version, 3);
  eq(m.texts, v2.texts);
  eq(m.xp, 120);
  eq(v2.version, 2, 'migrate must not change the original object');
});

test('migrate: data without a version number is treated as v2', () => {
  const { version, ...noVersion } = v2;
  eq(migrate(noVersion).version, 3);
});

test('normalize fills in missing settings with the defaults', () => {
  const d = normalize(migrate(v2));
  eq(d.texts[0].settings.step, 30);
  eq(d.texts[0].settings.hints, true);
  eq(d.prefs, { sound: true, theme: 'dark' });
});

test('load: reads the v3 key first', () => {
  const v3 = { ...v2, version: 3, xp: 999 };
  const d = load(fakeStorage({ 'memorizer.v3': JSON.stringify(v3), 'gapMemorizer.v2': JSON.stringify(v2) }));
  eq(d.xp, 999);
});

test('load: brings v2 data over when there is no v3 data yet', () => {
  const d = load(fakeStorage({ 'gapMemorizer.v2': JSON.stringify(v2) }));
  eq(d.version, 3);
  eq(d.texts.map(t => t.title), ['My talk']);
  eq(d.streak.count, 3);
});

test('load: starts fresh when nothing is saved or the data is broken', () => {
  eq(load(fakeStorage({})).texts, []);
  eq(load(fakeStorage({ 'memorizer.v3': '{not json' })).texts, []);
  eq(load({ getItem() { throw new Error('storage disabled'); } }).version, 3);
});
