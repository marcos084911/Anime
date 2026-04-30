// ============================================================
//  MAL TODDY - JS adaptado para o servidor Flask
//  Em vez de chamar o Jikan diretamente, chama /api/...
//  O Python (app.py) é quem faz as requisições para o MAL
// ============================================================

// ── BOTTOM NAV ──
function toggleMore(){
  document.getElementById('more-popup').classList.toggle('open');
  document.getElementById('more-overlay').classList.toggle('open');
}

function closeMore(){
  document.getElementById('more-popup').classList.remove('open');
  document.getElementById('more-overlay').classList.remove('open');
}

function navTo(id, el){
  document.querySelectorAll('.bnav-item').forEach(b=>b.classList.remove('on'));
  if(el && el.classList.contains('bnav-item')) el.classList.add('on');
  const label = el?.dataset?.label || '';
  if(label) document.getElementById('page-title').textContent = label;
  show(id);
  closeMore();
  if(id==='assistindo'){
    if(!watchLoaded) loadWatching();
    if(!topLoaded)   loadTopScores();
  }
}

// ── TOP DATA ──
const TOP=[
  {n:"Made in Abyss",g:"Aventura · Dark Fantasy",c:"#e63946",up:0,img:"https://m.media-amazon.com/images/S/pv-target-images/acf77e7193251c237654b4ab7a3f83720d8703a416927e8d38a5c55ca0883898._SX1080_FMjpg_.jpg"},
  {n:"Seto no Hanayome",g:"Comédia · Romance",c:"#4cc9f0",up:0,img:"https://m.media-amazon.com/images/M/MV5BY2NmYjk1Y2EtMjNhZi00ZDVjLTg4YzAtZDA5MGY1NGYxMDIxXkEyXkFqcGc@._V1_FMjpg_UX1000_.jpg"},
];

// ── SHOW/HIDE TABS ──
function show(id){
  document.querySelectorAll('.tab').forEach(t=>{
    t.classList.remove('on');
    t.style.display='none';
  });
  const t = document.getElementById('tab-'+id);
  if(!t) return;
  t.style.display = 'block';
  t.classList.add('on');
  window.scrollTo({top:0,behavior:'smooth'});
}

// ── API HELPER ──────────────────────────────────────────
// Em vez de chamar o Jikan, chama o servidor Flask local
async function apiFetch(rota){
  const r = await fetch(rota);
  if(!r.ok) throw new Error('Erro HTTP ' + r.status);
  return r.json();
}

// ── MAL OVERVIEW ────────────────────────────────────────
async function loadMalOverview(){
  const ovEl   = document.getElementById('mal-overview');
  const ovLoad = document.getElementById('mal-ov-loading');
  try{
    // Chama o Python: GET /api/perfil
    const d = await apiFetch('/api/perfil');

    const avatar = d.avatar || '';
    if(avatar) document.getElementById('mal-avatar').src = avatar;
    if(d.joined){
      const joined = new Date(d.joined).toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
      document.getElementById('mal-joined').textContent = 'No MAL desde ' + joined;
    }

    const s = d.stats || {};
    document.getElementById('ov-watching').textContent  = (s.watching||0).toLocaleString('pt-BR');
    document.getElementById('ov-completed').textContent = (s.completed||0).toLocaleString('pt-BR');
    document.getElementById('ov-hold').textContent      = (s.on_hold||0).toLocaleString('pt-BR');
    document.getElementById('ov-dropped').textContent   = (s.dropped||0).toLocaleString('pt-BR');
    document.getElementById('ov-ptw').textContent       = (s.plan_to_watch||0).toLocaleString('pt-BR');
    document.getElementById('ov-score').textContent     = (s.mean_score||0).toFixed(2);
    document.getElementById('ov-eps').textContent       = (s.episodes_watched||0).toLocaleString('pt-BR');
    document.getElementById('ov-days').textContent      = (s.days_watched||0).toFixed(1);

    const total = (s.watching||0)+(s.completed||0)+(s.on_hold||0)+(s.dropped||0)+(s.plan_to_watch||0);
    if(total>0){
      const bar = document.getElementById('ov-bar');
      bar.innerHTML = [
        ['#4caf50', s.watching||0],
        ['#2196f3', s.completed||0],
        ['var(--gold)', s.on_hold||0],
        ['#f44336', s.dropped||0],
        ['rgba(255,255,255,.2)', s.plan_to_watch||0],
      ].map(([c,v])=>`<div style="width:${(v/total*100).toFixed(2)}%;background:${c}"></div>`).join('');
    }

    ovLoad.style.display = 'none';
    ovEl.style.display   = 'block';
  }catch(e){
    console.error('Overview error:', e);
    ovLoad.style.display = 'none';
  }
}

