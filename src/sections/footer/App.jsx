"use client";
import {useRef} from 'react';
import { Logo } from '@/components/Logo';
import { launchFlowRelayDemo, useViewportVideo } from '../useInView';
import groups from './footer-data.json';

function Arrow(){return <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 12h16M13 5l7 7-7 7"/></svg>}
function Action({children,href,onClick,secondary}){
  if(onClick){
    return <button type="button" className={`btn ${secondary?'secondary':''}`} onClick={onClick}><span>{children}</span><span className="arrow-track"><span className="arrow"><Arrow/></span><span className="arrow"><Arrow/></span></span></button>;
  }
  return <a className={`btn ${secondary?'secondary':''}`} href={href}><span>{children}</span><span className="arrow-track"><span className="arrow"><Arrow/></span><span className="arrow"><Arrow/></span></span></a>;
}

export default function App(){
  const videoRef = useRef(null);
  useViewportVideo(videoRef);

  return <main id="footer"><footer className="section_footer">
<div className="footer-action_intro"><h2>Stop dropping webhooks when receivers fail</h2><p>Try the built-in Northfield Millwork demo workspace. No API keys required.</p><div className="actions"><Action onClick={()=>launchFlowRelayDemo('/dashboard')}>Open live demo</Action><Action secondary href="/login">Sign in</Action></div></div>
<div className="footer_stack"><div className="footer_spacer"/><div className="footer_video"><video ref={videoRef} src="https://assets.21st.dev/42nd/studio/b814f666d59af6d947fcfdce70cf77e83d90a4091893cf56f62b461ef2fa01f6/assets/footer.mp4" poster="https://assets.21st.dev/42nd/studio/b814f666d59af6d947fcfdce70cf77e83d90a4091893cf56f62b461ef2fa01f6/assets/footer.avif" muted loop playsInline preload="none" aria-label="Colorful clay landscape with rolling webhook packets"/></div>
<div className="footer_wrapper"><div className="footer_content"><div className="footer_grid">{groups.map(group=><div key={group.title} className={`footer-list-wrap group-${group.title.toLowerCase().replace(/\s+/g,'-')}`}><h3>{group.title}</h3><ul>{group.links.map(link=><li key={link.text}><a className="footer-link" href={link.href}>{link.text}</a></li>)}</ul></div>)}</div>
<div className="footer_credit-bar"><div className="footer_brand"><Logo size={26}/><span>FlowRelay</span></div><div className="footer_credit"><div>FlowRelay · Self-hosted webhook relay</div><div className="credit-art">Next.js App Router • Prisma • SQLite WAL</div></div><div className="social_list"><a className="social_link" href="/dashboard" aria-label="Open FlowRelay Dashboard"><svg className="social_icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg></a><a className="social_link" href="/events" aria-label="Open Event Inspector"><svg className="social_icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg></a><a className="social_link" href="/dead-letters" aria-label="Open Dead Letters"><svg className="social_icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M21 8v13H3V8"/><path d="M1 3h22v5H1z"/><path d="M10 12h4"/></svg></a><a className="social_link" href="/test-sender" aria-label="Open Test Sender"><svg className="social_icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg></a></div></div></div></div></div></footer></main>
}
