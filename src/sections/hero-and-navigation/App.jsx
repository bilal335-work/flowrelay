"use client";
import React,{useState,useEffect,useRef} from 'react';
import { Logo } from '@/components/Logo';
import { launchFlowRelayDemo, useViewportVideo } from '../useInView';
import menus from './menu.json';

const command='curl -X POST http://localhost:3000/api/ingest/order-desk -H "Content-Type: application/json" -d \'{"event":"order.placed","priority":"rush"}\'';
const counts=[[4,4,3,3],[4,4,3,5],[5,5,2,4],[4,2,3]];

function CTA({demo=false,small=false,onDemo,busy=false}){
  if(demo){
    return (
      <button
        type="button"
        className={`cta demo ${small?'small':''}`}
        disabled={busy}
        onClick={onDemo}
      >
        {busy?'Opening...':'Open live demo'}
        {!small&&<span className="arrow"><i>→</i><i>→</i></span>}
      </button>
    );
  }
  return (
    <a className={`cta ${small?'small':''}`} href="/login">
      {small?'Open console':'Sign in'}
      {!small&&<span className="arrow"><i>→</i><i>→</i></span>}
    </a>
  );
}

export default function App(){
 const [active,setActive]=useState(null),[search,setSearch]=useState(false),[query,setQuery]=useState(''),[mode,setMode]=useState('Search'),[tab,setTab]=useState('All'),[cli,setCli]=useState(false),[copied,setCopied]=useState(false),[brand,setBrand]=useState(false),[mobile,setMobile]=useState(false),[busy,setBusy]=useState(false);
 const timer=useRef(); const input=useRef(); const videoRef=useRef(null);
 useViewportVideo(videoRef, { immediate: true });

 useEffect(()=>{const key=e=>{if(e.key==='Escape'){setSearch(false);setActive(null);setBrand(false);setMobile(false)}if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setSearch(s=>!s)}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[]);
 useEffect(()=>{if(search)input.current?.focus()},[search]);

 const handleDemo=async()=>{setBusy(true);await launchFlowRelayDemo('/dashboard');setBusy(false)};
 const open=k=>{clearTimeout(timer.current);setActive(k);setBrand(false)};const leave=()=>{timer.current=setTimeout(()=>setActive(null),130)};
 const copy=async()=>{try{await navigator.clipboard.writeText(command)}catch{}setCopied(true);setTimeout(()=>setCopied(false),2000)};
 const panel=menus.find(m=>m.key===active);let offset=0;
 const results=menus.flatMap(m=>m.links).filter(l=>l.title&&l.title.toLowerCase().includes(query.toLowerCase()));

 return <main id="hero" onClick={()=>{if(brand)setBrand(false)}}>
 <video ref={videoRef} className="hero-video" src="https://assets.21st.dev/42nd/studio/99e4bb6b8c22e93759e3ab563cc77e964d6cda7a652a6923bbc831aa33293621/assets/hero.mp4" poster="https://assets.21st.dev/42nd/studio/99e4bb6b8c22e93759e3ab563cc77e964d6cda7a652a6923bbc831aa33293621/assets/poster.avif" muted loop playsInline preload="metadata" aria-label="Animated clay webhook relay contraption on green hills"/>
 <header onMouseLeave={leave}>
 <nav onMouseEnter={()=>clearTimeout(timer.current)}>
 <a className="brand" href="/" onContextMenu={e=>{e.preventDefault();setBrand(!brand)}}><Logo size={24}/><span>FlowRelay</span></a>
 <div className="navlinks">{menus.map(m=><button key={m.key} onMouseEnter={()=>open(m.key)} onFocus={()=>open(m.key)} onClick={()=>setActive(active===m.key?null:m.key)} aria-expanded={active===m.key} className={active===m.key?'active':''}>{m.key[0].toUpperCase()+m.key.slice(1)}</button>)}<a href="#demo" onMouseEnter={()=>setActive(null)}>Live demo</a></div>
 <div className="nav-actions"><button className="search-button" onClick={()=>{setSearch(true);setActive(null)}} aria-label="Search"><kbd>⌘</kbd><kbd>K</kbd><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></svg></button><a className="login" href="/login">Log in</a><CTA demo small onDemo={handleDemo} busy={busy}/><CTA small/><button className="hamburger" onClick={()=>setMobile(!mobile)} aria-label="Toggle menu">{mobile?'×':'☰'}</button></div>
 </nav>
 {brand&&<div className="brand-popover"><button onClick={async e=>{e.stopPropagation();await copy()}}>{copied?'Copied!':'Copy sample curl command'}</button><a href="/dashboard">Open console dashboard</a><a href="/login">Go to sign in</a></div>}
 {panel&&<div className={`mega ${active}`} onMouseEnter={()=>clearTimeout(timer.current)}><div className="mega-links">{counts[menus.indexOf(panel)].map((count,i)=>{let links=panel.links.slice(offset,offset+count);offset+=count;return <div className="menu-column" key={i}><h3>{panel.groups[i]}</h3>{links.map(l=><a href={l.url} key={l.title} onClick={()=>setActive(null)}><span className="menu-icon"><img src={l.img} alt="" loading="lazy"/></span><span>{l.title}</span></a>)}</div>})}</div><a className="menu-ad" href={panel.links.at(-1).url} onClick={()=>setActive(null)}>{active==='workflows'?<video src="https://assets.21st.dev/42nd/studio/99e4bb6b8c22e93759e3ab563cc77e964d6cda7a652a6923bbc831aa33293621/assets/menu-video.webm" autoPlay muted loop playsInline/>:<img src={panel.links.at(-1).img} alt="" loading="lazy"/>}<div><h3>{panel.ad.label}</h3><p>{panel.ad.title}</p></div></a></div>}
 {mobile&&<div className="mobile-menu">{menus.map(m=><button key={m.key} onClick={()=>open(m.key)}>{m.key}</button>)}<a href="#demo" onClick={()=>setMobile(false)}>Live demo</a><a href="/login">Log in</a></div>}
 </header>
 <div className="hero-content"><h1>Catch every hook,<br/>replay what fails</h1><div className="hero-right"><p>Self-hosted webhook relay with HMAC checks, JSON filtering, retries, and dead letters.</p><div className="hero-buttons"><CTA demo onDemo={handleDemo} busy={busy}/><CTA/></div><div className="cli" onMouseEnter={()=>setCli(true)} onMouseLeave={()=>setCli(false)}><button className="cli-trigger" onClick={copy} onFocus={()=>setCli(true)}>or test directly with <span><img src="https://assets.21st.dev/42nd/studio/99e4bb6b8c22e93759e3ab563cc77e964d6cda7a652a6923bbc831aa33293621/assets/agent0.svg" alt="cURL"/><img src="https://assets.21st.dev/42nd/studio/99e4bb6b8c22e93759e3ab563cc77e964d6cda7a652a6923bbc831aa33293621/assets/agent1.svg" alt="HTTP"/><img src="https://assets.21st.dev/42nd/studio/99e4bb6b8c22e93759e3ab563cc77e964d6cda7a652a6923bbc831aa33293621/assets/agent2.svg" alt="Terminal"/></span></button><div className={`tooltip ${cli?'visible':''}`}><div className="tooltip-top"><b>Paste in your terminal</b><button onClick={copy}>{copied?'Copied ✓':'Copy ▢'}</button></div><div className="tooltip-body">curl -X POST <span>/api/ingest/order-desk</span> -H &quot;Content-Type: application/json&quot; -d &apos;&#123;&quot;event&quot;:&quot;order.placed&quot;,&quot;priority&quot;:&quot;rush&quot;&#125;&apos;</div></div></div></div></div>
 {search&&<div className="search-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setSearch(false)}}><div className="search-dialog" role="dialog" aria-label="Search FlowRelay"><div className="search-top"><span>⌕</span><input ref={input} role="combobox" aria-expanded="true" placeholder="Search routes, rules, retries, dead letters..." value={query} onChange={e=>setQuery(e.target.value)}/><div>{['Search','Demo'].map(m=><button key={m} className={mode===m?'selected':''} onClick={()=>{if(m==='Demo'){handleDemo()}else setMode(m)}}>{m==='Search'?'⌕':'→'} {m}</button>)}</div></div><a className="ask" href="/test-sender"><Logo size={20}/>Open <strong>Test sender {query}</strong><small>Launch simulator　↵</small></a>{query&&<><div className="search-tabs">{['All','Console','Docs'].map(t=><button key={t} className={tab===t?'selected':''} onClick={()=>setTab(t)}>{t} ({t==='Docs'?0:results.length})</button>)}</div><div className="search-results">{tab!=='Docs'&&results.map((l,i)=><a key={l.url+i} href={l.url} onClick={()=>setSearch(false)}><small>FlowRelay</small><p>→　{l.title}</p><small>Jump to {l.title}</small></a>)}{(!results.length||tab==='Docs')&&<p>No matching routes. Try &quot;HMAC&quot;, &quot;Dead letters&quot;, or &quot;SSRF&quot;.</p>}</div><div className="powered">FlowRelay quick jump</div></>}</div></div>}
 </main>
}
