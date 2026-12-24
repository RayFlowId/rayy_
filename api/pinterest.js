// Pinterest public-content API proxy for Vercel. No login/cookie credentials are accepted.
const BASE='https://www.pinterest.com';
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';
const cacheSession={value:null,at:0};
async function session(){
  if(cacheSession.value && Date.now()-cacheSession.at<10*60e5) return cacheSession.value;
  const r=await fetch(BASE,{headers:{'user-agent':UA,accept:'text/html'},signal:AbortSignal.timeout(12000)});
  const raw=r.headers.getSetCookie?.()||[];
  const map={}; for(const c of raw){const i=c.indexOf('=');if(i>0)map[c.slice(0,i)]=c.slice(i+1).split(';')[0]}
  const s={cookie:Object.entries(map).map(([k,v])=>`${k}=${v}`).join('; '),csrf:map.csrftoken||''};
  cacheSession.value=s;cacheSession.at=Date.now();return s;
}
async function resource(path,source,data,handler){
  const s=await session();
  const params=new URLSearchParams({source_url:source,data:JSON.stringify({options:data,context:{}})});
  const r=await fetch(`${BASE}/resource/${path}/get/?${params}`,{headers:{
    'user-agent':UA,accept:'application/json, text/javascript, */*','x-requested-with':'XMLHttpRequest',
    'x-csrftoken':s.csrf,'x-pinterest-appstate':'active','x-pinterest-pws-handler':handler,
    referer:BASE+source,cookie:s.cookie
  },signal:AbortSignal.timeout(18000)});
  if(!r.ok)throw Error(`Pinterest merespons HTTP ${r.status}`);
  const j=await r.json(); if(j.resource_response?.error) throw Error('Pinterest menolak permintaan. Coba lagi nanti.');
  return j.resource_response?.data;
}
const pinId=v=>{const x=String(v||'').trim();if(/^[A-Za-z0-9_-]+$/.test(x)&&!x.includes('.'))return x;const m=x.match(/\/pin\/([^/?#]+)/);if(m)return m[1];throw Error('Masukkan URL Pin Pinterest yang valid.');};
const img=p=>p?.images?.orig?.url||p?.images?.['736x']?.url||null;
function shape(p){return {id:p.id,title:p.title||p.grid_title||'',description:p.description||'',url:p.id?`${BASE}/pin/${p.id}/`:null,image:img(p),thumbnail:p.images?.['236x']?.url||img(p),type:p.is_video||p.videos?'video':(/\.gif(\?|$)/i.test(img(p)||'')?'gif':'image'),video:p.videos?.video_list?Object.values(p.videos.video_list).find(x=>x?.url)||null:null,pinner:p.pinner?{username:p.pinner.username,fullName:p.pinner.full_name||'',avatar:p.pinner.image_medium_url||null}:null};}
async function search(q,limit=20){
 const source=`/search/pins/?q=${encodeURIComponent(q)}`;
 const d=await resource('BaseSearchResource',source,{query:q,scope:'pins',page_size:Math.min(30,Math.max(1,limit)),bookmarks:[]},'www/search/pins.js');
 return {query:q,results:(d?.results||[]).filter(p=>p&&(p.images||p.videos)).map(shape)};
}
async function download(v){
 const id=pinId(v),source=`/pin/${id}/`;
 const p=await resource('PinResource',source,{id,field_set_key:'detailed'},'www/pin/[id].js');
 if(!p)throw Error('Pin tidak ditemukan atau tidak bisa diakses.');
 const d=shape(p),slots=p.carousel_data?.carousel_slots||[];
 d.carousel=slots.map((x,i)=>({index:i,type:'image',url:x.images?.orig?.url||x.images?.['736x']?.url||null})).filter(x=>x.url);
 if(!d.image&&!d.video&&!d.carousel.length)throw Error('Media tidak tersedia pada Pin ini.');
 return d;
}
async function stalk(v,limit=12){
 const username=String(v||'').replace(/^@/,'').replace(/^https?:\/\/(www\.)?pinterest\.[a-z.]+\//i,'').split('/')[0].trim();
 if(!/^[\w.-]{1,30}$/.test(username))throw Error('Username Pinterest tidak valid.');
 const source=`/${username}/`;
 const u=await resource('UserResource',source,{username,field_set_key:'profile'},'www/[username].js');
 if(!u)throw Error('Profil tidak ditemukan atau privat.');
 let pins=[];
 try{const raw=await resource('UserPinsResource',source+'_created/',{username,page_size:Math.min(20,Math.max(1,limit))},'www/[username].js');pins=(raw||[]).map(shape)}catch{}
 return {username:u.username,fullName:u.full_name||'',bio:u.about||'',avatar:u.image_xlarge_url||u.image_large_url||u.image_medium_url||null,profileUrl:`${BASE}/${u.username}/`,stats:{followers:u.follower_count||0,following:u.following_count||0,pins:u.pin_count||0,boards:u.board_count||0},recentPins:pins};
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('Access-Control-Allow-Origin','*');
 if(req.method==='OPTIONS')return res.status(204).end();
 try{
  const mode=String(req.query.mode||'download');
  let data;
  if(mode==='search'){const q=String(req.query.q||'').trim();if(!q)throw Error('Kata kunci pencarian wajib diisi.');data=await search(q,Number(req.query.limit)||20)}
  else if(mode==='download')data=await download(req.query.url);
  else if(mode==='stalk')data=await stalk(req.query.username,Number(req.query.limit)||12);
  else if(mode==='lens'){
    const u=new URL(String(req.query.url||''));if(!/^https?:$/.test(u.protocol))throw Error('URL gambar tidak valid.');
    const r=await fetch(`https://www.bing.com/images/search?view=detailv2&iss=SBI&form=L2MS03&sbisrc=UrlPaste&q=imgurl:${encodeURIComponent(u.href)}`,{headers:{'user-agent':UA},signal:AbortSignal.timeout(15000)});
    const html=await r.text(),m=html.match(/format=rss(?:&amp;|&)q=([^&"]+)/)||html.match(/data-query="([^"]+)"/);
    const q=m?decodeURIComponent(m[1].replace(/\+/g,' ')):'';if(!q)throw Error('Bing tidak dapat mengenali gambar ini.');data=await search(q,Number(req.query.limit)||20);data.recognizedQuery=q;
  } else throw Error('Mode tidak dikenal.');
  return res.status(200).json({ok:true,data});
 }catch(e){return res.status(400).json({ok:false,error:e.message||'Permintaan Pinterest gagal.'})}
}
