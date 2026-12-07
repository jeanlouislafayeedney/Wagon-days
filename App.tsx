import React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, AppState, BackHandler, Easing, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Line, Rect, SvgXml, Text as SvgText, Path, Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';

import { DRINKS, DRINK, describe } from './src/drinks';
import { LOGO_SVG } from './src/logoSvg';
import {
  State, MAX_FAVS, PERIODS, PeriodId, addDays, fmt, fmtQty, keyOf, longDate, mondayOf, parseKey, parseSpeech, speechDay,
  periodRange, round1, shortDate, statsFor, todayKey, today, unitColor, dayColor, unitsOf, BadgeId,
} from './src/logic';
import { BADGES, BADGE_NAME, challengeStatus, daysFrom, inChallenge, ordinal, periodFor, periodFrom, startBlock, offerFor, Status } from './src/challenge';
import { BADGE_COLOR, badgeXml, berserkXml, scaleOf } from './src/badgeArt';

SplashScreen.preventAutoHideAsync().catch(() => {});

const STORE_KEY = 'wagon-days-state-v1';
const C = {
  bg: '#EDF2F4', surface: '#FFFFFF', ink: '#0E2733', muted: '#587080', line: '#D3DEE3',
  green: '#1E9450', greenSoft: '#D6EEDF', amber: '#E8A33B', amberSoft: '#F7E4C3', drank: '#C97F12', red: '#D2392F',
  future: '#E1E8EB', bar: '#8FA6B2',
};
const SVG_FONT = Platform.OS === 'web' ? 'Inter_400Regular, Inter, system-ui, -apple-system, sans-serif' : undefined;
const F = { display: 'BricolageGrotesque_800ExtraBold', body: 'Inter_400Regular', semi: 'Inter_600SemiBold', bold: 'Inter_700Bold' };

type Tab = 'home' | 'calendar' | 'analysis' | 'profile';

export default function App() {
  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  );
}

