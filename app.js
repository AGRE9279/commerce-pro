/* Commerce Pro : partie 1 (configuration, données, synchronisation, vente, journal). */
'use strict';
const SB_URL='https://hpnunfiytwhwbipyihls.supabase.co';
const SB_KEY='sb_publishable_R-64F9irrhHN0ckbuaUPbA_vJw7MQZB';
const DOM_VENDEUR='vendeurs.example.com';
/* Fournisseur de l'appli : où les clients paient leur abonnement. */
const FOURN={wa:'2250595955803',payer:'Wave au 07 77 35 15 17',rappel:5};
const sb=supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true,storageKey:'cp-auth'}});

/* ---------- outils ---------- */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const nf=new Intl.NumberFormat('fr-FR'),nq=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:3});
const fmt=n=>nf.format(Math.round(+n||0)),fq=n=>nq.format(+n||0);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso=d=>d.toLocaleDateString('sv-SE'),today=()=>iso(new Date());
const shift=(ds,n)=>{const d=new Date(ds+'T12:00:00');d.setDate(d.getDate()+n);return iso(d)};
const longDate=ds=>new Date(ds+'T12:00:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const dateFr=ds=>new Date(ds+'T12:00:00').toLocaleDateString('fr-FR');
const heure=t=>new Date(t).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
const LS={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
function say(t,err,el){const m=$(el);if(!m)return;m.textContent=t;m.className='msg'+(err?' err':'')}
const errTxt=e=>{const s=(e&&(e.message||e.erreur))||String(e);
  if(/row-level security|42501/i.test(s))return'Action non autorisée (abonnement expiré ou droits insuffisants).';
  if(/Failed to fetch|NetworkError|network|Load failed/i.test(s))return'Pas de connexion Internet.';
  if(/Invalid login/i.test(s))return'Identifiant ou mot de passe incorrect.';return s};
const isNet=e=>/Failed to fetch|NetworkError|network|Load failed|fetch/i.test((e&&e.message)||'');
const waUrl=(tel,msg)=>{let n=String(tel||'').replace(/\D/g,'');if(n.length===10)n='225'+n;return'https://wa.me/'+n+'?text='+encodeURIComponent(msg)};
const TT=['cp_ventes','cp_reglements','cp_depenses','cp_entrees'];
const MODES={especes:'Espèces',mobile:'Mobile Money',credit:'Crédit'};
const CATS_DEP=['Loyer','Salaires','Électricité / eau','Transport','Téléphone / Internet','Taxes et impôts','Entretien et réparations','Emballages','Autre'];

/* ---------- état ---------- */
let me=null,membres=[],cur=null,role='vendeur',admin=false,abo=null,formules=LS.get('cp-formules',[]);
let S={produits:[],clients:[],soldes:{}},SD={};      // instantanés du serveur (catalogue, journée)
let produits=[],clients=[],soldes={},J={};            // instantané + saisies en attente
let date=today(),vue='vendre',chan=null,catSel='';
let panier=LS.get('cp-panier',[]);                    // [{p,q}]
let outbox=LS.get('cp-outbox',[]);                    // [{t,row,loc} | {t,del,loc}]
const isOwner=()=>role==='proprietaire';
const P=id=>produits.find(p=>p.id===id);
const C=id=>clients.find(c=>c.id===id);

/* ---------- lecture paginée (au-delà de 1000 lignes) ---------- */
async function fetchAll(mk){let out=[],i=0;for(;;){const {data,error}=await mk().range(i,i+999);if(error)throw error;out=out.concat(data);if(data.length<1000)return out;i+=1000}}

/* ---------- reconstruction : serveur + file d'attente ---------- */
function effet(t,loc,sg){
  if(t==='cp_ventes'){(loc.lignes||[]).forEach(l=>{const p=P(l.p);if(p)p.stock=+p.stock-sg*l.q});
    if(loc.mode==='credit'&&loc.client_id)soldes[loc.client_id]=(soldes[loc.client_id]||0)+sg*(loc.total-loc.paye)}
  else if(t==='cp_entrees'){const p=P(loc.produit_id);if(p)p.stock=+p.stock+sg*loc.q}
  else if(t==='cp_reglements')soldes[loc.client_id]=(soldes[loc.client_id]||0)-sg*loc.montant;
}
function rebuild(){
  produits=S.produits.map(p=>({...p}));clients=S.clients.slice();soldes={...S.soldes};
  J={};TT.forEach(t=>J[t]=(SD[t]||[]).slice());
  for(const it of outbox){if(it.row&&it.row.commerce_id!==cur?.id||it.loc?.commerce_id&&it.loc.commerce_id!==cur?.id)continue;
    const t=it.t,loc=it.loc;
    if(t==='cp_clients'){if(!clients.some(c=>c.id===loc.id))clients.push({...loc,_p:1});continue}
    if(it.del){const i=J[t]?.findIndex(x=>x.id===it.del);if(i>=0)J[t].splice(i,1);if(i>=0||loc.jour!==date)effet(t,loc,-1);continue}
    if(J[t].some(x=>x.id===loc.id))continue;               // déjà sur le serveur
    if(loc.jour===date)J[t].unshift({...loc,_p:1});
    effet(t,loc,1);
  }
  clients.sort((a,b)=>a.nom.localeCompare(b.nom,'fr'));
  render();
}

/* ---------- chargement ---------- */
const snapKey=()=>'cp-snap:'+cur.id,dayKey=()=>`cp-day:${cur.id}:${date}`;
async function loadCatalogue(){
  const id=cur.id;
  const [pr,cl,vc,rg]=await Promise.all([
    fetchAll(()=>sb.from('cp_produits').select('*').eq('commerce_id',id).order('id')),
    fetchAll(()=>sb.from('cp_clients').select('*').eq('commerce_id',id).order('id')),
    fetchAll(()=>sb.from('cp_ventes').select('client_id,total,paye').eq('commerce_id',id).eq('mode','credit').order('id')),
    fetchAll(()=>sb.from('cp_reglements').select('client_id,montant').eq('commerce_id',id).order('id'))]);
  const so={};vc.forEach(v=>{if(v.client_id)so[v.client_id]=(so[v.client_id]||0)+v.total-v.paye});rg.forEach(r=>so[r.client_id]=(so[r.client_id]||0)-r.montant);
  pr.sort((a,b)=>a.nom.localeCompare(b.nom,'fr'));
  S={produits:pr,clients:cl,soldes:so};LS.set(snapKey(),S);
}
async function loadDay(){
  const id=cur.id,d=date;
  const res=await Promise.all(TT.map(t=>fetchAll(()=>sb.from(t).select('*').eq('commerce_id',id).eq('jour',d).order('id'))));
  if(d!==date)return;
  SD={};TT.forEach((t,i)=>SD[t]=res[i].sort((a,b)=>new Date(b.t)-new Date(a.t)));LS.set(dayKey(),SD);
}
async function loadAll(){
  if(!cur)return;
  try{await Promise.all([loadCatalogue(),loadDay()]);setSync()}
  catch(e){S=LS.get(snapKey(),S.produits.length?S:{produits:[],clients:[],soldes:{}});SD=LS.get(dayKey(),{});setSync(e)}
  rebuild();
}
async function reloadDay(){try{await loadDay()}catch(e){SD=LS.get(dayKey(),{})}rebuild()}
function subscribe(){
  if(chan){sb.removeChannel(chan);chan=null}
  let tm=null;const later=()=>{clearTimeout(tm);tm=setTimeout(()=>{if(!flushing)loadAll()},700)};
  chan=sb.channel('cp-'+cur.id);
  ['cp_ventes','cp_produits','cp_depenses','cp_reglements','cp_entrees','cp_clients'].forEach(t=>chan.on('postgres_changes',{event:'*',schema:'public',table:t,filter:'commerce_id=eq.'+cur.id},later));
  chan.subscribe();
}

/* ---------- file d'attente hors ligne ---------- */
let flushing=false,lastErr='';
function setSync(e){const s=$('#sync');if(!s)return;const n=outbox.length,off=!navigator.onLine||(e&&isNet(e));
  s.className='sync'+(off||n?' off':'');s.querySelector('span').textContent=off?'Hors ligne'+(n?` · ${n} en attente`:''):n?`${n} en attente`:'En ligne'}
function saveOutbox(){LS.set('cp-outbox',outbox);setSync()}
async function flush(){
  if(flushing||!outbox.length||!navigator.onLine)return setSync();
  flushing=true;let fait=false;
  try{while(outbox.length){const it=outbox[0];let r;
    try{r=it.del?await sb.from(it.t).delete().eq('id',it.del):await sb.from(it.t).insert(it.row)}catch(e){r={error:e}}
    if(r.error&&r.error.code!=='23505'){
      if(isNet(r.error))break;
      lastErr=errTxt(r.error);alert('Une saisie a été refusée par le serveur et retirée :\n'+lastErr);
    }
    outbox.shift();saveOutbox();fait=true}}
  finally{flushing=false;setSync()}
  if(fait)loadAll();
}
function queue(t,row,loc){outbox.push({t,row,loc:loc||{...row,vendeur_id:me.id,vendeur_nom:me.nom}});saveOutbox();rebuild();flush()}
function supprimer(t,row){
  const i=outbox.findIndex(x=>!x.del&&x.loc?.id===row.id);
  if(i>=0){outbox.splice(i,1);saveOutbox();rebuild();return}
  outbox.push({t,del:row.id,loc:row});saveOutbox();rebuild();flush();
}
const peutSuppr=r=>isOwner()||(r.vendeur_id===me.id&&r.jour===today());
addEventListener('online',flush);addEventListener('offline',()=>setSync());setInterval(flush,20000);

/* ---------- abonnement ---------- */
const joursEntre=(a,b)=>Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/864e5);
const aboExpire=()=>!!abo&&(abo.suspendu||today()>abo.fin);
const nomFormule=c=>c==='essai'?'Essai gratuit':(formules.find(f=>f.code===c)?.nom||c);
async function loadAbo(){try{const {data}=await sb.rpc('cp_abo_statut',{c:cur.id});abo=data;LS.set('cp-abo:'+cur.id,abo)}catch(e){abo=LS.get('cp-abo:'+cur.id,null)}renderAbo()}
function renderAbo(){const b=$('#aboBar');if(!abo){b.hidden=true;return}
  const r=joursEntre(today(),abo.fin);let t='';
  if(abo.suspendu)t='Compte suspendu : la saisie est bloquée.';
  else if(r<0)t=`Abonnement expiré depuis le ${dateFr(abo.fin)} : la saisie est bloquée (lecture et exports restent possibles).`;
  else if(r<=FOURN.rappel)t=`${nomFormule(abo.formule)} : il reste ${r} jour${r>1?'s':''} (fin le ${dateFr(abo.fin)}).`;
  b.hidden=!t;b.classList.toggle('exp',r<0||abo.suspendu);
  $('#aboTxt').innerHTML=esc(t)+(t?(isOwner()?' <button class="sm" onclick="show(\'reglages\')">Renouveler</button>':' Prévenez le propriétaire.'):'');
}
function bloque(el){if(!aboExpire())return false;say('Abonnement expiré : saisie bloquée.'+(isOwner()?' Renouvelez dans Réglages.':' Prévenez le propriétaire.'),1,el);return true}

/* ---------- affichage général ---------- */
function render(){
  if(!cur)return;
  $('#hNom').textContent=cur.nom;
  $('#hSub').textContent=`${me.nom} · ${isOwner()?'Propriétaire':'Vendeur'}`;
  $$('.own').forEach(e=>e.hidden=!isOwner());
  ({vendre:renderVendre,journal:renderJournal,stock:renderStock,clients:renderClients,depenses:renderDepenses}[vue]||(()=>{}))();
}
function show(v){
  if(!cur&&v!=='admin'&&v!=='creer')return;
  if(['rapports','reglages'].includes(v)&&!isOwner())v='vendre';
  vue=v;$$('section[data-s]').forEach(s=>s.hidden=s.dataset.s!==v);
  $$('#tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.v===v));
  $$('.dinp').forEach(i=>i.value=date);
  if(v==='rapports'&&!R)periode('m');
  if(v==='reglages')loadReglages();
  if(v==='admin')loadAdmin();
  render();
}
function goDate(d){if(!d)return;date=d;$$('.dinp').forEach(i=>i.value=d);reloadDay()}

/* ---------- VENDRE ---------- */
const savePanier=()=>LS.set('cp-panier',panier);
function ajouter(id,q=1){const p=P(id);if(!p)return;const l=panier.find(x=>x.p===id);if(l)l.q=+l.q+q;else panier.push({p:id,q});savePanier();renderPanier()}
function renderVendre(){
  const cats=[...new Set(produits.filter(p=>p.actif&&p.categorie).map(p=>p.categorie))].sort();
  $('#vcats').innerHTML=cats.length?['',...cats].map(c=>`<button data-cat="${esc(c)}" aria-pressed="${c===catSel}">${c?esc(c):'Tout'}</button>`).join(''):'';
  renderProds();renderClientsSel();renderPanier();
}
function renderProds(){
  const q=$('#vq').value.trim().toLowerCase();
  const list=produits.filter(p=>p.actif&&(!catSel||p.categorie===catSel)&&(!q||p.nom.toLowerCase().includes(q)||(p.code||'').toLowerCase()===q));
  $('#vprods').innerHTML=list.slice(0,150).map(p=>`<button class="prod${+p.stock<=+p.alerte?' bas':''}" data-p="${p.id}"><b>${esc(p.nom)}</b><small>Stock : ${fq(p.stock)} ${esc(p.unite)}</small><span>${fmt(p.prix)} F</span></button>`).join('')
    ||`<p class="empty">${produits.length?'Aucun produit trouvé.':isOwner()?'Aucun produit : ajoutez vos produits dans l\'onglet Stock.':'Aucun produit : le propriétaire doit d\'abord ajouter les produits.'}</p>`;
}
function renderClientsSel(){const s=$('#vcli'),v=s.value;
  s.innerHTML='<option value="">Client de passage</option>'+clients.map(c=>`<option value="${c.id}">${esc(c.nom)}${soldes[c.id]>0?' (doit '+fmt(soldes[c.id])+' F)':''}</option>`).join('')+'<option value="+">+ Nouveau client…</option>';
  s.value=clients.some(c=>c.id===v)?v:''}
function brutPanier(){return panier.reduce((s,l)=>{const p=P(l.p);return s+(p?Math.round(+l.q*p.prix):0)},0)}
function renderPanier(){
  panier=panier.filter(l=>P(l.p));
  $('#vlignes').innerHTML=panier.length?panier.map((l,i)=>{const p=P(l.p);return`<div class="ligne"><div><b>${esc(p.nom)}</b><br><small class="mut">${fmt(p.prix)} F / ${esc(p.unite)}${+p.stock<+l.q?' · <span class="neg">stock insuffisant ('+fq(p.stock)+')</span>':''}</small></div>
    <div class="num"><b>${fmt(+l.q*p.prix)} F</b></div>
    <div class="qte"><button class="sm" data-m="${i}" aria-label="Moins">−</button><input type="number" min="0" step="any" value="${l.q}" data-q="${i}" aria-label="Quantité"><button class="sm" data-pl="${i}" aria-label="Plus">+</button></div>
    <div class="num"><button class="sm" data-x="${i}">Retirer</button></div></div>`}).join(''):'<p class="empty">Touchez un produit pour l\'ajouter.</p>';
  majTotal();
}
function majTotal(){
  const brut=brutPanier(),rem=Math.min(Math.max(Math.round(+$('#vrem').value)||0,0),brut),tot=brut-rem,mode=$('#vmode').value,recu=Math.round(+$('#vrecu').value)||0;
  $('#vtot').innerHTML=`${fmt(tot)} <small>F</small>`;
  const n=panier.reduce((s,l)=>s+ +l.q,0);$('#vbar').textContent=`${fq(n)} article${n>1?'s':''} · ${fmt(tot)} F`;
  $('#lrecu').textContent=mode==='credit'?'Acompte versé (F)':'Somme reçue (F)';
  $('#vrecu').disabled=mode==='mobile';
  let t='';if(mode==='especes'&&recu>0)t=recu>=tot?`Monnaie à rendre : ${fmt(recu-tot)} F`:`Il manque ${fmt(tot-recu)} F`;
  if(mode==='credit')t=`Reste à payer par le client : ${fmt(Math.max(tot-Math.min(recu,tot),0))} F`;
  $('#vmonnaie').textContent=t;
}
function valider(){
  say('',0,'#mV');
  if(!panier.length)return say('Le panier est vide.',1,'#mV');
  if(bloque('#mV'))return;
  const mode=$('#vmode').value,client=$('#vcli').value||null;
  if(mode==='credit'&&!client)return say('Choisissez le client pour une vente à crédit.',1,'#mV');
  const brut=brutPanier(),remise=Math.min(Math.max(Math.round(+$('#vrem').value)||0,0),brut),total=brut-remise,recu=Math.round(+$('#vrecu').value)||0;
  if(mode==='especes'&&recu>0&&recu<total)return say(`Somme reçue insuffisante : il manque ${fmt(total-recu)} F.`,1,'#mV');
  const paye=mode==='especes'?total:mode==='mobile'?0:Math.min(recu,total);
  const lignes=panier.filter(l=>+l.q>0);if(!lignes.length)return say('Quantités à zéro.',1,'#mV');
  const row={id:uuid(),commerce_id:cur.id,jour:today(),t:new Date().toISOString(),lignes:lignes.map(l=>({p:l.p,q:+l.q})),remise,mode,paye,client_id:client};
  const loc={...row,vendeur_id:me.id,vendeur_nom:me.nom,total,paye,
    lignes:lignes.map(l=>{const p=P(l.p);return{p:l.p,n:p.nom,q:+l.q,pu:p.prix,pa:p.achat}})};
  loc.cout=loc.lignes.reduce((s,l)=>s+Math.round(l.q*l.pa),0);
  queue('cp_ventes',row,loc);
  panier=[];savePanier();$('#vrem').value='';$('#vrecu').value='';$('#vmode').value='especes';$('#vcli').value='';
  renderPanier();recu>total&&mode==='especes'?say(`Vente enregistrée. Monnaie à rendre : ${fmt(recu-total)} F.`,0,'#mV'):say('Vente enregistrée'+(navigator.onLine?'.':' (envoyée au retour de la connexion).'),0,'#mV');
  ouvrirRecu(loc);
}
function recuTexte(v){
  const L=[cur.nom.toUpperCase()];if(cur.tel)L.push('Tél. '+cur.tel);if(cur.adresse)L.push(cur.adresse);
  L.push(`${dateFr(v.jour)} ${heure(v.t)}  ·  ${v.vendeur_nom||''}`,'--------------------------------');
  v.lignes.forEach(l=>L.push(`${l.n}\n  ${fq(l.q)} x ${fmt(l.pu)} = ${fmt(l.q*l.pu)} F`));
  L.push('--------------------------------');
  if(v.remise)L.push(`Remise : -${fmt(v.remise)} F`);
  L.push(`TOTAL : ${fmt(v.total)} F`,`Paiement : ${MODES[v.mode]}`);
  if(v.mode==='credit'){const c=C(v.client_id);L.push(`Client : ${c?.nom||''}`,`Acompte : ${fmt(v.paye)} F`,`Reste dû : ${fmt(v.total-v.paye)} F`)}
  else if(v.client_id)L.push('Client : '+(C(v.client_id)?.nom||''));
  L.push('',cur.ticket||'Merci de votre visite !');return L.join('\n');
}
function ouvrirRecu(v){
  const txt=recuTexte(v),c=C(v.client_id);
  dlg('Reçu de vente',`<pre class="recu" id="recuTxt">${esc(txt)}</pre><div class="actions">
    <button class="pri" id="rPrint">Imprimer</button><button class="wa" id="rWa">Envoyer par WhatsApp</button></div>`);
  $('#rPrint').onclick=()=>{$('#printZone').innerHTML=`<pre class="recu">${esc(txt)}</pre>`;$('#dlg').close();setTimeout(()=>print(),50)};
  $('#rWa').onclick=()=>open(waUrl(c?.tel||'',txt),'_blank');
}

/* ---------- JOURNAL ---------- */
function calcJour(){
  const v=J.cp_ventes||[],r={n:v.length,ca:0,marge:0,esp:0,mob:0,cred:0,acompte:0,regE:0,regM:0,dep:0,depC:0,achC:0};
  v.forEach(x=>{r.ca+=x.total;r.marge+=x.total-x.cout;if(x.mode==='especes')r.esp+=x.total;else if(x.mode==='mobile')r.mob+=x.total;else{r.cred+=x.total-x.paye;r.acompte+=x.paye}});
  (J.cp_reglements||[]).forEach(x=>x.mode==='especes'?r.regE+=x.montant:r.regM+=x.montant);
  (J.cp_depenses||[]).forEach(x=>{r.dep+=x.montant;if(x.de_caisse)r.depC+=x.montant});
  (J.cp_entrees||[]).forEach(x=>{if(x.de_caisse&&x.q>0)r.achC+=Math.round(x.q*x.cout_unit)});
  r.caisse=r.esp+r.acompte+r.regE-r.depC-r.achC;return r;
}
const card=(l,v,c)=>`<div style="--c:${c}"><small>${l}</small><strong>${v}</strong></div>`;
const tag=x=>x._p?' <span class="pend">en attente</span>':'';
const delBtn=(t,x)=>peutSuppr(x)?`<button class="sm del" data-t="${t}" data-id="${x.id}">Supprimer</button>`:'';
function renderJournal(){
  const r=calcJour();$('#jTitre').textContent='Journal du '+longDate(date);
  $('#jCards').innerHTML=card('Ventes ('+r.n+')',fmt(r.ca)+' F','#0d6e5a')+card('Argent en caisse (espèces)',fmt(r.caisse)+' F','#111')+card('Mobile Money',fmt(r.mob+r.regM)+' F','#2a62c9')+card('Crédits accordés',fmt(r.cred)+' F','#b35c00')+card('Dépenses',fmt(r.dep)+' F','#d7192f')+(isOwner()?card('Marge brute',fmt(r.marge)+' F','#5b3fb5'):'');
  const v=J.cp_ventes||[];
  $('#jVentes').innerHTML=v.length?`<table><thead><tr><th>Heure</th><th>Articles</th><th>Paiement</th><th class="num">Total</th><th class="hide-s">Vendeur</th><th></th></tr></thead><tbody>${v.map(x=>`<tr><td>${heure(x.t)}${tag(x)}</td><td>${esc(x.lignes.map(l=>fq(l.q)+' '+l.n).join(', '))}${x.remise?` <small class="mut">(remise ${fmt(x.remise)})</small>`:''}</td><td>${MODES[x.mode]}${x.mode==='credit'?'<br><small>'+esc(C(x.client_id)?.nom||'')+'</small>':''}</td><td class="num">${fmt(x.total)}</td><td class="hide-s">${esc(x.vendeur_nom)}</td><td><button class="sm recu" data-id="${x.id}">Reçu</button> ${delBtn('cp_ventes',x)}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3">Total</td><td class="num">${fmt(r.ca)}</td><td colspan="2"></td></tr></tfoot></table>`:'<p class="empty">Aucune vente ce jour.</p>';
  const g=J.cp_reglements||[];
  $('#jRegl').innerHTML=g.length?`<table><thead><tr><th>Heure</th><th>Client</th><th>Mode</th><th class="num">Montant</th><th></th></tr></thead><tbody>${g.map(x=>`<tr><td>${heure(x.t)}${tag(x)}</td><td>${esc(C(x.client_id)?.nom||'')}</td><td>${MODES[x.mode]}</td><td class="num">${fmt(x.montant)}</td><td>${delBtn('cp_reglements',x)}</td></tr>`).join('')}</tbody></table>`:'<p class="empty">Aucun règlement.</p>';
  const e=J.cp_entrees||[];
  $('#jEntr').innerHTML=e.length?`<table><thead><tr><th>Heure</th><th>Produit</th><th class="num">Quantité</th><th>Type</th><th></th></tr></thead><tbody>${e.map(x=>`<tr><td>${heure(x.t)}${tag(x)}</td><td>${esc(x.produit_nom||P(x.produit_id)?.nom||'')}</td><td class="num">${fq(x.q)}</td><td>${x.q>0?'Entrée'+(x.de_caisse?' (payée par la caisse)':''):'Perte'}${x.note?' · '+esc(x.note):''}</td><td>${delBtn('cp_entrees',x)}</td></tr>`).join('')}</tbody></table>`:'<p class="empty">Aucun mouvement de stock.</p>';
}

/* ---------- fenêtre ---------- */
function dlg(titre,html){$('#dlgT').textContent=titre;$('#dlgB').innerHTML=html;const d=$('#dlg');if(!d.open)d.showModal()}
