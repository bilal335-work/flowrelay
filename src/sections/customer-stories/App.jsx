"use client";
import React,{useRef,useState,useEffect} from 'react';
import { launchFlowRelayDemo } from '../useInView';

function Icon({name}) {return <svg viewBox="0 0 24 24" aria-hidden="true">{name==='play'?<path d="M6 4.8Q6 3 7.6 4L19 11Q20.5 12 19 13L7.6 20Q6 21 6 19.2Z"/>:null}</svg>}

function DemoLauncherCard({dragged}) {
 const openDemo=()=>{if(dragged.current)return; launchFlowRelayDemo('/dashboard')};

 return <div className="player">
  <div className="poster" onClick={openDemo}>
   <img className="poster-image" src="/screenshots/dashboard.png" alt="FlowRelay live dashboard console"/>
   <div className="poster-shade"/>
   <button type="button" className="poster-play" aria-label="Launch Northfield Millwork live demo"><Icon name="play"/></button>
   <div className="case-content" style={{pointerEvents:'none'}}>
    <div className="story-caption">
     <p>Launch the interactive Northfield Millwork demo workspace</p>
     <span className="read"><span className="underline">Open live console</span><span className="arrow"><span>→</span><span>→</span></span></span>
    </div>
   </div>
  </div>
 </div>
}

const slides=[
 {image:'/screenshots/event-inspector.png',title:'Inspect raw payloads, HMAC status, and delivery attempts',href:'/events',type:'hex'},
 null,
 {image:'/screenshots/endpoint-settings.png',title:'Configure filter rules, field mappings, and signing secrets',href:'/endpoints',type:'verkada'}
];

export default function App(){
 const slider=useRef(),drag=useRef(null),dragged=useRef(false),offset=useRef(0),activeRef=useRef(1),frame=useRef(),[active,setActive]=useState(1),[dx,setDx]=useState(0),[dragging,setDragging]=useState(false),[size,setSize]=useState({w:947.2,h:533}),[animating,setAnimating]=useState(false);

 useEffect(()=>{if(!slider.current)return;const r=new ResizeObserver(()=>{if(!slider.current)return;const w=slider.current.clientWidth*(window.innerWidth<=479?.9:.8);setSize({w,h:Math.round(w*9/16)})});r.observe(slider.current);return()=>r.disconnect()},[]);
 const settle=(shift,start)=>{cancelAnimationFrame(frame.current);const next=(activeRef.current-shift%3+3)%3;activeRef.current=next;setActive(next);offset.current=start-shift*(size.w+8);const initial=offset.current,t=performance.now();setAnimating(true);function tick(now){const p=Math.min(1,(now-t)/550);offset.current=initial*Math.pow(1-p,4);setDx(offset.current);if(p<1)frame.current=requestAnimationFrame(tick);else setAnimating(false)}frame.current=requestAnimationFrame(tick)};
 useEffect(()=>{let total=0,reset,locked=false;const el=slider.current;if(!el)return;const wheel=e=>{if(Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;e.preventDefault();if(locked)return;total+=e.deltaX;clearTimeout(reset);reset=setTimeout(()=>total=0,200);if(Math.abs(total)>=40){settle(total>0?-1:1,offset.current);total=0;locked=true;setTimeout(()=>locked=false,550)}};el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel)},[size]);

 const down=e=>{if(e.target.closest('button,input,.controls'))return;cancelAnimationFrame(frame.current);dragged.current=false;drag.current={x:e.clientX,last:e.clientX,t:performance.now(),v:0,base:offset.current};};
 const move=e=>{const d=drag.current;if(!d)return;const delta=e.clientX-d.x;if(Math.abs(delta)>3){dragged.current=true;setDragging(true);e.currentTarget.setPointerCapture(e.pointerId)}let now=performance.now();d.v=d.v*.5+(e.clientX-d.last)/Math.max(1,now-d.t)*1000*.5;d.last=e.clientX;d.t=now;offset.current=d.base+delta;setDx(offset.current)};
 const up=e=>{if(!drag.current)return;const d=drag.current;drag.current=null;setDragging(false);if(dragged.current){let p=(offset.current+d.v*.15)/(size.w+8),shift=Math.abs(p)>=.2?(Math.round(p)||Math.sign(p)):0;settle(shift,offset.current);setTimeout(()=>dragged.current=false,100)}if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId)};

 return <main id="stories"><section className="customer-stories"><h1>Walk through every screen<br className="desktop-break"/> inside FlowRelay</h1><div ref={slider} className={`carousel ${dragging?'dragging':''}`} style={{height:size.h*1.03}} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
 {slides.map((s,i)=>{let rel=((i-active)%3+3)%3;if(rel>1)rel-=3;let pos=rel+dx/(size.w+8);while(pos>1.5)pos-=3;while(pos< -1.5)pos+=3;const x=pos*(size.w+8);let style={transition:dragging||animating?"none":undefined,width:size.w,height:size.h,zIndex:Math.round(100-Math.abs(pos)*10),transform:`translate(-50%,-50%) translateX(${x}px)`};return <article key={i} className={`slide ${s?'case-study':''}`} style={style}>
 {s?<a href={s.href} onDragStart={e=>e.preventDefault()} onClick={e=>{if(dragged.current)e.preventDefault()}} className={`case-content ${s.type}`}><img src={s.image} alt={s.title} draggable="false" loading="lazy"/><div className="card-shade"/><div className="story-caption"><p>{s.title}</p><span className="read"><span className="underline">Open screen</span><span className="arrow"><span>→</span><span>→</span></span></span></div></a>:<DemoLauncherCard dragged={dragged}/>}
 </article>})}
 </div></section></main>
}