// ── ASSISTINDO ──────────────────────────────────────────
let watchData  = [];
let watchLoaded= false;

async function loadWatching(force=false){
  if(!force && watchLoaded) return;
  const loading = document.getElementById('w-loading');
  const error   = document.getElementById('w-error');
  const wrap    = document.getElementById('w-table-wrap');
  const stats   = document.getElementById('w-stats');
  loading.style.display = 'block';
  error.style.display   = 'none';
  wrap.style.display    = 'none';
  stats.style.display   = 'none';

  loadMalOverview(); // carrega perfil em paralelo

  try{
    // Chama o Python: GET /api/assistindo
    watchData   = await apiFetch('/api/assistindo');
    watchLoaded = true;
    renderWatchTable(watchData);
    updateWatchStats(watchData);
    loading.style.display = 'none';
    wrap.style.display    = 'block';
    stats.style.display   = 'flex';
  }catch(e){
    console.error('Watch error:', e);
    loading.style.display = 'none';
    error.style.display   = 'block';
  }
}

function updateWatchStats(data){
  const total  = data.length;
  const eps    = data.reduce((s,a)=>s+(a.vistos||0), 0);
  const scored = data.filter(a=>a.score>0);
  const avg    = scored.length
    ? (scored.reduce((s,a)=>s+a.score,0)/scored.length).toFixed(1) : '—';
  document.getElementById('ws-total').textContent = total;
  document.getElementById('ws-eps').textContent   = eps.toLocaleString('pt-BR');
  document.getElementById('ws-avg').textContent   = avg;
}

function renderWatchTable(data){
  const tbody = document.getElementById('w-tbody');
  tbody.innerHTML = '';
  if(!data.length){
    document.getElementById('w-empty').style.display='block';
    document.getElementById('w-table-wrap').style.display='none';
    return;
  }
  document.getElementById('w-empty').style.display='none';

  data.forEach((a,i)=>{
    const watched = a.vistos || 0;
    const totalEp = a.episodios || 0;
    const pct     = totalEp>0 ? Math.round((watched/totalEp)*100) : 0;
    const score   = a.score || 0;
    const scoreClass = score>=8?'s-high':score>=6?'s-mid':score>0?'s-low':'s-none';
    const url     = `https://myanimelist.net/anime/${a.id}`;

    const tr = document.createElement('tr');
    tr.dataset.title   = (a.titulo||'').toLowerCase();
    tr.dataset.updated = a.atualizado || '';
    tr.innerHTML = `
      <td class="wt-num">${i+1}</td>
      <td class="wt-img"><a href="${url}" target="_blank">
        <img src="${a.imagem||''}" alt="${a.titulo}" loading="lazy" onerror="this.style.opacity='.15'">
      </a></td>
      <td class="wt-name">
        <a href="${url}" target="_blank">${a.titulo}</a>
        ${a.rewatching?'<small>🔁 Reassistindo</small>':''}
      </td>
      <td class="wt-prog">
        <span class="prog-txt">${watched} / ${totalEp||'?'} ep</span>
        <div class="prog-bar"><div class="prog-fill" style="width:${pct}%"></div></div>
      </td>
      <td class="wt-score ${scoreClass}">${score>0?score:'—'}</td>
      <td><span class="wt-type">${a.tipo||'—'}</span></td>`;
    tbody.appendChild(tr);
  });

  renderRecent(data);
}

