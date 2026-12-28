'use client';
import { useEffect, useRef, useState } from 'react';
import { useApp } from './app';
import { curve, phase, fmtUsd, fmtPrice } from '@/lib/curve';
import { candles, entry } from '@/lib/stats';
const STEPS = [['1s', 1, '1 second'], ['15s', 15, '15 seconds'], ['1m', 60, '1 minute'], ['5m', 300, '5 minutes'], ['10m', 600, '10 minutes']];
const C = { up: '#2EBD85', down: '#F0554D', bond: '#F4C430', text: '#A2A5AA', grid: '#212225', line: '#F2F1EA' };
const hm = (t, s) => new Date(t * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', ...(s && { second: '2-digit' }), hour12: false });
const big = x => x >= 1e6 ? (x / 1e6).toFixed(2) + 'M' : x >= 1e3 ? (x / 1e3).toFixed(2) + 'K' : x.toFixed(1);
export default function Chart({ c, trades, mine }) {
  const { usd } = useApp(), box = useRef(), R = useRef({}), [ready, setReady] = useState(0), [step, setStep] = useState(2), [kind, setKind] = useState('candles'), [unit, setUnit] = useState('usd'), [mode, setMode] = useState('mc'), [bond, setBond] = useState(false), [auto, setAuto] = useState(true), [leg, setLeg] = useState(null);
  const rate = unit === 'usd' && usd ? usd : 1, dollars = rate !== 1, secs = STEPS[step][1], k = curve(c.target), ph = phase(c), top = k.cap(c.target) * rate, over = ph !== 'open';
  const show = v => v < 0 ? '' : mode === 'price' ? fmtPrice(v / 1e9) : big(v); R.current.show = show; R.current.top = bond || secs === 600 ? top : 0;
  // the chart itself
  useEffect(() => {
    let dead = false, chart; const S = R.current;
    import('lightweight-charts').then(L => {
      if (dead) return; S.L = L; const phone = matchMedia('(max-width: 760px)').matches;
      chart = S.chart = L.createChart(box.current, { autoSize: true, layout: { background: { color: 'transparent' }, textColor: C.text, fontFamily: '"Overpass Variable", system-ui, sans-serif', fontSize: 12, attributionLogo: true }, grid: { vertLines: { color: C.grid }, horzLines: { color: C.grid } }, crosshair: { mode: L.CrosshairMode.Normal, vertLine: { color: '#777A80', labelBackgroundColor: '#3A3C41' }, horzLine: { color: '#777A80', labelBackgroundColor: '#3A3C41' } }, rightPriceScale: { borderColor: '#303236', scaleMargins: { top: .12, bottom: .22 } }, timeScale: { borderColor: '#303236', timeVisible: true, rightOffset: 5, barSpacing: 9, minBarSpacing: 1.5, maxBarSpacing: phone ? 22 : 34, tickMarkFormatter: (t, type) => type < 3 ? new Date(t * 1000).toLocaleDateString([], { day: 'numeric', month: 'short' }) : hm(t, type === 4) }, localization: { timeFormatter: t => hm(t, true) }, handleScroll: { vertTouchDrag: false } });
      S.vol = chart.addSeries(L.HistogramSeries, { priceScaleId: '', priceFormat: { type: 'custom', formatter: v => v.toFixed(2) }, lastValueVisible: false, priceLineVisible: false }); S.vol.priceScale().applyOptions({ scaleMargins: { top: .84, bottom: 0 } });
      chart.subscribeCrosshairMove(p => { const b = p.time && S.main ? p.seriesData.get(S.main) : null; setLeg(b ? { ...S.byTime?.get(p.time) } : null); });
      setReady(x => x + 1);
    });
    return () => { dead = true; chart?.remove(); R.current = {}; };
  }, []);
  // candles or line
  useEffect(() => {
    const S = R.current; if (!S.chart) return; if (S.main) S.chart.removeSeries(S.main);
    const common = { priceFormat: { type: 'custom', minMove: .01, formatter: v => R.current.show(v) }, autoscaleInfoProvider: base => { const r = base(), t = R.current.top; if (r?.priceRange) { const q = r.priceRange, mid = (q.maxValue + q.minValue) / 2; if (t) q.maxValue = Math.max(q.maxValue, t * 1.03); if (q.maxValue - q.minValue < mid * .06) { q.maxValue = mid * 1.05; q.minValue = mid * .97; } } return r; } };
    S.main = kind === 'candles' ? S.chart.addSeries(S.L.CandlestickSeries, { upColor: C.up, downColor: C.down, wickUpColor: C.up, wickDownColor: C.down, borderVisible: false, ...common }) : S.chart.addSeries(S.L.AreaSeries, { lineColor: C.line, lineWidth: 2, topColor: 'rgba(242,241,234,.16)', bottomColor: 'rgba(242,241,234,0)', ...common });
    S.marks = S.L.createSeriesMarkers(S.main, []); S.key = null; S.bondLine = S.entryLine = null; setReady(x => x + 1);
  }, [kind, ready > 0]); // eslint-disable-line
  // data: only the newest candle is touched while trading goes on
  const last = trades.at(-1), clock = over ? 0 : Math.floor(Date.now() / 1000 / secs);
  useEffect(() => {
    const S = R.current; if (!S.main) return; const end = over ? c.completed || last?.t : Date.now() / 1000, bars = candles(c, trades, secs, end), key = [c.id, c.created, secs, rate, kind].join('|');
    const m = b => kind === 'candles' ? { time: b.time, open: b.open * rate, high: b.high * rate, low: b.low * rate, close: b.close * rate } : { time: b.time, value: b.close * rate }, v = b => ({ time: b.time, value: b.vol, color: b.up * 2 >= b.vol ? 'rgba(46,189,133,.4)' : 'rgba(240,85,77,.4)' });
    S.byTime = new Map(bars.map(b => [b.time, b])); S.bars = bars;
    if (S.key === key && bars.length >= S.n) for (let i = S.n - 1; i < bars.length; i++) { S.main.update(m(bars[i])); S.vol.update(v(bars[i])); }
    else { const fresh = S.key?.split('|').slice(0, 3).join() !== key.split('|').slice(0, 3).join(), ts = S.chart.timeScale(), keep = fresh ? null : ts.getVisibleLogicalRange(); S.main.setData(bars.map(m)); S.vol.setData(bars.map(v)); S.chart.timeScale().applyOptions({ secondsVisible: secs < 60 });
      if (keep) ts.setVisibleLogicalRange(keep); else { const w = box.current.clientWidth - 70, room = w / (secs < 60 ? 9 : 11); if (bars.length < room) ts.fitContent(); else { ts.applyOptions({ barSpacing: secs < 60 ? 9 : 11 }); ts.scrollToRealTime(); } } }
    S.key = key; S.n = bars.length;
    const marks = trades.filter(mine).map(t => ({ time: S.byTime.has(Math.floor(t.t / secs) * secs) ? Math.floor(t.t / secs) * secs : bars.at(-1).time, position: t.buy ? 'belowBar' : 'aboveBar', color: t.buy ? C.up : C.down, shape: t.buy ? 'arrowUp' : 'arrowDown', text: t.buy ? 'You bought' : 'You sold' }));
    const mk = marks.length + key; if (S.mk !== mk) { S.marks.setMarkers(marks); S.mk = mk; }
  }, [ready, c.id, c.created, trades.length, last?.t, secs, rate, kind, clock, over]); // eslint-disable-line
  // lines: where it bonds, and what you paid
  const paid = entry(trades, mine);
  useEffect(() => { const S = R.current; if (!S.main) return; const D = S.L.LineStyle.Dashed;
    S.bondLine && S.main.removePriceLine(S.bondLine); S.bondLine = S.main.createPriceLine({ price: top, color: C.bond, lineWidth: 1, lineStyle: D, axisLabelVisible: true, axisLabelTextColor: '#111', title: 'Bonds here' });
    S.entryLine && S.main.removePriceLine(S.entryLine); S.entryLine = paid ? S.main.createPriceLine({ price: paid * rate, color: '#D9A866', lineWidth: 1, lineStyle: D, axisLabelVisible: true, axisLabelTextColor: '#111', title: 'You paid' }) : null;
  }, [ready, top, paid, rate, kind]);
  useEffect(() => { const s = R.current.chart?.priceScale('right'); if (!s) return; if (auto) s.applyOptions({ autoScale: true }); else s.applyOptions({ autoScale: false }); }, [auto, bond, secs, ready]);
  useEffect(() => { R.current.main?.applyOptions({}); R.current.chart?.applyOptions({ localization: { timeFormatter: t => hm(t, true) } }); }, [mode]);
  const b = leg ?? R.current.bars?.at(-1), up = b && b.close >= b.open, sign = dollars ? '$' : '';
  const Seg = ({ label, opts, v, set }) => <div className="seg" role="group" aria-label={label}>{opts.map(([id, t, l]) => <button key={id} aria-pressed={v === id} aria-label={l} title={l} onClick={() => set(id)}>{t}</button>)}</div>;
  return <figure className="chart" aria-label={`Market cap chart of ${c.symbol}`}>
    <div className="tools"><Seg label="Candle size" v={step} set={setStep} opts={STEPS.map((s, i) => [i, s[0], s[2] + ' per candle'])} /><Seg label="Chart style" v={kind} set={setKind} opts={[['candles', 'Candles'], ['line', 'Line']]} /><Seg label="Value" v={mode} set={setMode} opts={[['mc', 'MC', 'Market cap'], ['price', 'Price', 'Price per token']]} />{usd && <Seg label="Currency" v={unit} set={setUnit} opts={[['usd', 'USD'], ['sol', 'SOL']]} />}
      <button className="tog" aria-pressed={bond} onClick={() => { setBond(!bond); setAuto(true); }}>Bond line</button><button className="tog" aria-pressed={auto} title="Fit the chart to the price" onClick={() => { setAuto(!auto); if (!auto) R.current.chart?.timeScale().scrollToRealTime(); }}>Auto</button></div>
    <div className="plot"><div ref={box} className="lw" />{b && <p className={'legend num ' + (up ? 'up' : 'down')}>{['Open', 'High', 'Low', 'Close'].map((n, i) => <span key={n}><i>{n[0]}</i>{sign}{show(b[n.toLowerCase()] * rate)}</span>)}<span><i>Vol</i>{(b.vol ?? 0).toFixed(1)} SOL</span></p>}</div></figure>;
}
