import { useEffect, useRef, useState } from 'react';
import { useApp } from './store.jsx';
import { logoURL } from './lib.js';

const Svg = ({ children, size = 26, sw = 1.9 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;

// The first screen a visitor sees: on every visit until they sign in, and again after sign-out.
export default function Entrance() {
  const { tr, lang, setLang, me, data, settings, goTab, openAuth } = useApp();
  // Visitors see this on every visit until they sign in, and again after every sign-out.
  // A link to a specific lot skips it. While the account check is loading we only paint the background (no flash for signed-in users).
  const [state, setState] = useState(() => (window.location.hash && window.location.hash.length > 1 ? 'gone' : 'on'));
  const had = useRef(false);
  const leave = (then) => {
    setState('out');
    setTimeout(() => { setState('gone'); if (then) then(); }, 240);
  };
  useEffect(() => {
    if (!data.loaded) return;
    if (me) { had.current = true; setState('gone'); } else if (had.current) { had.current = false; setState('on'); window.scrollTo(0, 0); }
  }, [me, data.loaded]);
  useEffect(() => {
    if (state !== 'on') return undefined;
    const k = (e) => { if (e.key === 'Escape') leave(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [state]);
  if (state === 'gone') return null;
  if (!data.loaded) return <div className="e-pg" aria-hidden="true" />;
  const words = tr('ent_words').split('|'), cats = tr('ent_cats').split('|'), etb = tr('ent_etb');
  const loop = [...words, words[0]], strip = [...cats, ...cats];
  const logo = settings.logo ? logoURL('site', settings.logo) : '/logo.png';
  return (
    <div className={'e-pg' + (state === 'out' ? ' e-out' : '')} role="region" aria-label="Chereta">
      <div className="e-dots" />
      <div className="e-nav">
        <img src={logo} alt={settings.brandName || 'Chereta'} />
        <div className="e-r">
          <button type="button" className="e-nl e-hide" onClick={() => leave()}>{tr('ent_nav')}</button>
          <button type="button" className="e-nl" onClick={() => setLang(lang === 'am' ? 'en' : 'am')} aria-label="Language">{tr('ent_lang')}</button>
          <button type="button" className="e-nl e-hide" onClick={() => leave(() => openAuth('in'))}>{tr('m_in')}</button>
          <button type="button" className="e-nb" onClick={() => leave(() => openAuth('reg'))}>{tr('m_reg')}</button>
        </div>
      </div>

      <section className="e-hero">
        <div>
          <div className="e-tag"><span className="e-live" />{tr('ent_tag')}</div>
          <h1>
            {tr('ent_lead')}
            <span className="e-rot"><ul key={lang}>{loop.map((w, i) => <li key={i}>{w}</li>)}</ul></span>
          </h1>
          <p className="e-sub">{tr('ent_sub')}</p>
          <div className="e-cta">
            <button type="button" className="e-b1" onClick={() => leave()}>{tr('ent_go')}</button>
            <button type="button" className="e-b2" onClick={() => leave(() => openAuth('in'))}>{tr('m_in')}</button>
          </div>
          <div className="e-trust"><span><i />{tr('ent_t1')}</span><span><i />{tr('ent_t2')}</span><span><i />{tr('ent_t3')}</span></div>
        </div>

        <div className="e-scr" aria-hidden="true">
          <div className="e-win">
            <div className="e-wh"><span>{tr('ent_win')} <small>· {tr('ent_sample')}</small></span><span className="e-chip"><span className="e-live" />{tr('ent_live')}</span></div>
            <div className="e-wb">
              <div className="e-lot">
                <div><h4>{tr('ent_lot')}</h4><p>{tr('ent_lot_s')}</p></div>
                <div className="e-pr"><ul>{['120,000', '125,000', '135,000', '140,000', '150,000'].map((n) => <li key={n}>{etb} {n}</li>)}</ul></div>
              </div>
              <div className="e-chart">
                <svg viewBox="0 0 400 150" preserveAspectRatio="none">
                  <path className="e-ar" d="M0 130 L50 118 L95 122 L140 96 L190 100 L240 70 L285 78 L330 44 L400 22 L400 150 L0 150 Z" />
                  <path className="e-ln" d="M0 130 L50 118 L95 122 L140 96 L190 100 L240 70 L285 78 L330 44 L400 22" />
                </svg>
              </div>
              <div className="e-bids">
                <div className="e-bid"><span>{tr('ent_bidder')} 07</span><b>+ 5,000</b></div>
                <div className="e-bid"><span>{tr('ent_bidder')} 14</span><b>+ 10,000</b></div>
                <div className="e-bid"><span>{tr('ent_bidder')} 03</span><b>+ 5,000</b></div>
              </div>
            </div>
          </div>
          <div className="e-fl e-f1"><span className="e-ic e-ig"><Svg size={16} sw={3}><path d="M5 12l5 5 9-10" /></Svg></span>{tr('ent_won')}</div>
          <div className="e-fl e-f2"><span className="e-ic e-ib"><Svg size={16} sw={2.4}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></Svg></span>{tr('ent_sealed')}</div>
          <div className="e-note">{tr('ent_note')}</div>
        </div>
      </section>

      <div className="e-strip" aria-hidden="true"><div className="e-track">{strip.map((c, i) => <span key={i}>{c}</span>)}</div></div>

      <section className="e-sec">
        <div className="e-k">{tr('ent_k')}</div>
        <h2>{tr('ent_h2')}</h2>
        <div className="e-cards">
          <div className="e-card"><div className="e-ci"><Svg><rect x="4" y="10" width="16" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></Svg></div><h3>{tr('ent_c1')}</h3><p>{tr('ent_c1p')}</p></div>
          <div className="e-card"><div className="e-ci"><Svg><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></Svg></div><h3>{tr('ent_c2')}</h3><p>{tr('ent_c2p')}</p></div>
          <div className="e-card"><div className="e-ci"><Svg><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M9 12l2 2 4-4" /></Svg></div><h3>{tr('ent_c3')}</h3><p>{tr('ent_c3p')}</p></div>
        </div>
        <div className="e-final">
          <h2>{tr('ent_ready')}</h2>
          <div className="e-cta">
            <button type="button" className="e-b1" onClick={() => leave(() => openAuth('reg'))}>{tr('ent_create')}</button>
            <button type="button" className="e-b2" onClick={() => leave(() => goTab('browse'))}>{tr('ent_browse')}</button>
          </div>
        </div>
      </section>
      <div className="e-foot">Chereta · {tr('ent_foot')}</div>
    </div>
  );
}