function Root() {
  const [fontsLoaded] = useFonts({ BricolageGrotesque_800ExtraBold, Inter_400Regular, Inter_600SemiBold, Inter_700Bold });
  const [state, setState] = useState<State | null>(null);
  const [tab, setTab] = useState<Tab>('home');
  const [pastDay, setPastDay] = useState<string | null>(null);
  const [homeDay, setHomeDay] = useState<string | null>(null); // null = today
  const [calAt, setCalAt] = useState<string | null>(null); // month the Calendar opens at
  const [tKey, setTKey] = useState(todayKey());
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();
  const [celebrate, setCelebrate] = useState<{ type: BadgeId; count: number; start: string; end: string } | null>(null);
  const [snoozed, setSnoozed] = useState(false); // check-in put off until the app is next opened

  // load saved data
  useEffect(() => {
    AsyncStorage.getItem(STORE_KEY)
      .then((raw) => {
        const s = raw ? (JSON.parse(raw) as State) : null;
        setState(s ? { challenge: null, badges: {}, ...s } : { onboarded: false, favs: [], target: 14, start: todayKey(), days: {} });
      })
      .catch(() => setState({ onboarded: false, favs: [], target: 14, start: todayKey(), days: {} }));
  }, []);

  useEffect(() => {
    if (fontsLoaded && state) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, state]);

  // keep "today" right across 3 a.m. and when the app comes back to the front
  useEffect(() => {
    const id = setInterval(() => setTKey(todayKey()), 30000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') { setTKey(todayKey()); setSnoozed(false); } });
    return () => { clearInterval(id); sub.remove(); };
  }, []);

  // Android back button: past day -> calendar, other tabs -> home, home -> leave app
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pastDay) { setPastDay(null); return true; }
      if (tab !== 'home') { setTab('home'); setHomeDay(null); return true; }
      if (homeDay) { setHomeDay(null); return true; }
      return false;
    });
    return () => sub.remove();
  }, [pastDay, tab, homeDay]);

  const update = useCallback((fn: (s: State) => State) => {
    setState((prev) => {
      if (!prev) return prev;
      const next = fn(prev);
      AsyncStorage.setItem(STORE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  }, []);

  // Wagon Days challenge: award the badge once every day of it is done and confirmed
  const status = state && state.onboarded ? challengeStatus(state, tKey) : null;
  useEffect(() => {
    if (!status || status.phase !== 'complete' || !state) return;
    const { ch } = status;
    update((s) => {
      if (!s.challenge || s.challenge.type !== ch.type || s.challenge.end !== ch.end) return s;
      const badges = { ...(s.badges || {}) };
      badges[ch.type] = (badges[ch.type] || 0) + 1;
      return { ...s, badges, challenge: null };
    });
    setCelebrate({ type: ch.type, count: (state.badges?.[ch.type] || 0) + 1, start: ch.start, end: ch.end });
  }, [status?.phase, status?.ch.end]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!fontsLoaded || !state) return null;
  const goTab = (t: Tab) => { setPastDay(null); setHomeDay(null); setCalAt(null); setTab(t); };

  let body;
  if (!state.onboarded) {
    body = <Welcome state={state} update={update} toast={showToast} />;
  } else if (pastDay && tab === 'calendar') {
    body = <DayScreen state={state} update={update} toast={showToast} dayKey={pastDay} tKey={tKey} onDay={setPastDay} onBack={() => setPastDay(null)} />;
  } else if (tab === 'home') {
    const hk = homeDay && homeDay < tKey ? homeDay : tKey;
    body = <DayScreen state={state} update={update} toast={showToast} dayKey={hk} tKey={tKey} onDay={(k) => setHomeDay(k === tKey ? null : k)}
      status={status} onAddChallenge={() => goTab('profile')}
      onDate={() => { setPastDay(null); setHomeDay(null); setCalAt(hk); setTab('calendar'); }} />;
  } else if (tab === 'calendar') {
    body = <CalendarScreen key={calAt || tKey} state={state} onPick={setPastDay} tKey={tKey} at={calAt || tKey} />;
  } else if (tab === 'analysis') {
    body = <AnalysisScreen state={state} tKey={tKey} />;
  } else {
    body = <ProfileScreen state={state} update={update} toast={showToast} tKey={tKey} status={status} />;
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={{ flex: 1 }}>{body}</View>
      {state.onboarded && (
        <TabBar tab={tab} bottom={insets.bottom} onTab={goTab} />
      )}
      {status?.phase === 'lost' && (
        <LostSheet status={status} tKey={tKey}
          onRestart={(ch) => update((s) => ({ ...s, challenge: ch }))}
          onClose={() => update((s) => ({ ...s, challenge: null }))} drankToday={unitsOf(state.days[tKey]) > 0} />
      )}
      {status?.phase === 'running' && status.toConfirm.length > 0 && !snoozed && !celebrate && (
        <CheckinSheet status={status}
          onNoDrinks={() => update((s) => s.challenge ? ({ ...s, challenge: { ...s.challenge, confirmed: [...s.challenge.confirmed, ...status.toConfirm] } }) : s)}
          onDrank={() => { setSnoozed(true); setTab('home'); setPastDay(null); setHomeDay(status.toConfirm[0]); }} />
      )}
      {celebrate && (
        <Celebration {...celebrate} onClose={() => setCelebrate(null)} onNext={() => { setCelebrate(null); goTab('profile'); }} />
      )}
      {toast && (
        <View pointerEvents="none" style={[styles.toast, { bottom: (state.onboarded ? 84 : 100) + insets.bottom }]}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      )}
    </View>
  );
}

type ScreenProps = { state: State; update: (fn: (s: State) => State) => void; toast: (m: string) => void };

/* ---------------- shared bits ---------------- */

function DrinkIcon({ id, size }: { id: string; size: number }) {
  return <SvgXml xml={DRINK[id].icon} width={size} height={size} />;
}

function Logo({ size }: { size: number }) {
  return <SvgXml xml={LOGO_SVG} width={size} height={size} />;
}

function DrinkPicker({ favs, onToggle }: { favs: string[]; onToggle: (id: string) => void }) {
  return (
    <View style={styles.pickGrid}>
      {DRINKS.map((d) => {
        const on = favs.includes(d.id);
        return (
          <Pressable key={d.id} onPress={() => onToggle(d.id)} style={[styles.pick, on && styles.pickOn]}
            accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${d.name}, ${d.units} units`}>
            {on && <Text style={styles.star}>★</Text>}
            <DrinkIcon id={d.id} size={34} />
            <Text style={styles.pickName} numberOfLines={2}>{d.name}</Text>
            <Text style={styles.pickUnits}>{fmt(d.units)} unit{d.units === 1 ? '' : 's'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function toggleFav(s: State, id: string, toast: (m: string) => void, keepOne: boolean): State {
  if (s.favs.includes(id)) {
    if (keepOne && s.favs.length === 1) { toast('Keep at least one favourite'); return s; }
    return { ...s, favs: s.favs.filter((f) => f !== id) };
  }
  if (s.favs.length >= MAX_FAVS) { toast('Up to 9. Remove one first.'); return s; }
  return { ...s, favs: [...s.favs, id] };
}

/* ---------------- Welcome (first open only) ---------------- */

function Welcome({ state, update, toast }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<1 | 2>(1);
  const n = state.favs.length;
  if (step === 2) {
    return (
      <View style={{ flex: 1 }}>
        <View style={styles.welcomeTop}>
          <Logo size={64} />
          <Text style={styles.welcomeBrand}>WAGON DAYS</Text>
          <Text style={styles.welcomeTitle}>What's your target units per week?</Text>
          <Text style={styles.welcomeSub}>You can change it any time in Profile</Text>
        </View>
        <ScrollView contentContainerStyle={styles.scrollPad}>
          <TargetCard state={state} update={update} />
        </ScrollView>
        <View style={[styles.welcomeBtns, { marginBottom: 16 + insets.bottom }]}>
          <Pressable onPress={() => setStep(1)} style={styles.backBtn} accessibilityRole="button">
            <Text style={styles.backText}>‹ Back</Text>
          </Pressable>
          <Pressable
            onPress={() => update((s) => ({ ...s, onboarded: true, start: todayKey() }))}
            style={[styles.next, { flex: 1, marginHorizontal: 0 }]} accessibilityRole="button">
            <Text style={styles.nextText}>Start ›</Text>
          </Pressable>
        </View>
      </View>
    );
  }
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.welcomeTop}>
        <Logo size={64} />
        <Text style={styles.welcomeBrand}>WAGON DAYS</Text>
        <Text style={styles.welcomeTitle}>What's your favourite tipple?</Text>
        <Text style={styles.welcomeSub}>
          Choose up to 9 · <Text style={{ color: n ? C.green : C.muted }}>{n} chosen</Text>
        </Text>
      </View>
      <ScrollView contentContainerStyle={styles.scrollPad}>
        <DrinkPicker favs={state.favs} onToggle={(id) => update((s) => toggleFav(s, id, toast, false))} />
      </ScrollView>
      <Pressable
        disabled={!n}
        onPress={() => setStep(2)}
        style={[styles.next, !n && styles.nextOff, { marginBottom: 16 + insets.bottom }]}
        accessibilityRole="button" accessibilityState={{ disabled: !n }}>
        <Text style={[styles.nextText, !n && { color: '#7F949E' }]}>Next ›</Text>
      </Pressable>
    </View>
  );
}

/* ---------------- Home / a single day ---------------- */

function DayScreen({ state, update, toast, dayKey, tKey, onDay, onBack, status, onAddChallenge, onDate }: ScreenProps & {
  dayKey: string; tKey: string; onDay: (k: string) => void; onBack?: () => void; status?: Status | null; onAddChallenge?: () => void; onDate?: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const isToday = dayKey === tKey;
  const yesterday = keyOf(addDays(parseKey(tKey), -1));

  // swipe right = previous day, swipe left = next day (never past today)
  const slide = useRef(new Animated.Value(0)).current;
  const nav = useRef({ dayKey, tKey, onDay });
  nav.current = { dayKey, tKey, onDay };
  const go = (dir: -1 | 1) => {
    const { dayKey: k, tKey: t, onDay: set } = nav.current;
    const next = keyOf(addDays(parseKey(k), dir));
    if (next > t) return;
    slide.setValue(dir === -1 ? -width * 0.25 : width * 0.25);
    set(next);
    Animated.timing(slide, { toValue: 0, duration: 180, useNativeDriver: true }).start();
  };
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderRelease: (_, g) => {
      if (g.dx > 60) go(-1);
      else if (g.dx < -60) go(1);
    },
    onPanResponderTerminationRequest: () => false,
  })).current;
  const fullDate = (() => {
    const d = parseKey(dayKey);
    const opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' };
    if (d.getFullYear() !== parseKey(tKey).getFullYear()) opts.year = 'numeric';
    return d.toLocaleDateString('en-GB', opts).replace(',', '');
  })();
  const rel = isToday ? 'Today' : dayKey === yesterday ? 'Yesterday' : '';
  const log = state.days[dayKey] || {};
  const units = unitsOf(log);
  const [picker, setPicker] = useState<string | null>(null);
  const [pendingAdd, setPendingAdd] = useState<null | (() => void)>(null);

  const change = (id: string, delta: number, k = dayKey) =>
    update((s) => {
      const day = { ...(s.days[k] || {}) };
      const n = Math.max(0, Math.round(((day[id] || 0) + delta) * 4) / 4);
      if (n) day[id] = n; else delete day[id];
      const days = { ...s.days };
      if (Object.keys(day).length) days[k] = day; else delete days[k];
      const start = k < s.start ? k : s.start;
      return { ...s, days, start };
    });
  // logging a drink during a running challenge ends it, so ask first
  const guard = (fn: () => void, k = dayKey) => { if (inChallenge(state, k, tKey)) setPendingAdd(() => fn); else fn(); };

  // favourites first, then any other drink logged on this day
  const favs = state.favs.filter((id) => DRINK[id]);
  const tiles = [...favs, ...DRINKS.map((d) => d.id).filter((id) => !favs.includes(id) && (log[id] || 0) > 0)];
  const cols = tiles.length <= 3 ? Math.max(tiles.length, 1) : 3;
  const rows = Math.ceil(tiles.length / cols);
  const tight = rows >= 3 || height < 700;
  const tileW = (width - 32 - (cols - 1) * 10) / cols;
  const iconSize = cols <= 2 ? 56 : rows <= 1 ? 48 : rows === 2 ? (height < 700 ? 34 : 40) : rows === 3 ? 28 : 24;
  const showCard = !onBack;

  return (
    <View style={styles.page} {...pan.panHandlers}>
      {onBack && (
        <Pressable onPress={onBack} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back to Calendar">
          <Text style={styles.back}>‹  Calendar</Text>
        </Pressable>
      )}
      <Animated.View style={[styles.dateHead, { transform: [{ translateX: slide }] }]}>
        <Pressable onPress={onDate} disabled={!onDate} hitSlop={8} accessibilityRole={onDate ? 'button' : undefined}
          accessibilityHint={onDate ? 'Opens the calendar' : undefined}>
          <Text style={styles.dateLine} numberOfLines={1} adjustsFontSizeToFit>
            {rel ? <Text style={{ color: C.green }}>{rel}</Text> : null}{rel ? ' · ' : ''}{fullDate}
          </Text>
        </Pressable>
      </Animated.View>
      {showCard && <ChallengeCard state={state} status={status ?? null} tKey={tKey} view={dayKey} tight={tight} onAdd={onAddChallenge} />}
      <View style={{ flex: 1, minHeight: 8 }} />
      <View style={[styles.ring, { width: tight ? 120 : 150, height: tight ? 120 : 150, borderRadius: tight ? 60 : 75, borderColor: unitColor(units), shadowColor: unitColor(units) }]}
        accessibilityLabel={`${fmt(units)} units ${isToday ? 'today' : 'this day'}`}>
        <Text style={[styles.counterNum, { fontSize: tight ? 46 : 62, lineHeight: tight ? 50 : 66, color: unitColor(units), maxWidth: tight ? 90 : 116 }]}
          adjustsFontSizeToFit numberOfLines={1}>{fmt(units)}</Text>
        <Text style={[styles.counterLbl, { fontSize: tight ? 12 : 14, fontFamily: F.semi }]}>{isToday ? 'units today' : 'units'}</Text>
      </View>

      <View style={[styles.favGrid, tight && { gap: 8 }]}>
        {tiles.map((id) => {
          const n = log[id] || 0;
          return (
            <View key={id} style={{ width: tileW }}>
              <Pressable onPress={() => guard(() => change(id, 1))} onLongPress={() => setPicker(id)} delayLongPress={400}
                style={[styles.fav, tight && { paddingVertical: 6, gap: 3 }, n > 0 && styles.favOn]}
                accessibilityRole="button" accessibilityLabel={`Add ${DRINK[id].name}. ${fmtQty(n)} so far`}
                accessibilityHint="Press and hold for part of a drink">
                <DrinkIcon id={id} size={iconSize} />
                <Text style={[styles.favName, { width: '100%' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{DRINK[id].name}</Text>
              </Pressable>
              {n > 0 && (
                <>
                  <View style={styles.badge} pointerEvents="none"><Text style={styles.badgeText}>{fmtQty(n)}</Text></View>
                  <Pressable onPress={() => change(id, -1)} style={styles.minus} hitSlop={10}
                    accessibilityRole="button" accessibilityLabel={`Remove one ${DRINK[id].name}`}>
                    <Text style={styles.minusText}>−</Text>
                  </Pressable>
                </>
              )}
            </View>
          );
        })}
      </View>

      <Modal visible={!!picker} transparent animationType="fade" onRequestClose={() => setPicker(null)}>
        <Pressable style={styles.sheetBg} onPress={() => setPicker(null)}>
          <View style={styles.sheet}>
            {picker && <DrinkIcon id={picker} size={44} />}
            <Text style={styles.sheetTitle}>{picker ? DRINK[picker].name : ''}</Text>
            <View style={styles.sheetRow}>
              {[0.25, 0.5, 0.75, 1].map((v) => (
                <Pressable key={v} style={styles.sheetBtn} onPress={() => { const id = picker; setPicker(null); if (id) guard(() => change(id, v)); }}
                  accessibilityRole="button" accessibilityLabel={`Add ${fmtQty(v)}`}>
                  <Text style={styles.sheetBtnText}>{fmtQty(v)}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </Pressable>
      </Modal>

      <Modal visible={!!pendingAdd} transparent animationType="fade" onRequestClose={() => setPendingAdd(null)}>
        <View style={styles.sheetBg}>
          <View style={styles.sheet}>
            {state.challenge && <BadgeImage id={state.challenge.type} size={80} />}
            <Text style={styles.sheetTitle}>You're on a Wagon Days challenge</Text>
            <Text style={styles.sheetText}>
              Logging a drink on this day ends your {state.challenge ? BADGE_NAME[state.challenge.type] : ''} challenge.
            </Text>
            <Pressable style={[styles.btn, { backgroundColor: C.red }]} onPress={() => { const fn = pendingAdd; setPendingAdd(null); fn?.(); }}
              accessibilityRole="button"><Text style={styles.btnText}>Log it and end the challenge</Text></Pressable>
            <Pressable style={[styles.btn, styles.btnGhost]} onPress={() => setPendingAdd(null)} accessibilityRole="button">
              <Text style={[styles.btnText, { color: C.ink }]}>Cancel</Text></Pressable>
          </View>
        </View>
      </Modal>

      {Platform.OS !== 'web' && <VoiceButton small={tight} onHeard={(heard) => {
        const { back, rest } = speechDay(heard, tKey);
        const items = parseSpeech(rest);
        if (!items.length) { toast(`Didn't catch a drink in “${heard}”. Try “two pints”.`); return; }
        const k = back === null ? dayKey : keyOf(addDays(parseKey(tKey), -back));
        if (k > tKey) return;
        const when = k === tKey ? (dayKey === tKey ? '' : ' for today') : k === yesterday ? ' for yesterday' : ` for ${dateText(k)}`;
        guard(() => {
          items.forEach((it) => change(it.id, it.n, k));
          toast('Added ' + items.map((it) => describe(it.id, it.n)).join(', ') + when);
        }, k);
      }} toast={toast} />}
    </View>
  );
}

/* ---------------- Wagon Days challenges ---------------- */

function BadgeImage({ id, size, locked }: { id: BadgeId; size: number; locked?: boolean }) {
  const w = size * scaleOf(id);
  return <SvgXml xml={badgeXml(id, locked)} width={w} height={w * 1.25} />;
}

const dateText = (k: string) => parseKey(k).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');

function ChallengeCard({ state, status, tKey, view, tight, onAdd }: { state: State; status: Status | null; tKey: string; view: string; tight: boolean; onAdd?: () => void }) {
  const [ask, setAsk] = useState(false);
  const mt = { marginTop: tight ? 20 : 30 };
  // press and hold the card to change challenge
  const card = (children: React.ReactNode) => (
    <Pressable onLongPress={() => setAsk(true)} delayLongPress={400} style={[styles.chCard, mt, tight && { paddingVertical: 10 }]}
      accessibilityHint="Press and hold to change challenge">
      {children}
      <Modal visible={ask} transparent animationType="fade" onRequestClose={() => setAsk(false)}>
        <View style={styles.sheetBg}>
          <View style={styles.sheet}>
            {status && <BadgeImage id={status.ch.type} size={80} />}
            <Text style={styles.sheetTitle}>Change challenge?</Text>
            <Text style={styles.sheetText}>You're on the {status ? BADGE_NAME[status.ch.type] : ''} challenge.</Text>
            <Pressable style={styles.btn} onPress={() => { setAsk(false); onAdd?.(); }} accessibilityRole="button">
              <Text style={styles.btnText}>Yes</Text></Pressable>
            <Pressable style={[styles.btn, styles.btnGhost]} onPress={() => setAsk(false)} accessibilityRole="button">
              <Text style={[styles.btnText, { color: C.ink }]}>No</Text></Pressable>
          </View>
        </View>
      </Modal>
    </Pressable>
  );
  const bs = tight ? 80 : 104;
  if (!status || status.phase === 'lost' || status.phase === 'complete') {
    return (
      <Pressable onPress={onAdd} style={[styles.addCard, mt]} accessibilityRole="button" accessibilityLabel="Add a Wagon Days challenge">
        <BadgeImage id="week" size={tight ? 50 : 58} locked />
        <Text style={styles.addTitle} numberOfLines={2}>Add a Wagon Days challenge</Text>
        <View style={styles.addPlus}><Text style={styles.addPlusText}>+</Text></View>
      </Pressable>
    );
  }
  const { ch, total } = status;
  const kicker = `WAGON DAYS CHALLENGE · ${BADGE_NAME[ch.type].toUpperCase()}`;
  // the card follows the day on screen: before the start it counts down, inside it shows that day
  if (status.phase === 'waiting' || view < ch.start) {
    const n = daysFrom(view, ch.start);
    return card(
        <View style={styles.chRow}>
          <BadgeImage id={ch.type} size={bs} />
          <View style={{ flex: 1 }}>
            <Text style={styles.chKicker}>{kicker}</Text>
            <Text style={styles.chBig}>{n === 1 ? 'Starts tomorrow' : `Starts in ${n} days`}</Text>
            <Text style={styles.chSub}>Commences {dateText(ch.start)}.{'\n'}Runs to {dateText(ch.end)}.</Text>
          </View>
        </View>
    );
  }
  // progress: confirmed days are green, the day on screen is outlined
  const at = view <= ch.end ? view : tKey <= ch.end ? tKey : ch.end;
  const day = daysFrom(ch.start, at) + 1;
  const segs = Array.from({ length: total }, (_, i) => {
    const k = keyOf(addDays(parseKey(ch.start), i));
    return { k, done: k < tKey && ch.confirmed.includes(k), now: k === at };
  });
  const doneCount = segs.filter((x) => x.done).length;
  return card(
    <>
      <View style={styles.chRow}>
        <BadgeImage id={ch.type} size={bs} />
        <View style={{ flex: 1 }}>
          <Text style={styles.chKicker} numberOfLines={1} adjustsFontSizeToFit>{kicker}</Text>
          <Text style={[styles.chBig, tight && { fontSize: 28 }]}>Day {day} <Text style={styles.chOf}>of {total}</Text></Text>
        </View>
      </View>
      {total <= 14 ? (
        <View style={{ marginTop: tight ? 6 : 10 }}>
          <View style={styles.segRow}>
            {segs.map((x) => <View key={x.k} style={[styles.seg, x.done && styles.segDone, x.now && styles.segNow]} />)}
          </View>
          {total <= 7 && (
            <View style={styles.segRow}>
              {segs.map((x) => <Text key={x.k} style={styles.segLbl}>{parseKey(x.k).toLocaleDateString('en-GB', { weekday: 'short' }).charAt(0)}</Text>)}
            </View>
          )}
        </View>
      ) : (
        <View style={[styles.longBar, { marginTop: tight ? 8 : 12 }]}>
          <View style={[styles.longFill, { width: `${(doneCount / total) * 100}%` }]} />
        </View>
      )}
    </>
  );
}

function CheckinSheet({ status, onNoDrinks, onDrank }: { status: Status; onNoDrinks: () => void; onDrank: () => void }) {
  const days = status.toConfirm;
  const list = days.length <= 3
    ? days.map(dateText).join(days.length === 2 ? ' and ' : ', ')
    : `${days.length} days (${shortDate(parseKey(days[0]))} – ${shortDate(parseKey(days[days.length - 1]))})`;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onDrank}>
      <View style={[styles.sheetBg, { justifyContent: 'flex-end', padding: 0 }]}>
        <View style={styles.bottomSheet}>
          <BadgeImage id={status.ch.type} size={84} />
          <Text style={styles.sheetTitle}>You're on a Wagon Days challenge · {BADGE_NAME[status.ch.type]}</Text>
          <Text style={styles.sheetText}>Nothing was logged on <Text style={{ fontFamily: F.bold, color: C.ink }}>{list}</Text>. Confirm you didn't drink?</Text>
          <Pressable style={styles.btn} onPress={onNoDrinks} accessibilityRole="button">
            <Text style={styles.btnText}>{days.length === 1 ? 'No drinks that day' : 'No drinks on those days'}</Text></Pressable>
          <Pressable style={[styles.btn, styles.btnGhost]} onPress={onDrank} accessibilityRole="button">
            <Text style={[styles.btnText, { color: C.ink }]}>I drank – let me log it</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

function LostSheet({ status, tKey, drankToday, onRestart, onClose }: {
  status: Status; tKey: string; drankToday: boolean; onRestart: (ch: NonNullable<State['challenge']>) => void; onClose: () => void;
}) {
  const type = status.ch.type;
  const next = periodFor(type, tKey, drankToday);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.sheetBg}>
        <View style={styles.sheet}>
          <BadgeImage id={type} size={80} locked />
          <Text style={styles.sheetTitle}>{BADGE_NAME[type]} challenge ended</Text>
          <Text style={styles.sheetText}>Drinks were logged on {status.drankOn ? dateText(status.drankOn) : 'a challenge day'}. You can start again.</Text>
          <Pressable style={styles.btn} onPress={() => onRestart({ type, ...next, confirmed: [] })} accessibilityRole="button">
            <Text style={styles.btnText}>Start again {next.start === tKey ? 'today' : `on ${dateText(next.start)}`}</Text></Pressable>
          <Pressable style={[styles.btn, styles.btnGhost]} onPress={onClose} accessibilityRole="button">
            <Text style={[styles.btnText, { color: C.ink }]}>Not now</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

const CONFETTI = ['#2E7DC1', '#13998A', '#7E44AD', '#B9652A', '#C49A1C', '#B0304F', '#FFFFFF', '#FFD34D'];

function ConfettiPiece({ i, w, h }: { i: number; w: number; h: number }) {
  const v = useRef(new Animated.Value(0)).current;
  const seed = useMemo(() => {
    let r = (i + 1) * 9301;
    const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
    return { x: rnd() * w, d: 2600 + rnd() * 2600, delay: rnd() * 2400, size: 6 + rnd() * 7, c: CONFETTI[Math.floor(rnd() * CONFETTI.length)], round: rnd() < 0.35, spin: rnd() < 0.5 ? 1 : -1 };
  }, [i, w]);
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: seed.d, easing: Easing.linear, useNativeDriver: true }));
    const t = setTimeout(() => loop.start(), seed.delay);
    return () => { clearTimeout(t); loop.stop(); };
  }, [v, seed]);
  const ty = v.interpolate({ inputRange: [0, 1], outputRange: [-30, h + 30] });
  const rot = v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${seed.spin * 540}deg`] });
  const tx = v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 18 * seed.spin, 0] });
  return (
    <Animated.View pointerEvents="none" style={{
      position: 'absolute', left: seed.x, top: 0, width: seed.round ? seed.size * 0.8 : seed.size * 0.7, height: seed.round ? seed.size * 0.8 : seed.size * 1.4,
      borderRadius: seed.round ? seed.size : 2, backgroundColor: seed.round ? '#FFE27A' : seed.c,
      transform: [{ translateY: ty }, { translateX: tx }, { rotate: rot }],
    }} />
  );
}

function Celebration({ type, count, start, end, onClose, onNext }: { type: BadgeId; count: number; start: string; end: string; onClose: () => void; onNext: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const bounce = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(bounce, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(bounce, { toValue: 0, duration: 260, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [bounce]);
  const [c1, c2] = BADGE_COLOR[type];
  const days = daysFrom(start, end) + 1;
  const range = `${shortDate(parseKey(start))} – ${shortDate(parseKey(end))}`;
  const monk = useMemo(() => berserkXml(type), [type]);
  const big = Math.min(170, height * 0.21);
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: c2 }}>
        <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
          <Defs>
            <RadialGradient id="cel" cx="50%" cy="38%" r="75%">
              <Stop offset="0" stopColor={c1} /><Stop offset="1" stopColor={c2} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={width} height={height} fill="url(#cel)" />
        </Svg>
        {Array.from({ length: 42 }, (_, i) => <ConfettiPiece key={i} i={i} w={width} h={height} />)}
        <View style={[styles.celWrap, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 20 }]}>
          <Animated.View style={{ transform: [
            { translateY: bounce.interpolate({ inputRange: [0, 1], outputRange: [0, -12] }) },
            { rotate: bounce.interpolate({ inputRange: [0, 1], outputRange: ['-3deg', '3deg'] }) },
          ] }}>
            <SvgXml xml={monk} width={Math.min(220, height * 0.26)} height={Math.min(230, height * 0.27)} />
          </Animated.View>
          <Text style={styles.celKicker}>WAGON BADGE</Text>
          <Text style={styles.celTitle} numberOfLines={1} adjustsFontSizeToFit>{BADGE_NAME[type]} earned!</Text>
          <BadgeImage id={type} size={big} />
          <Text style={styles.celText}>{days} wagon days in a row{'\n'}{range}</Text>
          <View style={styles.celPill}><Text style={styles.celPillText}>Your {ordinal(count)} {BADGE_NAME[type]} badge{count > 1 ? ` · ×${count}` : ''}</Text></View>
          <View style={{ flex: 1 }} />
          <Pressable style={styles.celBtn} onPress={onClose} accessibilityRole="button"><Text style={styles.celBtnText}>Brilliant!</Text></Pressable>
          <Pressable style={styles.celBtn2} onPress={onNext} accessibilityRole="button"><Text style={[styles.celBtnText, { color: '#fff' }]}>Choose your next challenge</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

function VoiceButton({ onHeard, toast, small }: { onHeard: (heard: string) => void; toast: (m: string) => void; small?: boolean }) {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState('');
  const finalText = useRef('');
  const handled = useRef(false);

  useSpeechRecognitionEvent('start', () => { setListening(true); setHeard(''); finalText.current = ''; handled.current = false; });
  useSpeechRecognitionEvent('result', (e) => {
    const t = e.results[0]?.transcript ?? '';
    setHeard(t);
    if (e.isFinal) finalText.current = t;
  });
  useSpeechRecognitionEvent('end', () => {
    setListening(false);
    if (handled.current) return;
    handled.current = true;
    const t = (finalText.current || '').trim();
    if (t) onHeard(t);
    setHeard('');
  });
  useSpeechRecognitionEvent('error', (e) => {
    setListening(false);
    handled.current = true;
    if (e.error === 'not-allowed') toast('Allow the microphone in your phone settings to use voice.');
    else if (e.error === 'no-speech' || e.error === 'speech-timeout') toast("Didn't hear anything. Tap and try again.");
    else if (e.error !== 'aborted') toast("Voice isn't working right now. Tap the drinks instead.");
  });

  const press = async () => {
    if (listening) { ExpoSpeechRecognitionModule.stop(); return; }
    try {
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) { toast('Allow the microphone in your phone settings to use voice.'); return; }
      ExpoSpeechRecognitionModule.start({ lang: 'en-GB', interimResults: true, continuous: false });
    } catch {
      toast("Voice isn't available on this phone. Tap the drinks instead.");
    }
  };

  return (
    <View style={styles.micWrap}>
      <Pressable onPress={press} style={[styles.mic, small && styles.micSmall, listening && styles.micOn]}
        accessibilityRole="button" accessibilityLabel={listening ? 'Stop listening' : 'Speak your drinks'}>
        <Svg width={40} height={40} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round">
          <Rect x={9} y={3} width={6} height={11} rx={3} />
          <Path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </Svg>
      </Pressable>
      {listening && <Text style={styles.hint} numberOfLines={2}>{heard ? `“${heard}”` : 'Listening…'}</Text>}
    </View>
  );
}

/* ---------------- Calendar ---------------- */

function CalendarScreen({ state, onPick, tKey, at }: { state: State; onPick: (k: string) => void; tKey: string; at: string }) {
  const { width } = useWindowDimensions();
  const t = parseKey(tKey);
  const [month, setMonth] = useState(() => { const a = parseKey(at); return new Date(a.getFullYear(), a.getMonth(), 1); });
  const y = month.getFullYear(), m = month.getMonth();
  const last = new Date(y, m + 1, 0);
  const isCurrent = y === t.getFullYear() && m === t.getMonth();
  const lead = (month.getDay() + 6) % 7;
  const cell = Math.floor((width - 32 - 6 * 5) / 7);
  const start = parseKey(state.start);
  const st = statsFor(state, month, last);

  // swipe right = previous month, swipe left = next month (never past this month)
  const cur = useRef({ month, isCurrent });
  cur.current = { month, isCurrent };
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderRelease: (_, g) => {
      const { month: mo, isCurrent: atNow } = cur.current;
      if (g.dx > 60) setMonth(new Date(mo.getFullYear(), mo.getMonth() - 1, 1));
      else if (g.dx < -60 && !atNow) setMonth(new Date(mo.getFullYear(), mo.getMonth() + 1, 1));
    },
    onPanResponderTerminationRequest: () => false,
  })).current;

  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(<View key={'e' + i} style={{ width: cell, height: cell }} />);
  for (let d = 1; d <= last.getDate(); d++) {
    const date = new Date(y, m, d), k = keyOf(date);
    const future = date > t, before = date < start && !state.days[k];
    const u = unitsOf(state.days[k]);
    const bg = future || before ? C.future : dayColor(u);
    cells.push(
      <Pressable key={k} disabled={future} onPress={() => onPick(k)}
        style={[styles.cell, { width: cell, height: cell, backgroundColor: bg }, k === tKey && styles.cellToday]}
        accessibilityRole="button" accessibilityLabel={`${longDate(k)}${future ? '' : before ? ', not tracked' : `, ${fmt(u)} units`}`}>
        <Text style={[styles.cellDay, (future || before) && { color: C.muted }]}>{d}</Text>
        {!future && !before && <Text style={styles.cellUnits}>{fmt(u)}</Text>}
      </Pressable>,
    );
  }

  return (
    <ScrollView contentContainerStyle={[styles.scrollPad, { gap: 14 }]} {...pan.panHandlers}>
      <View style={styles.monthHead}>
        <Pressable style={styles.navBtn} onPress={() => setMonth(new Date(y, m - 1, 1))} accessibilityLabel="Previous month"><Text style={styles.navText}>‹</Text></Pressable>
        <Text style={styles.monthTitle}>{month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</Text>
        <Pressable style={[styles.navBtn, isCurrent && { opacity: 0.3 }]} disabled={isCurrent} onPress={() => setMonth(new Date(y, m + 1, 1))} accessibilityLabel="Next month"><Text style={styles.navText}>›</Text></Pressable>
      </View>
      <View>
        <View style={styles.calGrid}>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <Text key={i} style={[styles.weekday, { width: cell }]}>{x}</Text>)}
        </View>
        <View style={styles.calGrid}>{cells}</View>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardLabel}>{month.toLocaleDateString('en-GB', { month: 'long' })} summary</Text>
        <SummaryRow label="Wagon days" value={String(st.wagon)} color={C.green} first />
        <SummaryRow label="Off-wagon days" value={String(st.off)} color={C.red} />
        <SummaryRow label="Units in total" value={fmt(st.total)} />
      </View>
      <Text style={styles.tip}>Tap a day to add or change its drinks</Text>
    </ScrollView>
  );
}

function SummaryRow({ label, value, color, first }: { label: string; value: string; color?: string; first?: boolean }) {
  return (
    <View style={[styles.sumRow, first && { borderTopWidth: 0 }]}>
      <Text style={styles.sumLabel}>{label}</Text>
      <Text style={[styles.sumValue, color ? { color } : null]}>{value}</Text>
    </View>
  );
}

function Stat({ value, label, color }: { value: string; label: string; color?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={[styles.statNum, color ? { color } : null]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={styles.statLbl} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/* ---------------- Analysis ---------------- */

function AnalysisScreen({ state, tKey }: { state: State; tKey: string }) {
  const [period, setPeriod] = useState<PeriodId>('week');
  const [from, to] = useMemo(() => periodRange(period), [period, tKey]);
  const st = statsFor(state, from, to);
  const perWeek = st.days ? round1(st.total / (st.days / 7)) : 0;
  const chart = useMemo(() => barsFor(state, period, from), [state, period, from]);
  const rangeText = `${shortDate(from)} – ${shortDate(to < today() ? to : today())}`;

  return (
    <ScrollView contentContainerStyle={[styles.scrollPad, { gap: 10 }]}>
      <Text style={[styles.pageTitle, { fontSize: 24 }]}>Analysis</Text>
      <View style={styles.chips}>
        {PERIODS.map((p) => (
          <Pressable key={p.id} onPress={() => setPeriod(p.id)} style={[styles.chip, { paddingVertical: 5, paddingHorizontal: 11 }, period === p.id && styles.chipOn]}
            accessibilityRole="button" accessibilityState={{ selected: period === p.id }}>
            <Text style={[styles.chipText, period === p.id && { color: '#fff' }]} maxFontSizeMultiplier={1.2}>{p.label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.card}>
        <Text style={[styles.cardLabel, { marginBottom: 0 }]}>{rangeText}</Text>
        <View style={styles.totalRow}>
          <Text style={[styles.total, { fontSize: 42, lineHeight: 46, color: unitColor(st.days ? st.total / st.days : 0) }]}>{fmt(st.total)}</Text>
          <Text style={[styles.totalLbl, { marginBottom: 7 }]}>units in total</Text>
        </View>
        <View style={styles.statRow}>
          <Stat value={String(st.wagon)} label="wagon days" color={C.green} />
          <Stat value={String(st.off)} label="off-wagon" color={C.red} />
          <Stat value={fmt(perWeek)} label="avg / week" />
        </View>
        {st.days === 0 && <Text style={styles.tip}>No tracked days in this period yet.</Text>}
      </View>
      <View style={styles.card}>
        <View style={styles.chartHead}>
          <Text style={styles.chartTitle}>{PERIODS.find((p) => p.id === period)!.label}</Text>
          <Text style={styles.chartSub}>units per {chart.unit}{chart.unit === 'day' ? ' · total' : ''}</Text>
        </View>
        <PeriodChart state={state} period={period} unit={chart.unit} bars={chart.bars} />
      </View>
    </ScrollView>
  );
}

type Bar = { s: Date; e: Date; label: string; v: number; days: number; tracked: boolean };
type Unit = 'day' | 'week' | 'month';

// bars for the chosen period: days for short periods, weeks for 3 months, months for 6 and 12 months
function barsFor(state: State, period: PeriodId, from: Date): { unit: Unit; bars: Bar[] } {
  const t = today(), first = parseKey(state.start);
  const mk = (s: Date, e: Date, label: string): Bar => ({
    s, e, label, v: s > t ? 0 : statsFor(state, s, e).total, days: Math.round((e.getTime() - s.getTime()) / 864e5) + 1,
    tracked: s <= t && e >= first,
  });
  const days = (start: Date, n: number, label: (d: Date, i: number) => string) =>
    Array.from({ length: n }, (_, i) => { const d = addDays(start, i); return mk(d, d, label(d, i)); });
  switch (period) {
    case '3d':
      return { unit: 'day', bars: days(from, 3, (d) => d.toLocaleDateString('en-GB', { weekday: 'short' })) };
    case 'week':
    case 'lastweek':
      return { unit: 'day', bars: days(from, 7, (d) => d.toLocaleDateString('en-GB', { weekday: 'short' }).charAt(0)) };
    case 'lastmonth': {
      const n = new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate();
      return { unit: 'day', bars: days(from, n, (d) => (d.getDate() === 1 || d.getDate() % 5 === 0 ? String(d.getDate()) : '')) };
    }
    case '3m':
      return { unit: 'week', bars: Array.from({ length: 13 }, (_, i) => {
        const s = addDays(from, 7 * i);
        return mk(s, addDays(s, 6), i % 2 === 0 ? `${s.getDate()}/${s.getMonth() + 1}` : '');
      }) };
    case '6m':
    case '12m': {
      const n = period === '6m' ? 6 : 12;
      return { unit: 'month', bars: Array.from({ length: n }, (_, i) => {
        const s = new Date(t.getFullYear(), t.getMonth() - (n - 1 - i), 1);
        return mk(s, new Date(s.getFullYear(), s.getMonth() + 1, 0), s.toLocaleDateString('en-GB', { month: 'short' }));
      }) };
    }
  }
}

// Daily charts: one bar per day, then the period's total. Everything above the target line is the red zone.
function PeriodChart({ state, period, unit, bars }: { state: State; period: PeriodId; unit: Unit; bars: Bar[] }) {
  const { width } = useWindowDimensions();
  const W = width - 32 - 30, H = 200, L = 26, B = 22, T = 12;
  const daily = unit === 'day';
  const nDays = bars.reduce((a, b) => a + b.days, 0);
  const monthly = unit === 'month' || period === 'lastmonth';
  const tv = monthly ? round1(state.target * (unit === 'month' ? 30.44 : nDays) / 7) : state.target;
  const tvLabel = monthly ? 'monthly target' : 'weekly target';
  const total = round1(bars.reduce((a, b) => a + (b.tracked ? b.v : 0), 0));
  const colW = daily ? 42 : 0, gap = daily ? 20 : 0;
  const areaW = W - L - colW - gap;
  const max = Math.max(tv * 1.35, (daily ? total : 0) * 1.16, ...bars.map((b) => b.v * 1.16), 3);
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const bw = areaW / bars.length;
  const showVals = daily && bars.length <= 7;
  const colX = L + areaW + gap;
  const colName = period === '3d' ? '3 days' : period === 'lastmonth' ? 'Month' : 'Week';
  const segs: React.ReactElement[] = [];
  if (daily) {
    let acc = 0;
    bars.forEach((b, i) => {
      if (!b.tracked || b.v <= 0) return;
      const top = acc + b.v;
      if (acc < tv) segs.push(<Rect key={'g' + i} x={colX} y={y(Math.min(top, tv))} width={colW} height={y(acc) - y(Math.min(top, tv))} fill={C.green} stroke="#fff" strokeWidth={1.5} />);
      if (top > tv) { const a2 = Math.max(acc, tv); segs.push(<Rect key={'r' + i} x={colX} y={y(top)} width={colW} height={y(a2) - y(top)} fill={C.red} stroke="#fff" strokeWidth={1.5} />); }
      acc = top;
    });
  }
  const diff = round1(Math.abs(tv - total));
  return (
    <View>
      <Svg width={W} height={H}>
        {y(tv) > T && <Rect x={L} y={T} width={W - L} height={y(tv) - T} fill={C.red} opacity={0.12} />}
        <Rect x={L} y={y(tv)} width={W - L} height={y(0) - y(tv)} fill={C.green} opacity={0.06} />
        <Line x1={L} x2={W} y1={y(0)} y2={y(0)} stroke={C.line} strokeWidth={1} />
        <SvgText fontFamily={SVG_FONT} x={L - 5} y={y(0) + 4} fontSize={10} fill={C.muted} textAnchor="end">0</SvgText>
        {bars.map((b, i) => {
          const x0 = L + i * bw;
          if (b.tracked && b.v === 0) return <Rect key={i} x={x0} y={y(0) - 1.25} width={bw + 0.3} height={2.5} fill={C.green} />;
          if (b.v <= 0) return null;
          const x = x0 + bw * 0.17, w = bw * 0.66;
          return (
            <React.Fragment key={i}>
              <Rect x={x} y={y(b.v)} width={w} height={y(0) - y(b.v)} rx={Math.min(3, bw * 0.2)} fill={C.bar} />
              {showVals && <SvgText fontFamily={SVG_FONT} x={x + w / 2} y={y(b.v) - 4} fontSize={10} fontWeight="700" fill={C.ink} textAnchor="middle">{fmt(b.v)}</SvgText>}
            </React.Fragment>
          );
        })}
        {bars.map((b, i) => !!b.label && (
          <SvgText fontFamily={SVG_FONT} key={'l' + i} x={L + i * bw + bw / 2} y={H - 6} fontSize={10} fill={C.muted} textAnchor="middle">{b.label}</SvgText>
        ))}
        {daily && (
          <>
            <Line x1={colX - gap / 2} x2={colX - gap / 2} y1={T} y2={y(0)} stroke="#B9C7CE" strokeDasharray="3 3" />
            {segs}
            {total === 0 && <Rect x={colX} y={y(0) - 1.25} width={colW} height={2.5} fill={C.green} />}
            <SvgText fontFamily={SVG_FONT} x={colX + colW / 2} y={y(total) - 5} fontSize={13} fontWeight="800" fill={total > tv ? C.red : C.ink} textAnchor="middle">{fmt(total)}</SvgText>
            <SvgText fontFamily={SVG_FONT} x={colX + colW / 2} y={H - 6} fontSize={10} fontWeight="700" fill={C.ink} textAnchor="middle">{colName}</SvgText>
          </>
        )}
        <Line x1={L} x2={W} y1={y(tv)} y2={y(tv)} stroke={C.red} strokeWidth={2} />
        <SvgText fontFamily={SVG_FONT} x={L - 5} y={y(tv) + 4} fontSize={10} fontWeight="700" fill={C.red} textAnchor="end">{fmt(tv)}</SvgText>
        <SvgText fontFamily={SVG_FONT} x={L + 4} y={y(tv) - 5} fontSize={10.5} fontWeight="700" fill={C.red} textAnchor="start">{tvLabel}</SvgText>
      </Svg>
      {daily && (
        <Text style={styles.chartNote}>
          {total === tv ? `Right on your ${tvLabel}` : `${fmt(diff)} units ${total < tv ? 'under' : 'over'} your ${tvLabel}`}
        </Text>
      )}
    </View>
  );
}

/* Weekly target stepper, shared by Profile and the welcome screen */

function TargetCard({ state, update }: Pick<ScreenProps, 'state' | 'update'>) {
  const setTarget = (d: number) => update((s) => ({ ...s, target: Math.max(0, Math.min(100, s.target + d)) }));
  return (
    <View style={styles.targetCard}>
      <Text style={styles.targetLbl}>YOUR WEEKLY TARGET</Text>
      <View style={styles.stepper}>
        <Pressable style={styles.stepBtn} onPress={() => setTarget(-1)} accessibilityLabel="Lower target"><Text style={styles.stepText}>−</Text></Pressable>
        <View style={{ alignItems: 'center', minWidth: 90 }}>
          <Text style={styles.targetNum}>{state.target}</Text>
          <Text style={styles.targetUnit}>units a week</Text>
        </View>
        <Pressable style={[styles.stepBtn, styles.stepBtnOn]} onPress={() => setTarget(1)} accessibilityLabel="Raise target"><Text style={[styles.stepText, { color: '#fff' }]}>+</Text></Pressable>
      </View>
      {(() => {
        // what the target is in the person's first two favourite drinks
        const eq = state.favs.filter((id) => DRINK[id]).slice(0, 2).map((id) => ({ id, n: Math.round(state.target / DRINK[id].units) })).filter((x) => x.n > 0);
        if (!eq.length) return null;
        return (
          <View style={styles.eqRow}>
            {eq.map((x, i) => (
              <React.Fragment key={x.id}>
                {i > 0 && <Text style={styles.eqOr}>or</Text>}
                <View style={styles.eqChip}>
                  <DrinkIcon id={x.id} size={20} />
                  <Text style={styles.eqText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>≈ {describe(x.id, x.n)}</Text>
                </View>
              </React.Fragment>
            ))}
          </View>
        );
      })()}
    </View>
  );
}

/* ---------------- Profile ---------------- */

function ProfileScreen({ state, update, toast, tKey, status }: ScreenProps & { tKey: string; status: Status | null }) {
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState<BadgeId | null>(null);
  const earned = Object.values(state.badges || {}).reduce((a, n) => a + (n || 0), 0);
  const cell = (width - 32 - 28 - 2 * 10) / 3;
  const bs = Math.min(cell * 0.72, 96);
  const active = state.challenge?.type;
  const [more, setMore] = useState(false);
  const rows = more ? [BADGES.slice(0, 3), BADGES.slice(3, 6), BADGES.slice(6)] : [BADGES.slice(0, 3)];
  return (
    <ScrollView contentContainerStyle={[styles.scrollPad, { gap: 14 }]}>
      <Text style={styles.pageTitle}>Profile</Text>
      <View style={styles.favHead}>
        <Text style={styles.sectionLbl}>WAGON BADGES</Text>
        <Text style={[styles.sectionLbl, { color: C.green }]}>{earned} EARNED</Text>
      </View>
      <View style={styles.card}>
        {rows.map((row, r) => (
          <View key={r} style={[styles.shelf, { minHeight: bs * 1.16 * 1.25 + 18 }]}>
            {row.map((b) => {
              const n = state.badges?.[b.id] || 0;
              return (
                <Pressable key={b.id} onPress={() => setOpen(b.id)}
                  style={[styles.shelfItem, { width: cell }]}
                  accessibilityRole="button" accessibilityLabel={`${b.name} badge${n ? `, earned ${n} times` : ''}${active === b.id ? ', challenge in progress' : ''}`}>
                  <View>
                    <BadgeImage id={b.id} size={bs} locked={!n && active !== b.id} />
                    {n > 0 && <View style={styles.shelfCount}><Text style={styles.shelfCountText}>×{n}</Text></View>}
                    {active === b.id && <View style={styles.shelfActive}><Text style={styles.shelfActiveText}>ACTIVE</Text></View>}
                  </View>
                  <Text style={[styles.shelfName, (n > 0 || active === b.id) && { color: C.ink }]} numberOfLines={1}>{b.name}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
        <Text style={styles.tip}>Tap a badge to start a Wagon Days challenge.</Text>
        <Pressable onPress={() => setMore(!more)} style={styles.moreBtn} hitSlop={6} accessibilityRole="button">
          <Text style={styles.moreText}>{more ? 'See less ⌃' : 'See more ⌄'}</Text>
        </Pressable>
      </View>
      <TargetCard state={state} update={update} />
      <View style={styles.favHead}>
        <Text style={styles.sectionLbl}>FAVOURITES</Text>
        <Text style={[styles.sectionLbl, { color: C.green }]}>{state.favs.length} OF 9 CHOSEN</Text>
      </View>
      <DrinkPicker favs={state.favs} onToggle={(id) => update((s) => toggleFav(s, id, toast, true))} />
      {open && (
        <ChallengeSheet id={open} state={state} tKey={tKey} status={status} onClose={() => setOpen(null)}
          onStart={(ch) => { update((s) => ({ ...s, challenge: ch })); setOpen(null); toast(`${BADGE_NAME[ch.type]} challenge set`); }}
          onStop={() => { update((s) => ({ ...s, challenge: null })); setOpen(null); toast('Challenge stopped'); }} />
      )}
    </ScrollView>
  );
}

function ChallengeSheet({ id, state, tKey, status, onClose, onStart, onStop }: {
  id: BadgeId; state: State; tKey: string; status: Status | null; onClose: () => void;
  onStart: (ch: NonNullable<State['challenge']>) => void; onStop: () => void;
}) {
  const b = BADGES.find((x) => x.id === id)!;
  const isActive = state.challenge?.type === id;
  const offer = offerFor(state, id, tKey);
  const [choosing, setChoosing] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const next = choosing && chosen ? periodFrom(id, chosen) : offer;
  const n = state.badges?.[id] || 0;
  const commence = next.start === tKey ? `Your Wagon Badge ${b.name} challenge commences today.`
    : next.start < tKey ? `Your Wagon Badge ${b.name} challenge commenced on ${dateText(next.start)} (already under way).`
    : `Your Wagon Badge ${b.name} challenge will commence on ${dateText(next.start)}.`;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.sheetBg, { justifyContent: 'flex-end', padding: 0 }]} onPress={onClose}>
        <Pressable style={{ maxHeight: '94%' }} onPress={() => {}}>
          <ScrollView style={styles.bottomSheetScroll} contentContainerStyle={[styles.bottomSheet, choosing && { gap: 8 }]} bounces={false}>
            {!choosing && <BadgeImage id={id} size={104} locked={!n && !isActive} />}
            <Text style={styles.sheetTitle}>Wagon Badge {b.name}</Text>
            {!choosing && <Text style={styles.sheetText}>{b.desc}{n ? ` Earned ${n === 1 ? 'once' : `${n} times`}.` : ''}</Text>}
            {isActive && status ? (
              <>
                <View style={styles.note}><Text style={styles.noteText}>
                  {status.phase === 'waiting' ? `Your ${b.name} challenge commences on ${dateText(status.ch.start)}.` : `Your ${b.name} challenge is on: day ${status.day} of ${status.total}.`}
                </Text></View>
                <Pressable style={[styles.btn, styles.btnGhost, { borderColor: C.red }]} onPress={onStop} accessibilityRole="button">
                  <Text style={[styles.btnText, { color: C.red }]}>Stop challenge</Text></Pressable>
                <Pressable style={styles.btn} onPress={onClose} accessibilityRole="button"><Text style={styles.btnText}>Close</Text></Pressable>
              </>
            ) : choosing ? (
              <>
                <Text style={[styles.sheetText, { marginTop: -4 }]}>
                  {id === 'weekend' ? 'Choose the Friday it starts.' : id === 'weekday' ? 'Choose the Monday it starts.' : 'Choose the day it starts.'}
                </Text>
                <DatePick state={state} type={id} tKey={tKey} value={chosen} onPick={setChosen} />
                <View style={styles.note}><Text style={styles.noteText}>
                  {chosen ? `Runs from ${dateText(next.start)} to ${dateText(next.end)}.` : 'Tap a date to start on.'}
                </Text></View>
                {state.challenge && (
                  <Text style={[styles.sheetText, { color: C.red }]}>This replaces your {BADGE_NAME[state.challenge.type]} challenge.</Text>
                )}
                <Pressable style={[styles.btn, !chosen && { opacity: 0.4 }]} disabled={!chosen}
                  onPress={() => onStart({ type: id, ...next, confirmed: [] })} accessibilityRole="button">
                  <Text style={styles.btnText}>Start challenge</Text></Pressable>
                <Pressable style={[styles.btn, styles.btnGhost]} onPress={() => { setChoosing(false); setChosen(null); }} accessibilityRole="button">
                  <Text style={[styles.btnText, { color: C.ink }]}>Back</Text></Pressable>
              </>
            ) : (
              <>
                {offer.blocked && (
                  <View style={styles.warn}>
                    <Text style={styles.warnTitle}>{offer.blocked.title}</Text>
                    <Text style={styles.warnText}>
                      {offer.blocked.drankOn === tKey ? 'You logged drinks today.' : `You logged drinks on ${dateText(offer.blocked.drankOn)}.`}
                    </Text>
                  </View>
                )}
                <View style={styles.note}><Text style={styles.noteText}>{commence}</Text></View>
                {state.challenge && (
                  <Text style={[styles.sheetText, { color: C.red }]}>This replaces your {BADGE_NAME[state.challenge.type]} challenge.</Text>
                )}
                <Pressable style={styles.btn} onPress={() => onStart({ type: id, start: next.start, end: next.end, confirmed: [] })} accessibilityRole="button">
                  <Text style={styles.btnText}>Start challenge</Text></Pressable>
                <Pressable style={[styles.btn, styles.btnGhost, { borderColor: C.green }]} onPress={() => setChoosing(true)} accessibilityRole="button">
                  <Text style={[styles.btnText, { color: C.green }]}>Choose another date</Text></Pressable>
                <Pressable style={[styles.btn, styles.btnGhost]} onPress={onClose} accessibilityRole="button">
                  <Text style={[styles.btnText, { color: C.ink }]}>Cancel</Text></Pressable>
              </>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Month calendar for choosing a challenge's start day. Days it can't start on are greyed out. */
function DatePick({ state, type, tKey, value, onPick }: { state: State; type: BadgeId; tKey: string; value: string | null; onPick: (k: string) => void }) {
  const { width } = useWindowDimensions();
  const t = parseKey(tKey);
  const [month, setMonth] = useState(new Date(t.getFullYear(), t.getMonth(), 1));
  const y = month.getFullYear(), m = month.getMonth();
  const first = parseKey(state.start);
  const canBack = y * 12 + m > first.getFullYear() * 12 + first.getMonth();
  const canFwd = y * 12 + m < (t.getFullYear() + 1) * 12 + t.getMonth();
  const cell = Math.floor(Math.min(width - 40, 420) / 7) - 4;
  const lead = (month.getDay() + 6) % 7;
  const last = new Date(y, m + 1, 0).getDate();
  const [why, setWhy] = useState<string | null>(null);
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(<View key={'e' + i} style={{ width: cell, height: cell * 0.8 }} />);
  for (let d = 1; d <= last; d++) {
    const k = keyOf(new Date(y, m, d));
    const block = startBlock(state, type, k, tKey), ok = !block, on = k === value;
    cells.push(
      <Pressable key={k} onPress={() => { if (block) setWhy(block); else { setWhy(null); onPick(k); } }}
        style={[styles.pickCell, { width: cell, height: cell * 0.8 }, on && styles.dayOn, k === tKey && !on && styles.pickToday]}
        accessibilityRole="button" accessibilityState={{ disabled: !ok, selected: on }} accessibilityLabel={longDate(k)}>
        <Text style={[styles.pickText, !ok && { color: '#C3CDD2' }, on && { color: '#fff' }]}>{d}</Text>
      </Pressable>,
    );
  }
  return (
    <View style={{ width: cell * 7 + 24 }}>
      <View style={styles.monthHead}>
        <Pressable style={[styles.navBtn, !canBack && { opacity: 0.3 }]} disabled={!canBack} onPress={() => setMonth(new Date(y, m - 1, 1))} accessibilityLabel="Previous month"><Text style={styles.navText}>‹</Text></Pressable>
        <Text style={[styles.monthTitle, { fontSize: 19 }]}>{month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</Text>
        <Pressable style={[styles.navBtn, !canFwd && { opacity: 0.3 }]} disabled={!canFwd} onPress={() => setMonth(new Date(y, m + 1, 1))} accessibilityLabel="Next month"><Text style={styles.navText}>›</Text></Pressable>
      </View>
      <View style={[styles.calGrid, { gap: 4, marginTop: 8 }]}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <Text key={i} style={[styles.weekday, { width: cell }]}>{x}</Text>)}
      </View>
      <View style={[styles.calGrid, { gap: 4 }]}>{cells}</View>
      {why && <Text style={[styles.sheetText, { color: C.red, marginTop: 6, fontSize: 14 }]}>{why}</Text>}
    </View>
  );
}

/* ---------------- Tab bar ---------------- */

const TAB_ICONS: Record<Tab, (c: string) => React.ReactElement> = {
  home: (c) => <><Path d="M4 5.5h17.5l-1.6 8.5H5.6Z" stroke={c} /><Path d="M4.7 9.8h16M1 17l3.6-3.6" stroke={c} /><Circle cx={8.5} cy={17.8} r={3} stroke={c} fill={C.surface} /><Circle cx={17} cy={17.8} r={3} stroke={c} fill={C.surface} /></>,
  calendar: (c) => <><Rect x={3} y={4.5} width={18} height={16.5} rx={3} stroke={c} /><Path d="M3 9.5h18M8 2.5v4M16 2.5v4" stroke={c} /></>,
  analysis: (c) => <Path d="M4 20V11M10 20V5M16 20v-6M22 20H2" stroke={c} />,
  profile: (c) => <><Circle cx={12} cy={8} r={4} stroke={c} /><Path d="M4 21a8 8 0 0 1 16 0" stroke={c} /></>,
};
const TAB_LABEL: Record<Tab, string> = { home: 'Home', calendar: 'Calendar', analysis: 'Analysis', profile: 'Profile' };

function TabBar({ tab, onTab, bottom }: { tab: Tab; onTab: (t: Tab) => void; bottom: number }) {
  return (
    <View style={[styles.tabbar, { paddingBottom: Math.max(bottom, 8) }]}>
      {(Object.keys(TAB_LABEL) as Tab[]).map((t) => {
        const on = t === tab;
        return (
          <Pressable key={t} style={styles.tabBtn} onPress={() => onTab(t)} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              {TAB_ICONS[t](on ? C.green : C.muted)}
            </Svg>
            <Text style={[styles.tabText, on && { color: C.ink }]}>{TAB_LABEL[t]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------------- styles ---------------- */

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  page: { flex: 1, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12 },
  scrollPad: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  appName: { fontFamily: F.display, fontSize: 22, color: C.ink },
  headerDate: { fontFamily: F.semi, fontSize: 14, color: C.muted },
  dateHead: { alignItems: 'center', gap: 2, paddingTop: 4 },
  dateRel: { fontFamily: F.bold, fontSize: 13, letterSpacing: 1.3, color: C.green, minHeight: 18 },
  dateFull: { fontFamily: F.display, fontSize: 28, color: C.ink, textAlign: 'center' },
  back: { fontFamily: F.semi, fontSize: 15, color: C.muted, paddingVertical: 4 },
  pastDate: { fontFamily: F.display, fontSize: 24, color: C.ink },
  counter: { alignItems: 'center' },
  counterNum: { fontFamily: F.display, letterSpacing: -3, includeFontPadding: false },
  counterLbl: { fontFamily: F.semi, fontSize: 14, color: C.muted },
  sheetBg: { flex: 1, backgroundColor: 'rgba(16,32,40,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  sheet: { backgroundColor: C.surface, borderRadius: 22, padding: 20, alignItems: 'center', gap: 10, width: '100%', maxWidth: 360 },
  sheetTitle: { fontFamily: F.display, fontSize: 20, color: C.ink, textAlign: 'center' },
  sheetRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  sheetBtn: { flex: 1, height: 60, borderRadius: 16, backgroundColor: C.amberSoft, borderWidth: 1, borderColor: C.drank, alignItems: 'center', justifyContent: 'center' },
  sheetBtnText: { fontFamily: F.display, fontSize: 24, color: C.ink },
  favGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  fav: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 4, alignItems: 'center', gap: 6 },
  favOn: { backgroundColor: C.amberSoft, borderColor: C.drank },
  favName: { fontFamily: F.semi, fontSize: 12, color: C.ink, textAlign: 'center' },
  badge: { position: 'absolute', top: -8, right: -6, minWidth: 26, height: 26, borderRadius: 13, backgroundColor: C.drank, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  badgeText: { fontFamily: F.bold, color: '#fff', fontSize: 14 },
  minus: { position: 'absolute', top: -8, left: -6, width: 28, height: 28, borderRadius: 14, backgroundColor: '#fff', borderWidth: 2, borderColor: C.drank, alignItems: 'center', justifyContent: 'center' },
  minusText: { fontFamily: F.bold, color: C.drank, fontSize: 18, lineHeight: 20 },
  micWrap: { alignItems: 'center', gap: 6, marginTop: 12 },
  mic: { width: 92, height: 92, borderRadius: 46, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', borderWidth: 8, borderColor: '#D5DDE1' },
  micOn: { backgroundColor: C.red, borderColor: '#F3C9C5' },
  hint: { fontFamily: F.body, fontSize: 13, color: C.muted, textAlign: 'center', minHeight: 18 },
  welcomeTop: { alignItems: 'center', gap: 4, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  welcomeBrand: { fontFamily: F.display, fontSize: 15, color: C.green, letterSpacing: 1 },
  welcomeTitle: { fontFamily: F.display, fontSize: 28, color: C.ink, textAlign: 'center', lineHeight: 32 },
  welcomeSub: { fontFamily: F.semi, fontSize: 15, color: C.muted },
  next: { marginHorizontal: 16, height: 58, borderRadius: 18, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  nextOff: { backgroundColor: C.line },
  welcomeBtns: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16 },
  backBtn: { height: 58, paddingHorizontal: 18, borderRadius: 18, borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  backText: { fontFamily: F.display, fontSize: 18, color: C.muted },
  nextText: { fontFamily: F.display, fontSize: 20, color: '#fff' },
  pickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pick: { width: '31.5%', backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingVertical: 9, paddingHorizontal: 4, alignItems: 'center', gap: 3 },
  pickOn: { borderWidth: 2, borderColor: C.green, backgroundColor: C.greenSoft },
  star: { position: 'absolute', top: 4, right: 7, color: C.green, fontSize: 14 },
  pickName: { fontFamily: F.semi, fontSize: 12, color: C.ink, textAlign: 'center' },
  pickUnits: { fontFamily: F.body, fontSize: 11, color: C.muted },
  pageTitle: { fontFamily: F.display, fontSize: 28, color: C.ink },
  monthHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthTitle: { fontFamily: F.display, fontSize: 22, color: C.ink },
  navBtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
  navText: { fontSize: 22, color: C.ink, lineHeight: 26 },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  weekday: { textAlign: 'center', fontFamily: F.bold, fontSize: 11, color: C.muted, marginBottom: 4 },
  cell: { borderRadius: 10, paddingHorizontal: 5, paddingVertical: 4, justifyContent: 'space-between' },
  cellToday: { borderWidth: 3, borderColor: C.ink },
  pickCell: { borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: C.green },
  pickToday: { borderWidth: 2, borderColor: C.ink },
  pickText: { fontFamily: F.semi, fontSize: 15, color: C.ink },
  cellDay: { fontFamily: F.semi, fontSize: 10, color: 'rgba(255,255,255,0.9)' },
  cellUnits: { fontFamily: F.display, fontSize: 15, color: '#fff', textAlign: 'right' },
  card: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: 18, padding: 14 },
  cardLabel: { fontFamily: F.bold, fontSize: 12, color: C.muted, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 6 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line },
  sumLabel: { fontFamily: F.body, fontSize: 15, color: C.ink },
  sumValue: { fontFamily: F.display, fontSize: 20, color: C.ink },
  tip: { fontFamily: F.body, fontSize: 13, color: C.muted, textAlign: 'center', marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 12 },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipText: { fontFamily: F.semi, fontSize: 13, color: C.muted },
  totalRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 2 },
  statRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.line, marginTop: 8, paddingTop: 8 },
  statNum: { fontFamily: F.display, fontSize: 22, color: C.ink },
  statLbl: { fontFamily: F.semi, fontSize: 12, color: C.muted },
  total: { fontFamily: F.display, fontSize: 52, lineHeight: 56 },
  totalLbl: { fontFamily: F.semi, fontSize: 14, color: C.muted },
  chartHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 },
  chartTitle: { fontFamily: F.display, fontSize: 16, color: C.ink },
  chartSub: { fontFamily: F.body, fontSize: 12, color: C.muted },
  targetCard: { backgroundColor: '#D9EFE1', borderRadius: 22, paddingTop: 12, paddingBottom: 14, paddingHorizontal: 12, alignItems: 'center', gap: 4, shadowColor: C.green, shadowOpacity: 0.15, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  targetLbl: { fontFamily: F.bold, fontSize: 12, color: '#2F7A4E', letterSpacing: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  stepBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  stepBtnOn: { backgroundColor: C.green, borderColor: C.green },
  stepText: { fontSize: 24, color: C.ink, lineHeight: 28 },
  targetNum: { fontFamily: F.display, fontSize: 50, lineHeight: 54, color: '#14703C', textAlign: 'center' },
  targetUnit: { fontFamily: F.bold, fontSize: 13, color: '#2F7A4E', marginTop: -2 },
  eqRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 6, alignSelf: 'stretch' },
  eqOr: { fontFamily: F.bold, fontSize: 13, color: '#2F7A4E' },
  eqChip: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.surface, borderRadius: 999, paddingVertical: 5, paddingLeft: 7, paddingRight: 10 },
  eqText: { flexShrink: 1, fontFamily: F.semi, fontSize: 12.5, color: C.ink },
  favHead: { flexDirection: 'row', justifyContent: 'space-between' },
  sectionLbl: { fontFamily: F.bold, fontSize: 12, color: C.muted, letterSpacing: 0.8 },
  tabbar: { flexDirection: 'row', backgroundColor: C.surface, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8 },
  tabBtn: { flex: 1, alignItems: 'center', gap: 3 },
  tabText: { fontFamily: F.semi, fontSize: 12, color: C.muted },
  toast: { position: 'absolute', left: 24, right: 24, backgroundColor: C.ink, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14 },
  toastText: { fontFamily: F.semi, color: '#fff', fontSize: 14, textAlign: 'center' },
  dateLine: { fontFamily: F.display, fontSize: 22, color: C.ink, textAlign: 'center' },
  ring: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginBottom: 12, backgroundColor: C.surface, borderWidth: 6, shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  unitsBox: { alignSelf: 'center', width: 150, height: 124, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 12, paddingHorizontal: 8 },
  unitsBoxTight: { width: 132, height: 96, borderRadius: 20, marginBottom: 8 },
  micSmall: { width: 76, height: 76, borderRadius: 38, borderWidth: 6 },
  sheetText: { fontFamily: F.body, fontSize: 15, color: C.muted, textAlign: 'center', lineHeight: 21 },
  btn: { alignSelf: 'stretch', height: 54, borderRadius: 16, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  btnGhost: { backgroundColor: C.surface, borderWidth: 2, borderColor: C.line },
  btnText: { fontFamily: F.display, fontSize: 17, color: '#fff', textAlign: 'center' },
  bottomSheetScroll: { backgroundColor: C.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  warn: { alignSelf: 'stretch', backgroundColor: '#FBE7E5', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, gap: 2 },
  warnTitle: { fontFamily: F.bold, fontSize: 15, color: C.red, textAlign: 'center' },
  warnText: { fontFamily: F.body, fontSize: 14, color: C.ink, textAlign: 'center' },
  bottomSheet: { backgroundColor: C.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, paddingBottom: 32, alignItems: 'center', gap: 10 },
  addCard: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.surface, borderWidth: 2, borderStyle: 'dashed', borderColor: '#9FB7C2', borderRadius: 20, paddingVertical: 9, paddingLeft: 14, paddingRight: 12, marginTop: 10 },
  addTitle: { flex: 1, fontFamily: F.display, fontSize: 21, color: C.ink, lineHeight: 25 },
  addPlus: { width: 50, height: 50, borderRadius: 25, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  addPlusText: { fontFamily: F.bold, fontSize: 36, lineHeight: 40, color: '#fff', marginTop: -3 },
  addSub: { fontFamily: F.body, fontSize: 13, color: C.muted, marginTop: 2 },
  addBtn: { alignSelf: 'flex-start', backgroundColor: C.green, borderRadius: 12, paddingVertical: 7, paddingHorizontal: 14, marginTop: 8 },
  addBtnText: { fontFamily: F.display, fontSize: 15, color: '#fff' },
  chCard: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 14, marginTop: 10 },
  chRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chKicker: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.8, color: C.muted },
  chBig: { fontFamily: F.display, fontSize: 32, color: C.ink, lineHeight: 38 },
  chOf: { fontFamily: F.semi, fontSize: 16, color: C.muted },
  chSub: { fontFamily: F.body, fontSize: 13, color: C.muted, lineHeight: 18 },
  segRow: { flexDirection: 'row', gap: 4 },
  seg: { flex: 1, height: 12, borderRadius: 6, backgroundColor: '#E2E9EC' },
  segDone: { backgroundColor: C.green },
  segNow: { backgroundColor: C.surface, borderWidth: 2, borderColor: C.green },
  segLbl: { flex: 1, textAlign: 'center', fontFamily: F.bold, fontSize: 10, color: C.muted, marginTop: 3 },
  longBar: { height: 14, borderRadius: 7, backgroundColor: '#E2E9EC', overflow: 'hidden' },
  longFill: { height: '100%', backgroundColor: C.green, borderRadius: 7 },
  celWrap: { flex: 1, alignItems: 'center', paddingHorizontal: 22 },
  celKicker: { fontFamily: F.bold, fontSize: 13, letterSpacing: 2.4, color: 'rgba(255,255,255,0.85)', marginTop: -6 },
  celTitle: { fontFamily: F.display, fontSize: 40, color: '#fff', textAlign: 'center', marginBottom: 6 },
  celText: { fontFamily: F.semi, fontSize: 15, color: '#fff', textAlign: 'center', marginTop: 4, lineHeight: 21 },
  celPill: { marginTop: 10, backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', borderRadius: 999, paddingVertical: 5, paddingHorizontal: 14 },
  celPillText: { fontFamily: F.bold, fontSize: 13.5, color: '#fff' },
  celBtn: { alignSelf: 'stretch', height: 54, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  celBtn2: { alignSelf: 'stretch', height: 54, borderRadius: 16, borderWidth: 2, borderColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  celBtnText: { fontFamily: F.display, fontSize: 18, color: C.ink },
  shelf: { flexDirection: 'row', gap: 10, justifyContent: 'center', alignItems: 'flex-end', marginBottom: 8 },
  moreBtn: { borderTopWidth: 1, borderTopColor: C.line, marginTop: 8, paddingTop: 10, alignItems: 'center' },
  moreText: { fontFamily: F.bold, fontSize: 14, color: C.green },
  shelfItem: { alignItems: 'center' },
  shelfCount: { position: 'absolute', top: 0, right: -12, backgroundColor: C.ink, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 },
  shelfCountText: { fontFamily: F.bold, fontSize: 11, color: '#fff' },
  shelfActive: { position: 'absolute', bottom: 2, alignSelf: 'center', backgroundColor: C.green, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
  shelfActiveText: { fontFamily: F.bold, fontSize: 9.5, color: '#fff', letterSpacing: 0.5 },
  shelfName: { fontFamily: F.semi, fontSize: 12, color: C.muted, marginTop: 2 },
  note: { alignSelf: 'stretch', backgroundColor: '#E5F3EA', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  noteText: { fontFamily: F.semi, fontSize: 14, color: '#14653A', textAlign: 'center' },
  chartNote: { fontFamily: F.semi, fontSize: 13, color: C.muted, marginTop: 4 },
});