function renderRecent(data){
  const wrap = document.getElementById('w-recent');
  if(!wrap) return;
  const sorted = [...data]
    .filter(a=>a.atualizado)
    .sort((a,b)=>new Date(b.atualizado)-new Date(a.atualizado))
    .slice(0,5);
  if(!sorted.length){ wrap.style.display='none'; return; }
  wrap.style.display='block';
  document.getElementById('w-recent-cards').innerHTML = sorted.map(a=>{
    const watched = a.vistos||0;
    const total   = a.episodios||0;
    const pct     = total>0?Math.round((watched/total)*100):0;
    const date    = a.atualizado
      ? new Date(a.atualizado).toLocaleDateString('pt-BR',{day:'2-digit',month:'short'}) : '';
    const scoreHtml = a.score>0
      ? `<span class="rc-score ${a.score>=8?'s-high':a.score>=6?'s-mid':'s-low'}">${a.score}</span>` : '';
    const url = `https://myanimelist.net/anime/${a.id}`;
    return `<div class="rc-card"><a href="${url}" target="_blank">
      <img src="${a.imagem||''}" alt="${a.titulo}" onerror="this.style.opacity='.15'">
      <div class="rc-info">
        <div class="rc-title">${a.titulo}</div>
        <div class="rc-meta">${watched}/${total||'?'} ep · ${date} ${scoreHtml}</div>
        <div class="prog-bar" style="margin-top:6px"><div class="prog-fill" style="width:${pct}%"></div></div>
      </div></a></div>`;
  }).join('');
}

function filterWatch(v){
  v=v.toLowerCase().trim();
  let visible=0;
  document.querySelectorAll('#w-tbody tr').forEach(tr=>{
    const match=!v||tr.dataset.title.includes(v);
    tr.style.display=match?'':'none';
    if(match)visible++;
  });
  document.getElementById('w-empty').style.display=visible?'none':'block';
}

function sortWatch(by){
  if(!watchData.length) return;
  const sorted=[...watchData];
  if(by==='alpha')       sorted.sort((a,b)=>(a.titulo||'').localeCompare(b.titulo||''));
  else if(by==='score')  sorted.sort((a,b)=>(b.score||0)-(a.score||0));
  else if(by==='ep')     sorted.sort((a,b)=>(b.vistos||0)-(a.vistos||0));
  else if(by==='recent') sorted.sort((a,b)=>new Date(b.atualizado||0)-new Date(a.atualizado||0));
  renderWatchTable(sorted);
  const v=document.getElementById('w-srch').value;
  if(v) filterWatch(v);
}

// ── TOP SCORES ──────────────────────────────────────────
let topData    = [];
let topLoaded  = false;
let topShowing = 12;

async function loadTopScores(){
  if(topLoaded) return;
  const tl = document.getElementById('top-loading');
  const tw = document.getElementById('top-scores-wrap');
  tl.style.display = 'block';
  try{
    // Chama o Python: GET /api/completos
    topData   = await apiFetch('/api/completos');
    topLoaded = true;
    tl.style.display = 'none';
    tw.style.display = 'block';
    renderTopGrid();
    renderScoreChart(topData);
  }catch(e){
    tl.style.display = 'none';
    console.error('Top error:', e);
  }
}

function scoreClass(s){
  return s===10?'s10':s>=9?'s9':s>=8?'s8':s>=7?'s7':'s6';
}

function renderTopGrid(){
  const grid = document.getElementById('top-scores-grid');
  const btn  = document.getElementById('top-show-more');
  const slice= topData.slice(0, topShowing);
  grid.innerHTML = slice.map((a,i)=>`
    <a class="top-card" href="https://myanimelist.net/anime/${a.id}" target="_blank">
      <img src="${a.imagem}" alt="${a.titulo}" loading="lazy" onerror="this.style.opacity='.1'">
      <div class="top-card-rank">${i+1}</div>
      <div class="top-card-score ${scoreClass(a.score)}">${a.score}</div>
      <div class="top-card-body">
        <div class="top-card-title">${a.titulo}</div>
        <div class="top-card-meta">${a.tipo||''}${a.ano?' · '+a.ano:''}</div>
      </div>
    </a>`).join('');
  btn.style.display = topShowing >= topData.length ? 'none' : 'inline-block';
}

function topShowMore(){
  topShowing += 12;
  renderTopGrid();
}

