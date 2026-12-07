"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { geoNaturalEarth1, geoMercator, geoPath, geoContains } from "d3-geo";
import { feature } from "topojson-client";
import { zoom, zoomIdentity } from "d3-zoom";
import { select } from "d3-selection";
import { Badge, Empty, Icon, ago } from "./ui";

const WORLD_URL="https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";
const JAPAN_URL="https://cdn.jsdelivr.net/gh/dataofjapan/land@master/japan.geojson";
const cache={};
async function loadLand(mode){
  if(cache[mode])return cache[mode];
  const r=await fetch(mode==="japan"?JAPAN_URL:WORLD_URL);
  if(!r.ok)throw new Error("地図データを取得できませんでした");
  const j=await r.json();
  return cache[mode]=mode==="japan"?j:feature(j,j.objects.countries);
}
const W=900,H={japan:780,world:470};
const featName=(f,m)=>(m==="japan"?f.properties?.nam_ja||f.properties?.nam:f.properties?.name)||"";
const lerp=(a,b,t)=>Math.round(a+(b-a)*t);
const shade=t=>`rgb(${lerp(238,47,t)},${lerp(242,91,t)},${lerp(255,255,t)})`;

export function GeoPanel({rows,mode,onOpenUser}){
  const [land,setLand]=useState(null),[landErr,setLandErr]=useState(""),[sel,setSel]=useState(null),[zoomLevel,setZoomLevel]=useState(1);
  const svgRef=useRef(null),gRef=useRef(null),zoomRef=useRef(null),kRef=useRef(1);
  const [dot,setDot]=useState(true),[size,setSize]=useState(6);

  useEffect(()=>{
    let off=false;
    setLand(null);setLandErr("");setSel(null);
    loadLand(mode).then(l=>!off&&setLand(l)).catch(e=>!off&&setLandErr(e.message));
    return()=>{off=true};
  },[mode]);

  useEffect(()=>{
    if(!svgRef.current||!gRef.current)return;
    const svg=select(svgRef.current);
    const z=zoom().scaleExtent([1,40])
      // スマホ: 拡大前の1本指ドラッグはページのスクロールに使う(2本指ピンチ/拡大後のドラッグで地図を操作)
      .filter(e=>{
        if(e.type==="touchstart"||e.type==="touchmove")return (e.touches?.length||0)>1||kRef.current>1;
        return !e.button&&(e.type==="wheel"?true:!e.ctrlKey);
      })
      .on("zoom",e=>{
        select(gRef.current).attr("transform",e.transform);
        kRef.current=e.transform.k;
        setZoomLevel(e.transform.k);
      });
    zoomRef.current=z;
    svg.call(z).on("dblclick.zoom",null);
    return()=>svg.on(".zoom",null);
  },[mode,land]);

  const data=useMemo(()=>{
    const list=mode==="japan"?rows.filter(r=>r.cc==="JP"):rows;
    const feats=land?.features||[],memo=new Map();
    const findFeat=(lon,lat)=>{
      const k=lon+","+lat;
      if(memo.has(k))return memo.get(k);
      let idx=-1;
      for(let i=0;i<feats.length;i++)if(geoContains(feats[i],[lon,lat])){idx=i;break}
      memo.set(k,idx);return idx;
    };
    const enriched=list.map(r=>{
      const idx=feats.length?findFeat(r.lon,r.lat):-1;
      const fallback=mode==="japan"?(r.region||r.city||"不明"):(r.country||"不明");
      return {...r,idx,label:idx>=0?featName(feats[idx],mode):fallback};
    });
    const byRegion=new Map(),byIdx=new Map(),pts=new Map();
    for(const r of enriched){
      const g=byRegion.get(r.label)||{label:r.label,n:0,users:new Map()};
      g.n+=r.n;
      const u=g.users.get(r.uid)||{uid:r.uid,username:r.username,n:0};
      u.n+=r.n;g.users.set(r.uid,u);byRegion.set(r.label,g);
      if(r.idx>=0)byIdx.set(r.idx,(byIdx.get(r.idx)||0)+r.n);
      const pk=r.lat+","+r.lon;
      const p=pts.get(pk)||{key:pk,lat:r.lat,lon:r.lon,n:0,label:r.label,city:r.city,users:new Map()};
      p.n+=r.n;
      const pu=p.users.get(r.uid)||{username:r.username,n:0};
      pu.n+=r.n;p.users.set(r.uid,pu);pts.set(pk,p);
    }
    return{enriched,regions:[...byRegion.values()].sort((a,b)=>b.n-a.n),byIdx,points:[...pts.values()],maxIdx:Math.max(1,...byIdx.values())};
  },[rows,mode,land]);

  const {path,projection}=useMemo(()=>{
    const h=H[mode];
    const proj=mode==="japan"
      ?geoMercator().fitExtent([[0,0],[W,h]],{type:"FeatureCollection",features:land?.features||[]})
      :geoNaturalEarth1().fitExtent([[10,10],[W-10,h-10]],{type:"Sphere"});
    return{projection:proj,path:geoPath(proj)};
  },[mode,land]);

  const maxPt=Math.max(1,...data.points.map(p=>p.n));
  const shownUsers=useMemo(()=>{
    const list=data.enriched.filter(r=>!sel||r.label===sel),m=new Map();
    for(const r of list){
      const e=m.get(r.uid)||{uid:r.uid,username:r.username,n:0,places:new Set(),last:r.last_seen};
      e.n+=r.n;e.places.add([r.label,r.city].filter(Boolean).join(" "));
      if(new Date(r.last_seen)>new Date(e.last))e.last=r.last_seen;
      m.set(r.uid,e);
    }
    return[...m.values()].sort((a,b)=>b.n-a.n).slice(0,100);
  },[data,sel]);

  const resetZoom=()=>svgRef.current&&zoomRef.current&&select(svgRef.current).call(zoomRef.current.transform,zoomIdentity);
  const REGIONS=[["全国",null],["北海道",[139.3,41.3,145.9,45.6]],["東北",[138.8,36.8,142.2,41.6]],["関東",[138.5,34.8,140.9,37.1]],["中部",[135.8,34.5,139.2,38.6]],["近畿",[134.0,33.4,136.9,35.8]],["中国・四国",[130.8,32.6,135.0,35.7]],["九州",[129.3,30.8,132.1,34.0]],["沖縄",[122.8,24.0,131.5,27.2]]];
  const jumpTo=box=>{
    if(!svgRef.current||!zoomRef.current)return;
    if(!box)return resetZoom();
    const a=projection([box[0],box[3]]),b=projection([box[2],box[1]]);if(!a||!b)return;
    const dx=Math.abs(b[0]-a[0])||1,dy=Math.abs(b[1]-a[1])||1,k=Math.max(1,Math.min(40,0.9*Math.min(W/dx,H[mode]/dy)));
    const cx=(a[0]+b[0])/2,cy=(a[1]+b[1])/2;
    select(svgRef.current).call(zoomRef.current.transform,zoomIdentity.translate(W/2-k*cx,H[mode]/2-k*cy).scale(k));
  };
  const changeZoom=factor=>svgRef.current&&zoomRef.current&&select(svgRef.current).call(zoomRef.current.scaleBy,factor);

  if(!rows.length)return <div className="card"><Empty icon="globe" text="位置情報つきのアクセスがまだありません(PostHogのGeoIPが有効か確認してください)"/></div>;

  const maxRegion=Math.max(1,...data.regions.map(r=>r.n));

  return <>
    {landErr&&<div className="notice warn"><Icon name="alert"/>地図の背景データを取得できなかったため、位置の点だけを表示しています({landErr})</div>}
    <div className="geo-grid">
      <div className="card" style={{padding:10,overflow:"hidden"}}>
        {mode==="japan"&&<div className="chips" style={{marginBottom:8}}>{REGIONS.map(([l,b])=><button key={l} className="chip-btn" onClick={()=>jumpTo(b)}>{l}</button>)}</div>}
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H[mode]}`} style={{width:"100%",height:"auto",display:"block",background:"#f4f7fd",borderRadius:10,cursor:"grab",touchAction:zoomLevel>1?"none":"pan-y"}}>
          <g ref={gRef}>
            {mode==="world"&&<path d={path({type:"Sphere"})} fill="#eef3fb" stroke="#dfe6f3"/>}
            {land?.features?.map((f,i)=>{
              const n=data.byIdx.get(i)||0,label=featName(f,mode);
              return <path key={i} d={path(f)} fill={n?shade(Math.sqrt(n/data.maxIdx)):"#ffffff"} stroke="#cfd6e4" strokeWidth={0.6} vectorEffect="non-scaling-stroke" style={{cursor:n?"pointer":"default"}} onClick={()=>n&&setSel(sel===label?null:label)}>
                <title>{label}{n?`: ${n}アクセス`:""}</title>
              </path>;
            })}
            {dot&&data.points.map(p=>{
              const xy=projection([p.lon,p.lat]);if(!xy)return null;
              const r=size*(0.4+Math.sqrt(p.n/maxPt)*0.8)/Math.pow(zoomLevel,0.85); // ズームすると丸が小さくなり、細かい位置が見える
              const names=[...p.users.values()].map(u=>u.username||"匿名").slice(0,8).join(", ");
              return <g key={p.key}><circle cx={xy[0]} cy={xy[1]} r={r} fill="rgba(220,47,63,.5)" stroke="#fff" strokeWidth={1} vectorEffect="non-scaling-stroke" style={{cursor:"pointer"}} onClick={()=>setSel(sel===p.label?null:p.label)}>
                <title>{[p.label,p.city].filter(Boolean).join(" / ")} — {p.n}アクセス / {p.users.size}人{"\n"}{names}</title>
              </circle>{zoomLevel>=3.5&&<text x={xy[0]+r+1.5/zoomLevel} y={xy[1]+3/zoomLevel} fontSize={11/zoomLevel} fill="#3b4250" style={{pointerEvents:"none"}}>{p.city||p.label}</text>}</g>;
            })}
          </g>
        </svg>
        <div className="row" style={{justifyContent:"space-between",alignItems:"center",padding:"10px 4px 4px",flexWrap:"wrap",gap:8}}>
          <div className="row" style={{gap:6,alignItems:"center"}}>
            <button className="btn sm" onClick={()=>changeZoom(1.4)} title="拡大"><Icon name="plus"/></button>
            <button className="btn sm" onClick={()=>changeZoom(1/1.4)} title="縮小"><Icon name="minus"/></button>
            <button className="btn sm" onClick={resetZoom}><Icon name="maximize"/>リセット</button>
            <span className="sub">{Math.round(zoomLevel*100)}%</span>
            <span className="sub" style={{marginLeft:8}}>丸</span>
            {[["小",4],["中",6],["大",10]].map(([l,v])=><button key={l} className={`chip-btn ${size===v?"on":""}`} style={{padding:"3px 10px"}} onClick={()=>setSize(v)}>{l}</button>)}
            <button className={`chip-btn ${dot?"on":""}`} style={{padding:"3px 10px"}} onClick={()=>setDot(!dot)}>{dot?"丸を隠す":"丸を表示"}</button>
          </div>
          {sel&&<button className="btn sm" onClick={()=>setSel(null)}>「{sel}」の絞り込みを解除</button>}
        </div>
        <div className="sub" style={{padding:"4px 6px",lineHeight:1.7}}>
          赤い丸=アクセス元の推定位置(大きいほど多い)/ 青の濃さ={mode==="japan"?"都道府県":"国"}ごとのアクセス数<br/>
          ホイール・2本指ピンチで拡大縮小、ドラッグで移動できます(スマホは拡大するか＋ボタンで操作)。
        </div>
      </div>
      <div className="card card-pad">
        <div className="card-head"><h2>{mode==="japan"?"都道府県ランキング":"国・地域ランキング"}</h2><Badge tone="blue">{data.regions.length}</Badge></div>
        <div className="bars" style={{maxHeight:470,overflowY:"auto"}}>
          {data.regions.slice(0,30).map(g=><div key={g.label} className="bar-row" style={{gridTemplateColumns:"92px 1fr 40px",cursor:"pointer",opacity:!sel||sel===g.label?1:0.45}} onClick={()=>setSel(sel===g.label?null:g.label)}>
            <span title={g.label} style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",fontWeight:sel===g.label?800:500}}>{g.label}</span>
            <div className="bar"><i style={{width:`${g.n/maxRegion*100}%`}}/></div>
            <span className="sub" style={{textAlign:"right"}} title={`${g.users.size}人`}>{g.n}</span>
          </div>)}
        </div>
      </div>
    </div>
    <div className="card card-pad">
      <div className="card-head">
        <div><h2>{sel?`「${sel}」のユーザー`:"ユーザー別のアクセス地域"}</h2><div className="sub">位置はIPからの推定で、市区町村レベルのおおよその場所です</div></div>
        <Badge tone="gray">{shownUsers.length}人</Badge>
      </div>
      <div className="table-wrap" style={{boxShadow:"none"}}>
        <table>
          <thead><tr><th>ユーザー</th><th>地域</th><th style={{textAlign:"right"}}>アクセス</th><th className="hide-sm">最終</th></tr></thead>
          <tbody>
            {shownUsers.map(u=><tr key={u.uid} className={u.username&&onOpenUser?"click":""} onClick={u.username&&onOpenUser?()=>onOpenUser(u.username):undefined}>
              <td><b>{u.username||"匿名(未ログイン)"}</b></td>
              <td>{[...u.places].slice(0,3).join("、")}{u.places.size>3?` ほか${u.places.size-3}`:""}</td>
              <td style={{textAlign:"right"}}>{u.n}</td>
              <td className="sub hide-sm">{ago(u.last)}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
    </div>
  </>;
}
