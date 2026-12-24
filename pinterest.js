(() => {
  const $=s=>document.querySelector(s), form=$('#pinForm'); if(!form)return;
  let mode='search';
  const input=$('#pinInput'),go=$('#pinGo'),err=$('#pinError'),loading=$('#pinLoading'),out=$('#pinResults'),hint=$('#pinHint');
  const modes={
    search:['Cari inspirasi Pinterest...','Masukkan kata kunci untuk mencari Pin publik.','Cari'],
    download:['Tempel link Pin Pinterest...','Masukkan URL Pin Pinterest untuk mengambil media.','Download'],
    stalk:['Masukkan username Pinterest...','Contoh: pinterest atau @username.','Lihat profil'],
    lens:['Tempel URL gambar publik...','Visual search saat ini menerima URL gambar publik.','Cari visual']
  };
  document.querySelectorAll('.pin-tab').forEach(b=>b.addEventListener('click',()=>{
    mode=b.dataset.mode;document.querySelectorAll('.pin-tab').forEach(x=>x.classList.toggle('active',x===b));
    input.value='';input.placeholder=modes[mode][0];hint.textContent=modes[mode][1];go.textContent=modes[mode][2];err.hidden=true;out.hidden=true;input.focus();
  }));
  const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n};
  const safeUrl=v=>{try{const u=new URL(v);return /^https?:$/.test(u.protocol)?u.href:''}catch{return ''}};
  function mediaCard(item){
    const card=el('article','pin-card'),link=el('a','pin-thumb');link.href=item.url||'#';link.target='_blank';link.rel='noopener';
    const src=safeUrl(item.image||item.thumbnail);
    if(src){const im=el('img');im.src=src;im.loading='lazy';im.alt=item.title||'Pinterest Pin';link.append(im)}
    else link.append(el('span','pin-noimg','Media tidak tersedia'));
    const body=el('div','pin-card-body');body.append(el('b','',item.title||'Pinterest Pin'));
    if(item.pinner?.username)body.append(el('small','',`@${item.pinner.username}`));
    if(item.image){const a=el('a','pin-save','Buka gambar');a.href=safeUrl(item.image);a.target='_blank';a.rel='noopener';body.append(a)}
    if(item.video?.url){const a=el('a','pin-save','Buka video');a.href=safeUrl(item.video.url);a.target='_blank';a.rel='noopener';body.append(a)}
    card.append(link,body);return card;
  }
  function render(data){
    out.innerHTML='';out.hidden=false;
    if(mode==='stalk'){
      const profile=el('div','pin-profile');
      if(data.avatar){const im=el('img');im.src=safeUrl(data.avatar);im.alt='';profile.append(im)}
      const info=el('div');info.append(el('h2','',data.fullName||data.username),el('p','',`@${data.username}`),el('p','',data.bio||''));
      const stats=el('p','pin-stats',`${data.stats.followers} followers · ${data.stats.following} following · ${data.stats.pins} Pins`);
      const a=el('a','pin-save','Buka profil Pinterest');a.href=data.profileUrl;a.target='_blank';info.append(stats,a);profile.append(info);out.append(profile);
      if(data.recentPins?.length){const grid=el('div','pin-grid');data.recentPins.forEach(x=>grid.append(mediaCard(x)));out.append(grid)}
      return;
    }
    if(data.recognizedQuery)out.append(el('p','pin-note',`Hasil visual untuk: ${data.recognizedQuery}`));
    const items=data.results||data.carousel||[data];
    if(!items.length){out.append(el('p','pin-note','Tidak ada hasil yang ditemukan.'));return}
    const grid=el('div','pin-grid');items.forEach(x=>grid.append(mediaCard(x)));out.append(grid);
  }
  form.addEventListener('submit',async e=>{
    e.preventDefault();err.hidden=true;out.hidden=true;const value=input.value.trim();
    if(!value){err.textContent='Isi kolom terlebih dahulu.';err.hidden=false;return}
    if((mode==='download'||mode==='lens')&&!/^https?:\/\//i.test(value)){err.textContent='Masukkan URL yang valid.';err.hidden=false;return}
    go.disabled=true;loading.hidden=false;
    try{
      const params=new URLSearchParams({mode});
      if(mode==='search')params.set('q',value);
      if(mode==='download'||mode==='lens')params.set('url',value);
      if(mode==='stalk')params.set('username',value);
      const r=await fetch(`/api/pinterest?${params}`,{headers:{Accept:'application/json'},cache:'no-store'});
      const j=await r.json();if(!r.ok||!j.ok)throw Error(j.error||`Pinterest gagal (HTTP ${r.status})`);
      render(j.data);
    }catch(e){err.textContent=e.message||'Pinterest gagal diproses. Coba lagi.';err.hidden=false}
    finally{go.disabled=false;loading.hidden=true}
  });
  document.querySelectorAll('a[href="#/pinterest"]').forEach(a=>a.addEventListener('click',()=>{input.placeholder=modes[mode][0]}));
})();