// ── GRÁFICO DE SCORES ───────────────────────────────────
function renderScoreChart(data){
  const wrap = document.getElementById('score-chart-wrap');
  if(!wrap || !data.length) return;

  const counts = Array(11).fill(0);
  data.forEach(a=>{ if(a.score>=1&&a.score<=10) counts[a.score]++; });

  const max    = Math.max(...counts.slice(1));
  const total  = counts.slice(1).reduce((s,v)=>s+v,0);
  const scored = data.filter(a=>a.score>0);
  const avg    = scored.length
    ? (scored.reduce((s,a)=>s+a.score,0)/scored.length).toFixed(2) : '—';
  const mode   = counts.indexOf(Math.max(...counts.slice(1)));
  const pct10  = total>0?(counts[10]/total*100).toFixed(1):'0';

  const barColor = s=>{
    if(s<=3) return '#f44336';
    if(s<=5) return '#ff9800';
    if(s<=6) return 'var(--muted)';
    if(s<=7) return 'var(--cyan)';
    if(s<=8) return '#4caf50';
    if(s<=9) return 'var(--gold)';
    return '#ff6bcb';
  };

  document.getElementById('chart-bars').innerHTML = Array.from({length:10},(_,i)=>{
    const s=i+1, cnt=counts[s];
    const h=max>0?Math.max((cnt/max)*100,cnt>0?4:0):0;
    return `<div class="chart-bar-wrap">
      <div class="chart-bar-count">${cnt||''}</div>
      <div class="chart-bar" style="height:${h}%;background:${barColor(s)}"
           data-tip="Score ${s}: ${cnt} anime${cnt!==1?'s':''}"></div>
    </div>`;
  }).join('');

  document.getElementById('chart-summary').innerHTML = `
    <div class="chart-sum-item"><span>${total.toLocaleString('pt-BR')}</span><small>Com score</small></div>
    <div class="chart-sum-item"><span>${avg}</span><small>Média</small></div>
    <div class="chart-sum-item"><span>${mode}</span><small>Score mais dado</small></div>
    <div class="chart-sum-item"><span>${pct10}%</span><small>Notas 10</small></div>`;

  wrap.style.display = 'block';
}

// ── SURPRESA ────────────────────────────────────────────
let surprisePool = [];

async function surpriseMe(){
  const btn  = document.getElementById('surprise-btn');
  const card = document.getElementById('surprise-card');
  btn.classList.add('spinning');
  btn.disabled = true;

  try{
    if(!surprisePool.length){
      surprisePool = topData.length ? topData : await apiFetch('/api/completos');
    }
    if(!surprisePool.length) throw new Error('lista vazia');

    const pick = surprisePool[Math.floor(Math.random()*surprisePool.length)];

    // Chama o Python: GET /api/sinopse/<id>
    let synopsis = '';
    try{
      const det = await apiFetch(`/api/sinopse/${pick.id}`);
      synopsis = det.sinopse || '';
    }catch(e){}

    document.getElementById('sp-img').src              = pick.imagem || '';
    document.getElementById('sp-title').textContent    = pick.titulo;
    document.getElementById('sp-badge').textContent    = '🎲 Sorteado da sua lista';
    document.getElementById('sp-meta').textContent     =
      [pick.tipo, pick.episodios?pick.episodios+' eps':'', pick.ano].filter(Boolean).join(' · ');
    document.getElementById('sp-link').href            = `https://myanimelist.net/anime/${pick.id}`;
    document.getElementById('sp-synopsis').textContent = synopsis || 'Sem sinopse disponível.';

    const scoreEl = document.getElementById('sp-score');
    if(pick.score>0){
      scoreEl.textContent = '★ '+pick.score;
      scoreEl.className   = 'sp-score';
    }else{
      scoreEl.textContent = 'Sem score';
      scoreEl.className   = 'sp-score none';
    }
    card.style.display = 'flex';
  }catch(e){ console.error('Surpresa error:', e); }

  btn.classList.remove('spinning');
  btn.disabled = false;
}

// ── SEARCH & FILTER ─────────────────────────────────────
let activeChip='todos';

function doSearch(v){
  v=v.toLowerCase().trim();
  document.getElementById('srch').value=v;
  applyFilter(v,activeChip);
}
function clearSrch(){
  document.getElementById('srch').value='';
  applyFilter('',activeChip);
}
function setChip(g,el){
  activeChip=g;
  document.querySelectorAll('.chip').forEach(c=>c.classList.remove('on'));
  el.classList.add('on');
  applyFilter(document.getElementById('srch').value.toLowerCase().trim(),g);
}
function applyFilter(txt,genre){
  let vis=0;
  document.querySelectorAll('.card').forEach(c=>{
    const matchTxt =!txt||c.dataset.search.includes(txt);
    const matchGenre=genre==='todos'||c.dataset.genre===genre;
    const show=matchTxt&&matchGenre;
    c.style.display=show?'':'none';
    if(show)vis++;
  });
  const nr=document.querySelector('.no-results');
  if(nr) nr.style.display=vis?'none':'block';
}

// ── INIT ─────────────────────────────────────────────────
loadWatching();
loadTopScores();