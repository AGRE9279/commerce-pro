/* Commerce Pro : partie 2 (stock, clients, dépenses, rapports, réglages, administration, démarrage). */
'use strict';

/* ---------- STOCK ---------- */
function renderStock(){
  const q=$('#sq').value.trim().toLowerCase(),f=$('#sf').value,own=isOwner();
  const list=produits.filter(p=>(f==='inactif'?!p.actif:p.actif)&&(f!=='bas'||+p.stock<=+p.alerte)&&(!q||p.nom.toLowerCase().includes(q)||p.categorie.toLowerCase().includes(q)||(p.code||'').toLowerCase()===q));
  const val=produits.filter(p=>p.actif&&+p.stock>0).reduce((s,p)=>s+p.stock*p.achat,0),nb=produits.filter(p=>p.actif&&+p.stock<=+p.alerte).length;
  $('#sValeur').textContent=`${produits.filter(p=>p.actif).length} produits · valeur du stock (prix d'achat) : ${fmt(val)} F · ${nb} en stock bas ou épuisé`;
  $('#sTable').innerHTML=list.length?`<table><thead><tr><th>Produit</th><th class="hide-s">Catégorie</th><th class="num">Prix de vente</th>${own?'<th class="num hide-s">Prix d\'achat</th>':''}<th class="num">Stock</th><th></th></tr></thead><tbody>${list.map(p=>`<tr class="${+p.stock<=+p.alerte?'bas':''}"><td><b>${esc(p.nom)}</b>${p.code?'<br><small class="mut">'+esc(p.code)+'</small>':''}</td><td class="hide-s">${esc(p.categorie)}</td><td class="num">${fmt(p.prix)}</td>${own?`<td class="num hide-s">${fmt(p.achat)}</td>`:''}<td class="num ${+p.stock<=+p.alerte?'neg':''}">${fq(p.stock)} ${esc(p.unite)}</td><td style="white-space:nowrap"><button class="sm" data-ent="${p.id}">Entrée</button> <button class="sm" data-perte="${p.id}">Perte</button>${own?` <button class="sm" data-edit="${p.id}">Modifier</button>`:''}</td></tr>`).join('')}</tbody></table>`
    :`<p class="empty">${produits.length?'Aucun produit dans cette liste.':'Aucun produit pour l\'instant.'+(own?' Cliquez sur « + Nouveau produit » ou importez un fichier Excel.':'')}</p>`;
}
function ficheProduit(p){
  const cats=[...new Set(produits.map(x=>x.categorie).filter(Boolean))];
  dlg(p?'Modifier le produit':'Nouveau produit',`<form id="pF">
    <div class="f"><label for="pNom">Nom</label><input id="pNom" required value="${esc(p?.nom)}"></div>
    <div class="row2"><div class="f"><label for="pCat">Catégorie</label><input id="pCat" list="pCats" value="${esc(p?.categorie)}"><datalist id="pCats">${cats.map(c=>`<option value="${esc(c)}">`).join('')}</datalist></div>
    <div class="f"><label for="pUn">Unité</label><input id="pUn" list="pUns" value="${esc(p?.unite||'pièce')}"><datalist id="pUns"><option value="pièce"><option value="kg"><option value="litre"><option value="sac"><option value="carton"><option value="paquet"><option value="mètre"></datalist></div></div>
    <div class="row2"><div class="f"><label for="pPrix">Prix de vente (F)</label><input id="pPrix" type="number" min="0" required value="${p?.prix??''}"></div>
    <div class="f"><label for="pAch">Prix d'achat (F)</label><input id="pAch" type="number" min="0" value="${p?.achat??''}"></div></div>
    <div class="row2"><div class="f"><label for="pStock">${p?'Stock compté (inventaire)':'Stock de départ'}</label><input id="pStock" type="number" step="any" value="${p?+p.stock:''}"></div>
    <div class="f"><label for="pAl">Alerte quand le stock descend à</label><input id="pAl" type="number" step="any" min="0" value="${p?+p.alerte:''}"></div></div>
    <div class="f"><label for="pCode">Code-barres (facultatif)</label><input id="pCode" value="${esc(p?.code)}"></div>
    ${p?`<label class="ck"><input type="checkbox" id="pAct" ${p.actif?'checked':''}>Produit en vente</label>`:''}
    <button class="pri">Enregistrer</button><p id="mP" class="msg"></p></form>`);
  $('#pF').onsubmit=async e=>{e.preventDefault();
    const row={nom:$('#pNom').value.trim(),categorie:$('#pCat').value.trim(),unite:$('#pUn').value.trim()||'pièce',prix:Math.round(+$('#pPrix').value)||0,achat:Math.round(+$('#pAch').value)||0,stock:+$('#pStock').value||0,alerte:+$('#pAl').value||0,code:$('#pCode').value.trim()||null};
    if(p)row.actif=$('#pAct').checked;
    say('Enregistrement…',0,'#mP');
    const {error}=p?await sb.from('cp_produits').update(row).eq('id',p.id):await sb.from('cp_produits').insert({...row,commerce_id:cur.id});
    if(error)return say(errTxt(error),1,'#mP');
    $('#dlg').close();say(p?'Produit modifié.':'Produit ajouté.',0,'#mS');loadAll()};
}
function ficheEntree(p,perte){
  dlg(perte?'Perte ou casse : '+p.nom:'Entrée de stock : '+p.nom,`<form id="eF">
    <p class="mut">Stock actuel : ${fq(p.stock)} ${esc(p.unite)}</p>
    <div class="row2"><div class="f"><label for="eQ">Quantité ${perte?'perdue':'reçue'} (${esc(p.unite)})</label><input id="eQ" type="number" step="any" min="0" required></div>
    ${perte?'':`<div class="f"><label for="eCu">Prix d'achat unitaire (F)</label><input id="eCu" type="number" min="0" value="${isOwner()?p.achat:''}" placeholder="${isOwner()?'':'inchangé si vide'}"></div>`}</div>
    ${perte?'':'<label class="ck"><input type="checkbox" id="eCaisse">Payée avec l\'argent de la caisse</label>'}
    <div class="f"><label for="eNote">Note (fournisseur, motif…)</label><input id="eNote"></div>
    <button class="pri">Enregistrer</button><p id="mE" class="msg"></p></form>`);
  $('#eF').onsubmit=e=>{e.preventDefault();if(bloque('#mE'))return;
    const q=+$('#eQ').value;if(!(q>0))return say('Quantité supérieure à 0 obligatoire.',1,'#mE');
    const cu=perte?p.achat:Math.round(+$('#eCu').value)||0;
    const row={id:uuid(),commerce_id:cur.id,jour:today(),t:new Date().toISOString(),produit_id:p.id,q:perte?-q:q,cout_unit:cu,de_caisse:!perte&&$('#eCaisse').checked,note:$('#eNote').value.trim()||null};
    queue('cp_entrees',row,{...row,produit_nom:p.nom,cout_unit:cu||p.achat,vendeur_id:me.id,vendeur_nom:me.nom});
    $('#dlg').close();say((perte?'Perte':'Entrée')+' enregistrée.',0,'#mS')};
}
async function importer(file){
  say('Lecture du fichier…',0,'#mS');
  try{const wb=XLSX.read(await file.arrayBuffer());const rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:''});
    const k=(r,...noms)=>{for(const n of Object.keys(r)){const s=n.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();if(noms.some(x=>s.includes(x)))return r[n]}return''};
    const out=rows.map(r=>({commerce_id:cur.id,nom:String(k(r,'nom','produit','designation')).trim(),categorie:String(k(r,'categ','famille','rayon')).trim(),unite:String(k(r,'unite')).trim()||'pièce',
      prix:Math.round(+k(r,'vente','prix'))||0,achat:Math.round(+k(r,'achat','cout'))||0,stock:+k(r,'stock','quantite','qte')||0,alerte:+k(r,'alerte','seuil')||0,code:String(k(r,'code')).trim()||null})).filter(r=>r.nom);
    if(!out.length)return say('Aucun produit trouvé. La première ligne doit contenir les titres : Nom, Catégorie, Prix de vente, Prix d\'achat, Stock, Alerte, Unité, Code.',1,'#mS');
    const exist=new Set(produits.map(p=>p.nom.toLowerCase()));const neufs=out.filter(r=>!exist.has(r.nom.toLowerCase()));
    for(let i=0;i<neufs.length;i+=500){const {error}=await sb.from('cp_produits').insert(neufs.slice(i,i+500));if(error)throw error}
    say(`${neufs.length} produit(s) importé(s)`+(out.length-neufs.length?`, ${out.length-neufs.length} déjà présent(s) ignoré(s).`:'.'),0,'#mS');loadAll();
  }catch(e){say('Import impossible : '+errTxt(e),1,'#mS')}
}
function sheet(aoa,w){const ws=XLSX.utils.aoa_to_sheet(aoa);ws['!cols']=w.map(x=>({wch:x}));return ws}
const slug=s=>String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').toLowerCase();
function exporterStock(){const own=isOwner(),wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,sheet([['Nom','Catégorie','Unité','Prix de vente',...(own?['Prix d\'achat','Valeur du stock']:[]),'Stock','Alerte','Code','En vente'],
    ...produits.map(p=>[p.nom,p.categorie,p.unite,p.prix,...(own?[p.achat,Math.round(p.stock*p.achat)]:[]),+p.stock,+p.alerte,p.code||'',p.actif?'oui':'non'])],[30,16,8,12,12,14,10,8,16,8]),'Stock');
  XLSX.writeFile(wb,`stock-${slug(cur.nom)}-${today()}.xlsx`)}

/* ---------- CLIENTS ---------- */
function renderClients(){
  const q=$('#cq').value.trim().toLowerCase(),dus=$('#cDus').checked;
  const list=clients.filter(c=>(!q||c.nom.toLowerCase().includes(q)||(c.tel||'').includes(q))&&(!dus||soldes[c.id]>0));
  const tot=clients.reduce((s,c)=>s+Math.max(soldes[c.id]||0,0),0),n=clients.filter(c=>soldes[c.id]>0).length;
  $('#cCards').innerHTML=card('Total des crédits dus',fmt(tot)+' F','#b35c00')+card('Clients qui doivent',n,'#d7192f')+card('Clients enregistrés',clients.length,'#0d6e5a');
  $('#cTable').innerHTML=list.length?`<table><thead><tr><th>Client</th><th>Téléphone</th><th class="num">Doit</th><th></th></tr></thead><tbody>${list.map(c=>{const s=soldes[c.id]||0;return`<tr><td><b>${esc(c.nom)}</b>${tag(c)}</td><td>${esc(c.tel)}</td><td class="num ${s>0?'neg':''}">${fmt(s)}</td><td style="white-space:nowrap">${s>0?`<button class="sm pri" data-reg="${c.id}">Règlement</button> `:''}<button class="sm" data-hist="${c.id}">Historique</button>${s>0&&c.tel?` <button class="sm wa" data-rel="${c.id}">Relancer</button>`:''}</td></tr>`}).join('')}</tbody></table>`:'<p class="empty">Aucun client.</p>';
}
function ficheReglement(c){
  dlg('Règlement : '+c.nom,`<form id="gF"><p>Doit actuellement : <b>${fmt(soldes[c.id])} F</b></p>
    <div class="row2"><div class="f"><label for="gM">Montant reçu (F)</label><input id="gM" type="number" min="1" required value="${Math.max(soldes[c.id]||0,0)}"></div>
    <div class="f"><label for="gMode">Mode</label><select id="gMode"><option value="especes">Espèces</option><option value="mobile">Mobile Money</option></select></div></div>
    <button class="pri">Enregistrer</button><p id="mGr" class="msg"></p></form>`);
  $('#gF').onsubmit=e=>{e.preventDefault();if(bloque('#mGr'))return;const m=Math.round(+$('#gM').value);if(!(m>0))return say('Montant invalide.',1,'#mGr');
    queue('cp_reglements',{id:uuid(),commerce_id:cur.id,jour:today(),t:new Date().toISOString(),client_id:c.id,montant:m,mode:$('#gMode').value});
    $('#dlg').close();say(`Règlement de ${fmt(m)} F enregistré pour ${c.nom}.`,0,'#mC')};
}
async function ficheHistorique(c){
  dlg('Historique : '+c.nom,'<p class="mut">Chargement…</p>');
  try{const [v,r]=await Promise.all([sb.from('cp_ventes').select('jour,t,total,paye,mode,lignes').eq('client_id',c.id).order('t',{ascending:false}).limit(200),sb.from('cp_reglements').select('jour,t,montant,mode').eq('client_id',c.id).order('t',{ascending:false}).limit(200)]);
    if(v.error||r.error)throw v.error||r.error;
    const L=[...v.data.map(x=>({t:x.t,l:'Achat : '+x.lignes.map(l=>fq(l.q)+' '+l.n).join(', ')+' ('+MODES[x.mode]+')',d:x.mode==='credit'?x.total-x.paye:0,m:x.total})),...r.data.map(x=>({t:x.t,l:'Règlement ('+MODES[x.mode]+')',d:-x.montant,m:x.montant}))].sort((a,b)=>new Date(b.t)-new Date(a.t));
    $('#dlgB').innerHTML=`<p>Doit : <b>${fmt(soldes[c.id])} F</b>${c.tel?' · Tél. '+esc(c.tel):''}</p>`+(L.length?`<table><thead><tr><th>Date</th><th>Opération</th><th class="num">Montant</th><th class="num">Crédit</th></tr></thead><tbody>${L.map(x=>`<tr><td>${new Date(x.t).toLocaleDateString('fr-FR')}</td><td>${esc(x.l)}</td><td class="num">${fmt(x.m)}</td><td class="num ${x.d>0?'neg':x.d<0?'pos':''}">${x.d?(x.d>0?'+':'')+fmt(x.d):''}</td></tr>`).join('')}</tbody></table>`:'<p class="empty">Aucune opération.</p>');
  }catch(e){$('#dlgB').innerHTML='<p class="msg err">'+esc(errTxt(e))+'</p>'}
}
function nouveauClient(nom,tel){const row={id:uuid(),commerce_id:cur.id,nom:nom.trim(),tel:(tel||'').trim()||null};queue('cp_clients',row,{...row});return row.id}

/* ---------- DÉPENSES ---------- */
function renderDepenses(){
  const d=J.cp_depenses||[];$('#dTitre').textContent='Dépenses du '+dateFr(date);
  $('#dList').innerHTML=d.length?`<table><thead><tr><th>Libellé</th><th class="hide-s">Catégorie</th><th class="num">Montant</th><th></th></tr></thead><tbody>${d.map(x=>`<tr><td>${esc(x.libelle)}${tag(x)}<br><small class="mut">${heure(x.t)} · ${esc(x.vendeur_nom)}${x.de_caisse?' · caisse':''}</small></td><td class="hide-s">${esc(x.categorie)}</td><td class="num">${fmt(x.montant)}</td><td>${delBtn('cp_depenses',x)}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td class="hide-s"></td><td class="num">${fmt(d.reduce((s,x)=>s+x.montant,0))}</td><td></td></tr></tfoot></table>`:'<p class="empty">Aucune dépense ce jour.</p>';
}

/* ---------- RAPPORTS ---------- */
let R=null;
function periode(k){const t=today();let a=t,b=t;
  if(k==='7')a=shift(t,-6);else if(k==='m')a=t.slice(0,8)+'01';
  else if(k==='mp'){const d=new Date(t+'T12:00:00');d.setDate(1);d.setMonth(d.getMonth()-1);a=iso(d);const e=new Date(d);e.setMonth(e.getMonth()+1);e.setDate(0);b=iso(e)}
  $('#rFrom').value=a;$('#rTo').value=b;loadRapport()}
async function loadRapport(){
  const a=$('#rFrom').value,b=$('#rTo').value;if(!a||!b||a>b)return say('Période invalide.',1,'#mR');
  say('Calcul en cours…',0,'#mR');
  try{const res=await Promise.all(TT.map(t=>fetchAll(()=>sb.from(t).select('*').eq('commerce_id',cur.id).gte('jour',a).lte('jour',b).order('id'))));
    R={a,b,v:res[0],r:res[1],d:res[2],e:res[3]};say('',0,'#mR');renderRapport()}
  catch(e){say(errTxt(e),1,'#mR')}
}
function calcR(){
  const x={ca:0,cout:0,rem:0,esp:0,mob:0,cred:0,acompte:0,regE:0,regM:0,dep:0,pertes:0,achats:0,n:R.v.length,prod:{},vend:{},jours:{},cats:{}};
  const J0=j=>x.jours[j]||(x.jours[j]={ca:0,marge:0,dep:0,n:0});
  R.v.forEach(v=>{x.ca+=v.total;x.cout+=v.cout;x.rem+=v.remise;const j=J0(v.jour);j.ca+=v.total;j.marge+=v.total-v.cout;j.n++;
    if(v.mode==='especes')x.esp+=v.total;else if(v.mode==='mobile')x.mob+=v.total;else{x.cred+=v.total-v.paye;x.acompte+=v.paye}
    const vd=x.vend[v.vendeur_nom||'?']||(x.vend[v.vendeur_nom||'?']={n:0,ca:0});vd.n++;vd.ca+=v.total;
    v.lignes.forEach(l=>{const p=x.prod[l.p]||(x.prod[l.p]={n:l.n,q:0,ca:0,marge:0});p.q+=+l.q;p.ca+=l.q*l.pu;p.marge+=l.q*(l.pu-(l.pa||0))})});
  R.r.forEach(r=>r.mode==='especes'?x.regE+=r.montant:x.regM+=r.montant);
  R.d.forEach(d=>{x.dep+=d.montant;J0(d.jour).dep+=d.montant;x.cats[d.categorie]=(x.cats[d.categorie]||0)+d.montant});
  R.e.forEach(e=>{if(e.q<0)x.pertes+=Math.round(-e.q*e.cout_unit);else x.achats+=Math.round(e.q*e.cout_unit)});
  x.marge=x.ca-x.cout;x.benef=x.marge-x.dep-x.pertes;return x;
}
function renderRapport(){
  if(!R)return;const x=calcR();
  const top=Object.values(x.prod).sort((a,b)=>b.ca-a.ca);
  const jours=Object.entries(x.jours).sort((a,b)=>a[0]<b[0]?-1:1);
  $('#rOut').innerHTML=`<p class="mut">Du ${dateFr(R.a)} au ${dateFr(R.b)} · ${x.n} vente${x.n>1?'s':''}</p>
  <div class="cards">${card('Chiffre d\'affaires',fmt(x.ca)+' F','#0d6e5a')+card('Coût des marchandises vendues',fmt(x.cout)+' F','#555')+card('Marge brute',fmt(x.marge)+' F','#5b3fb5')+card('Dépenses',fmt(x.dep)+' F','#d7192f')+card('Pertes de stock',fmt(x.pertes)+' F','#a3324a')+card('Bénéfice net',fmt(x.benef)+' F',x.benef>=0?'#0b8a4a':'#d7192f')}</div>
  <div class="cards">${card('Encaissé en espèces',fmt(x.esp+x.acompte+x.regE)+' F','#111')+card('Encaissé par Mobile Money',fmt(x.mob+x.regM)+' F','#2a62c9')+card('Crédits accordés',fmt(x.cred)+' F','#b35c00')+card('Crédits remboursés',fmt(x.regE+x.regM)+' F','#0d6e5a')+card('Achats de marchandise',fmt(x.achats)+' F','#555')+card('Remises accordées',fmt(x.rem)+' F','#777')}</div>
  <p class="mut">Bénéfice net = chiffre d'affaires − coût d'achat des produits vendus − dépenses − pertes. Le coût d'achat utilisé est le prix d'achat enregistré au moment de chaque vente.</p>
  <div class="two"><div><h3>Produits les plus vendus</h3><div class="scroll">${top.length?`<table><thead><tr><th>Produit</th><th class="num">Qté</th><th class="num">Ventes</th><th class="num">Marge</th></tr></thead><tbody>${top.slice(0,30).map(p=>`<tr><td>${esc(p.n)}</td><td class="num">${fq(p.q)}</td><td class="num">${fmt(p.ca)}</td><td class="num">${fmt(p.marge)}</td></tr>`).join('')}</tbody></table>`:'<p class="empty">Aucune vente.</p>'}</div></div>
  <div><h3>Par jour</h3><div class="scroll">${jours.length?`<table><thead><tr><th>Jour</th><th class="num">Ventes</th><th class="num">Marge</th><th class="num">Dépenses</th></tr></thead><tbody>${jours.map(([d,j])=>`<tr><td>${dateFr(d)}</td><td class="num">${fmt(j.ca)}</td><td class="num">${fmt(j.marge)}</td><td class="num">${fmt(j.dep)}</td></tr>`).join('')}</tbody></table>`:'<p class="empty">—</p>'}</div>
  <h3>Par vendeur</h3><table><thead><tr><th>Vendeur</th><th class="num">Ventes</th><th class="num">Montant</th></tr></thead><tbody>${Object.entries(x.vend).map(([n,v])=>`<tr><td>${esc(n)}</td><td class="num">${v.n}</td><td class="num">${fmt(v.ca)}</td></tr>`).join('')||'<tr><td colspan="3" class="empty">—</td></tr>'}</tbody></table>
  <h3>Dépenses par catégorie</h3><table><tbody>${Object.entries(x.cats).sort((a,b)=>b[1]-a[1]).map(([c,m])=>`<tr><td>${esc(c)}</td><td class="num">${fmt(m)}</td></tr>`).join('')||'<tr><td class="empty">Aucune dépense.</td></tr>'}</tbody></table></div></div>`;
}
function exporterRapport(){
  if(!R)return say('Affichez d\'abord un rapport.',1,'#mR');const x=calcR(),wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,sheet([[cur.nom],[`Du ${dateFr(R.a)} au ${dateFr(R.b)}`],[],['Chiffre d\'affaires',x.ca],['Coût des marchandises vendues',x.cout],['Marge brute',x.marge],['Dépenses',x.dep],['Pertes de stock',x.pertes],['Bénéfice net',x.benef],[],['Encaissé en espèces',x.esp+x.acompte+x.regE],['Encaissé par Mobile Money',x.mob+x.regM],['Crédits accordés',x.cred],['Crédits remboursés',x.regE+x.regM],['Achats de marchandise',x.achats],['Remises',x.rem]],[34,16]),'Résumé');
  const vl=[['Date','Heure','Produit','Quantité','Prix unitaire','Montant','Prix d\'achat','Marge','Paiement','Client','Vendeur']];
  [...R.v].sort((a,b)=>new Date(a.t)-new Date(b.t)).forEach(v=>v.lignes.forEach(l=>vl.push([v.jour,heure(v.t),l.n,+l.q,l.pu,Math.round(l.q*l.pu),l.pa||0,Math.round(l.q*(l.pu-(l.pa||0))),MODES[v.mode],C(v.client_id)?.nom||'',v.vendeur_nom])));
  XLSX.utils.book_append_sheet(wb,sheet(vl,[11,7,28,9,11,11,11,11,13,18,16]),'Ventes');
  XLSX.utils.book_append_sheet(wb,sheet([['Produit','Quantité','Ventes','Marge'],...Object.values(x.prod).sort((a,b)=>b.ca-a.ca).map(p=>[p.n,p.q,Math.round(p.ca),Math.round(p.marge)])],[30,10,12,12]),'Par produit');
  XLSX.utils.book_append_sheet(wb,sheet([['Date','Libellé','Catégorie','Montant','Payée par la caisse','Saisie par'],...R.d.map(d=>[d.jour,d.libelle,d.categorie,d.montant,d.de_caisse?'oui':'non',d.vendeur_nom])],[11,30,20,12,10,16]),'Dépenses');
  XLSX.utils.book_append_sheet(wb,sheet([['Date','Produit','Quantité','Coût unitaire','Type','Note','Saisie par'],...R.e.map(e=>[e.jour,e.produit_nom,+e.q,e.cout_unit,e.q>0?'Entrée':'Perte',e.note||'',e.vendeur_nom])],[11,28,10,12,8,24,16]),'Mouvements de stock');
  XLSX.writeFile(wb,`rapport-${slug(cur.nom)}-${R.a}-${R.b}.xlsx`);
}

/* ---------- RÉGLAGES ---------- */
let vendeurs=[];
async function loadReglages(){
  $('#gNom').value=cur.nom||'';$('#gTel').value=cur.tel||'';$('#gAdr').value=cur.adresse||'';$('#gTicket').value=cur.ticket||'';
  $('#gComs').innerHTML=membres.filter(m=>m.role==='proprietaire').map(m=>`<div>${m.commerce_id===cur.id?'<b>'+esc(m.cp_commerces.nom)+'</b> (affiché)':`${esc(m.cp_commerces.nom)} <button type="button" class="sm" data-com="${m.commerce_id}">Ouvrir</button>`}</div>`).join('');
  try{const {data,error}=await sb.from('cp_membres').select('*').eq('commerce_id',cur.id).eq('role','vendeur').order('cree');if(error)throw error;vendeurs=data}catch(e){vendeurs=[]}
  $('#gVend').innerHTML=vendeurs.length?`<table><thead><tr><th>Nom</th><th>Identifiant</th><th>État</th><th></th></tr></thead><tbody>${vendeurs.map(v=>`<tr><td>${esc(v.nom)}</td><td>${esc(v.identifiant)}</td><td><span class="st ${v.actif?'':'c'}">${v.actif?'Actif':'Désactivé'}</span></td><td style="white-space:nowrap"><button class="sm" data-pw="${v.user_id}">Nouveau code</button> <button class="sm" data-act="${v.user_id}" data-on="${!v.actif}">${v.actif?'Désactiver':'Réactiver'}</button></td></tr>`).join('')}</tbody></table>`:'<p class="empty">Aucun vendeur pour l\'instant.</p>';
  await loadAbo();renderAboPage();
}
function renderAboPage(){
  if(!abo){$('#gAbo').innerHTML='<p class="empty">Abonnement introuvable.</p>';return}
  const r=joursEntre(today(),abo.fin);
  $('#gAbo').innerHTML=`<p>Formule actuelle : <b>${esc(nomFormule(abo.formule))}</b> · ${abo.suspendu?'<span class="st c">Suspendu</span>':r<0?`<span class="st c">Expiré le ${dateFr(abo.fin)}</span>`:`valable jusqu'au <b>${dateFr(abo.fin)}</b> (${r} jour${r>1?'s':''})`} · ${abo.commerces} commerce(s), ${abo.vendeurs} vendeur(s) actif(s)</p>
  <div class="formules">${formules.map(f=>`<div class="${f.code===abo.formule?'on':''}"><b>${esc(f.nom)}</b><strong>${fmt(f.prix)} F<small style="font-size:14px;font-weight:600"> / mois</small></strong><span class="mut">${f.max_commerces?f.max_commerces+' commerce'+(f.max_commerces>1?'s':''):'Commerces illimités'} · ${f.max_vendeurs?f.max_vendeurs+' vendeur'+(f.max_vendeurs>1?'s':''):'Vendeurs illimités'}</span><div class="actions" style="margin-bottom:0"><button class="sm wa" data-payer="${f.code}">Payer par ${esc(FOURN.payer.split(' ')[0])}</button></div></div>`).join('')}</div>
  <p class="mut">Paiement : ${esc(FOURN.payer)}, puis envoyez la preuve par WhatsApp. L'abonnement est prolongé dès réception. Pendant l'essai, toutes les fonctions sont ouvertes.</p>`;
}

/* ---------- ADMINISTRATION ---------- */
let aClients=[];
async function loadAdmin(){
  say('Chargement…',0,'#mA');
  const {data,error}=await sb.rpc('cp_admin_clients');if(error)return say(errTxt(error),1,'#mA');aClients=data;say('',0,'#mA');
  const act=aClients.filter(c=>!c.suspendu&&c.fin>=today()),pay=act.filter(c=>c.formule!=='essai');
  const mrr=pay.reduce((s,c)=>s+(formules.find(f=>f.code===c.formule)?.prix||0),0);
  $('#aCards').innerHTML=card('Clients',aClients.length,'#0d6e5a')+card('En essai',act.filter(c=>c.formule==='essai').length,'#b35c00')+card('Payants actifs',pay.length,'#0b8a4a')+card('Revenu mensuel',fmt(mrr)+' F','#5b3fb5')+card('Expirés',aClients.filter(c=>c.fin<today()).length,'#d7192f');
  $('#aTable').innerHTML=`<table class="stk"><thead><tr><th>Client</th><th>Commerces</th><th>Formule</th><th>Fin</th><th class="num">Vendeurs</th><th>Dernière vente</th><th></th></tr></thead><tbody>${aClients.map(c=>`<tr><td><b>${esc(c.nom)}</b><br><small class="mut">${esc(c.email)}</small></td><td data-l="Commerces">${esc(c.commerces)}</td><td data-l="Formule">${esc(nomFormule(c.formule))}${c.suspendu?' <span class="st c">suspendu</span>':''}</td><td data-l="Fin" class="${c.fin<today()?'neg':''}">${dateFr(c.fin)}</td><td data-l="Vendeurs" class="num">${c.vendeurs}</td><td data-l="Dernière vente">${c.derniere?dateFr(c.derniere):'—'}</td><td class="act"><button class="sm pri" data-prol="${c.proprietaire}">Prolonger</button> <button class="sm" data-susp="${c.proprietaire}" data-s="${!c.suspendu}">${c.suspendu?'Réactiver':'Suspendre'}</button> <button class="sm red" data-del="${c.proprietaire}" title="Supprimer le client">🗑️ Supprimer</button></td></tr>`).join('')}</tbody></table>`;
}
function ficheProlonger(c){
  dlg('Prolonger : '+c.nom,`<form id="aF"><p class="mut">Fin actuelle : ${dateFr(c.fin)}. La prolongation part de cette date, ou d'aujourd'hui si elle est passée.</p>
    <div class="row2"><div class="f"><label for="aFo">Formule</label><select id="aFo">${formules.map(f=>`<option value="${f.code}" ${f.code===c.formule?'selected':''}>${esc(f.nom)} (${fmt(f.prix)} F)</option>`).join('')}</select></div>
    <div class="f"><label for="aMo">Mois</label><input id="aMo" type="number" min="1" max="36" value="1"></div></div>
    <div class="row2"><div class="f"><label for="aMt">Montant reçu (F)</label><input id="aMt" type="number" min="0"></div><div class="f"><label for="aMy">Moyen</label><input id="aMy" value="Wave"></div></div>
    <div class="f"><label for="aRef">Référence</label><input id="aRef"></div>
    <button class="pri">Enregistrer le paiement</button><p id="mAf" class="msg"></p></form>`);
  const calc=()=>{const f=formules.find(x=>x.code===$('#aFo').value);$('#aMt').value=(f?.prix||0)*(+$('#aMo').value||0)};calc();
  $('#aFo').onchange=calc;$('#aMo').oninput=calc;
  $('#aF').onsubmit=async e=>{e.preventDefault();
    const {data,error}=await sb.rpc('cp_admin_prolonger',{p:c.proprietaire,formule:$('#aFo').value,mois:+$('#aMo').value,montant:Math.round(+$('#aMt').value)||0,moyen:$('#aMy').value,reference:$('#aRef').value});
    if(error)return say(errTxt(error),1,'#mAf');$('#dlg').close();say(`Abonnement prolongé jusqu'au ${dateFr(data)}.`,0,'#mA');loadAdmin()};
}

/* ---------- connexion et démarrage ---------- */
async function callFn(body){
  const {data:{session}}=await sb.auth.getSession();
  const r=await fetch(SB_URL+'/functions/v1/cp-comptes',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY,Authorization:'Bearer '+(session?.access_token||SB_KEY)},body:JSON.stringify(body)});
  const j=await r.json().catch(()=>({erreur:'Réponse illisible du serveur'}));if(!r.ok||j.erreur)throw new Error(j.erreur||'Erreur '+r.status);return j;
}
async function loadMembres(){
  const {data,error}=await sb.from('cp_membres').select('commerce_id,role,nom,actif,cp_commerces(*)').eq('user_id',me.id).eq('actif',true);
  if(error)throw error;membres=data.filter(m=>m.cp_commerces).sort((a,b)=>a.cp_commerces.nom.localeCompare(b.cp_commerces.nom,'fr'));LS.set('cp-membres:'+me.id,membres);
}
function renderComSel(){const s=$('#comSel');s.hidden=membres.length<2;s.innerHTML=membres.map(m=>`<option value="${m.commerce_id}">${esc(m.cp_commerces.nom)}</option>`).join('');if(cur)s.value=cur.id}
function choose(id){
  const m=membres.find(x=>x.commerce_id===id)||membres[0];if(!m)return;
  cur=m.cp_commerces;role=m.role;if(m.nom)me.nom=m.nom;LS.set('cp-cur',cur.id);
  date=today();R=null;$('#rOut').innerHTML='';catSel='';
  S=LS.get(snapKey(),{produits:[],clients:[],soldes:{}});SD=LS.get(dayKey(),{});rebuild();
  renderComSel();abo=LS.get('cp-abo:'+cur.id,null);renderAbo();loadAbo();subscribe();loadAll();show(isOwner()||!['rapports','reglages'].includes(vue)?vue:'vendre');
}
async function startApp(user){
  // première connexion d'un compte créé par le fournisseur : mot de passe à choisir
  if(user.user_metadata?.doit_changer){$('#vLogin').hidden=true;$('#vApp').hidden=true;$('#vPw').hidden=false;$('#pw1').focus();return}
  $('#vPw').hidden=true;
  me={id:user.id,nom:user.user_metadata?.nom||user.email};
  $('#vLogin').hidden=true;$('#vApp').hidden=false;
  sb.from('cp_formules').select('*').order('ordre').then(({data})=>{if(data){formules=data;LS.set('cp-formules',data)}});
  await Promise.all([
    sb.rpc('am_suis_admin').then(({data})=>{admin=!!data;$$('.adm').forEach(b=>b.hidden=!admin)},()=>{}),
    loadMembres().catch(()=>{membres=LS.get('cp-membres:'+me.id,[])})]);
  if(!membres.length){cur=null;$('#hNom').textContent='Commerce Pro';$('#hSub').textContent=me.nom;$$('.com').forEach(b=>b.hidden=true);
    if(admin){$('#hSub').textContent=me.nom+' · Fournisseur';show('admin');return}
    if(user.email?.endsWith('@'+DOM_VENDEUR)){show('creer');$('#nGo').hidden=true;$('#nNom').hidden=true;say('Ce compte vendeur est désactivé ou n\'est rattaché à aucun commerce. Contactez le propriétaire.',1,'#mN')}
    else show('creer');return}
  $$('.com').forEach(b=>b.hidden=false);
  choose(LS.get('cp-cur',null));flush();
}
function showLogin(){if(chan){sb.removeChannel(chan);chan=null}cur=null;membres=[];$('#vApp').hidden=true;$('#vPw').hidden=true;$('#vLogin').hidden=false}

/* ---------- événements ---------- */
$('#segIn').onclick=()=>{$('#fIn').hidden=false;$('#fUp').hidden=true;$('#segIn').setAttribute('aria-pressed',true);$('#segUp').setAttribute('aria-pressed',false);say('',0,'#mLogin')};
$('#segUp').onclick=()=>{$('#fIn').hidden=true;$('#fUp').hidden=false;$('#segIn').setAttribute('aria-pressed',false);$('#segUp').setAttribute('aria-pressed',true);say('',0,'#mLogin')};
$('#fIn').onsubmit=async e=>{e.preventDefault();const id=$('#inId').value.trim().toLowerCase();const email=id.includes('@')?id:`${id}@${DOM_VENDEUR}`;
  say('Connexion…',0,'#mLogin');const {data,error}=await sb.auth.signInWithPassword({email,password:$('#inPw').value});
  if(error)return say(errTxt(error),1,'#mLogin');$('#inPw').value='';say('',0,'#mLogin');startApp(data.user)};
$('#fUp').onsubmit=async e=>{e.preventDefault();const email=$('#upMail').value.trim().toLowerCase(),pw=$('#upPw').value;
  say('Création du commerce…',0,'#mLogin');
  try{await callFn({action:'inscription',nom:$('#upNom').value,commerce:$('#upCom').value,email,motdepasse:pw})}catch(err){return say(errTxt(err),1,'#mLogin')}
  const {data,error}=await sb.auth.signInWithPassword({email,password:pw});if(error)return say(errTxt(error),1,'#mLogin');startApp(data.user)};
$('#logout').onclick=async()=>{if(outbox.length&&!navigator.onLine)return alert('Des saisies attendent la connexion : reconnectez-vous à Internet avant de vous déconnecter.');await sb.auth.signOut();LS.set('cp-cur',null);showLogin()};
$('#tabs').onclick=e=>{const b=e.target.closest('[data-v]');if(b)show(b.dataset.v)};
$('#comSel').onchange=e=>choose(e.target.value);
$('#dlgX').onclick=()=>$('#dlg').close();
$$('.dprev').forEach(b=>b.onclick=()=>goDate(shift(date,-1)));$$('.dnext').forEach(b=>b.onclick=()=>goDate(shift(date,1)));
$$('.dtoday').forEach(b=>b.onclick=()=>goDate(today()));$$('.dinp').forEach(i=>i.onchange=e=>goDate(e.target.value));
// vendre
$('#vq').oninput=renderProds;
$('#vq').onkeydown=e=>{if(e.key!=='Enter')return;e.preventDefault();const q=e.target.value.trim().toLowerCase();if(!q)return;
  const p=produits.find(x=>x.actif&&(x.code||'').toLowerCase()===q)||(()=>{const l=produits.filter(x=>x.actif&&x.nom.toLowerCase().includes(q));return l.length===1?l[0]:null})();
  if(p){ajouter(p.id);e.target.value='';renderProds()}};
$('#vcats').onclick=e=>{const b=e.target.closest('[data-cat]');if(!b)return;catSel=b.dataset.cat;renderVendre()};
$('#vprods').onclick=e=>{const b=e.target.closest('[data-p]');if(b)ajouter(b.dataset.p)};
$('#vlignes').onclick=e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.m!=null){const l=panier[+d.m];l.q=Math.max(+l.q-1,0);if(!l.q)panier.splice(+d.m,1)}else if(d.pl!=null)panier[+d.pl].q=+panier[+d.pl].q+1;else if(d.x!=null)panier.splice(+d.x,1);else return;
  savePanier();renderPanier()};
$('#vlignes').onchange=e=>{const i=e.target.dataset.q;if(i==null)return;const q=+e.target.value;if(q>0)panier[+i].q=q;else panier.splice(+i,1);savePanier();renderPanier()};
['#vrem','#vrecu'].forEach(s=>$(s).oninput=majTotal);$('#vmode').onchange=majTotal;
$('#vcli').onchange=e=>{if(e.target.value!=='+')return;e.target.value='';
  dlg('Nouveau client','<form id="ncF"><div class="f"><label for="ncN">Nom</label><input id="ncN" required></div><div class="f"><label for="ncT">Téléphone</label><input id="ncT" inputmode="tel"></div><button class="pri">Ajouter</button></form>');
  $('#ncN').focus();$('#ncF').onsubmit=ev=>{ev.preventDefault();const id=nouveauClient($('#ncN').value,$('#ncT').value);$('#dlg').close();renderClientsSel();$('#vcli').value=id}};
$('#vok').onclick=valider;$('#vvider').onclick=()=>{panier=[];savePanier();renderPanier()};
$('#vgo').onclick=()=>$('#panierBox').scrollIntoView({behavior:'smooth'});
// journal et dépenses : suppression, reçu
document.addEventListener('click',e=>{
  const b=e.target.closest('.del');
  if(b){if(b.dataset.c!=='1'){b.dataset.c='1';b.textContent='Confirmer';b.classList.add('red');return}
    const row=(J[b.dataset.t]||[]).find(x=>x.id===b.dataset.id);if(row)supprimer(b.dataset.t,row);return}
  const r=e.target.closest('.recu');if(r){const v=(J.cp_ventes||[]).find(x=>x.id===r.dataset.id);if(v)ouvrirRecu(v)}
});
// stock
$('#sq').oninput=renderStock;$('#sf').onchange=renderStock;$('#sAdd').onclick=()=>ficheProduit(null);$('#sExp').onclick=exporterStock;
$('#sImp').onclick=()=>$('#sFile').click();$('#sFile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)importer(f)};
$('#sTable').onclick=e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.edit)ficheProduit(P(d.edit));else if(d.ent)ficheEntree(P(d.ent),false);else if(d.perte)ficheEntree(P(d.perte),true)};
// clients
$('#cForm').onsubmit=e=>{e.preventDefault();nouveauClient($('#cNom').value,$('#cTel').value);$('#cNom').value='';$('#cTel').value='';say('Client ajouté.',0,'#mC')};
$('#cq').oninput=renderClients;$('#cDus').onchange=renderClients;
$('#cTable').onclick=e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.reg)ficheReglement(C(d.reg));else if(d.hist)ficheHistorique(C(d.hist));
  else if(d.rel){const c=C(d.rel);open(waUrl(c.tel,`Bonjour ${c.nom}, sauf erreur de notre part, vous nous devez ${fmt(soldes[c.id])} F. Merci de passer régler quand vous pourrez. ${cur.nom}${cur.tel?' ('+cur.tel+')':''}`),'_blank')}};
// dépenses
$('#dCat').innerHTML=CATS_DEP.map(c=>`<option>${c}</option>`).join('');
$('#dForm').onsubmit=e=>{e.preventDefault();if(bloque('#mD'))return;const m=Math.round(+$('#dMt').value);if(!(m>0))return say('Montant invalide.',1,'#mD');
  const j=date>today()?today():date;
  queue('cp_depenses',{id:uuid(),commerce_id:cur.id,jour:j,t:new Date().toISOString(),libelle:$('#dLib').value.trim(),categorie:$('#dCat').value,montant:m,de_caisse:$('#dCaisse').checked});
  $('#dLib').value='';$('#dMt').value='';say(`Dépense de ${fmt(m)} F enregistrée au ${dateFr(j)}.`,0,'#mD')};
// rapports
$('#rGo').onclick=loadRapport;$('#rXls').onclick=exporterRapport;
$$('[data-per]').forEach(b=>b.onclick=()=>periode(b.dataset.per));
// réglages
$('#gCom').onsubmit=async e=>{e.preventDefault();const row={nom:$('#gNom').value.trim(),tel:$('#gTel').value.trim()||null,adresse:$('#gAdr').value.trim()||null,ticket:$('#gTicket').value.trim()||null};
  const {error}=await sb.from('cp_commerces').update(row).eq('id',cur.id);if(error)return say(errTxt(error),1,'#mG');
  Object.assign(cur,row);LS.set('cp-membres:'+me.id,membres);renderComSel();render();say('Enregistré.',0,'#mG')};
$('#gComs').onclick=e=>{const b=e.target.closest('[data-com]');if(b){choose(b.dataset.com);show('vendre')}};
$('#gNewBtn').onclick=async()=>{const nom=$('#gNew').value.trim();if(!nom)return say('Donnez un nom au nouveau commerce.',1,'#mG');
  const {data,error}=await sb.rpc('cp_nouveau_commerce',{nom});if(error)return say(errTxt(error),1,'#mG');
  $('#gNew').value='';await loadMembres();choose(data);show('reglages');say('Commerce créé. Ajoutez-y ses produits et ses vendeurs.',0,'#mG')};
$('#gVForm').onsubmit=async e=>{e.preventDefault();say('Création…',0,'#mVd');
  try{await callFn({action:'creer_vendeur',commerce_id:cur.id,nom:$('#vNom').value,identifiant:$('#vId').value,motdepasse:$('#vPw').value})}catch(err){return say(errTxt(err),1,'#mVd')}
  say(`Vendeur créé. Il se connecte avec l'identifiant « ${$('#vId').value.trim().toLowerCase()} » et son code.`,0,'#mVd');$('#vNom').value='';$('#vId').value='';$('#vPw').value='';loadReglages()};
$('#gVend').onclick=async e=>{const b=e.target.closest('button');if(!b)return;
  try{if(b.dataset.pw){const pw=prompt('Nouveau code d\'accès (6 caractères minimum) :');if(!pw)return;await callFn({action:'mot_de_passe',commerce_id:cur.id,user_id:b.dataset.pw,motdepasse:pw});say('Code changé.',0,'#mVd')}
    else if(b.dataset.act){await callFn({action:'activer',commerce_id:cur.id,user_id:b.dataset.act,actif:b.dataset.on==='true'});loadReglages()}}
  catch(err){say(errTxt(err),1,'#mVd')}};
$('#gAbo').onclick=e=>{const b=e.target.closest('[data-payer]');if(!b)return;const f=formules.find(x=>x.code===b.dataset.payer);
  open(waUrl(FOURN.wa,`Bonjour, je souhaite payer l'abonnement Commerce Pro, formule ${f.nom} (${fmt(f.prix)} F/mois), pour « ${cur.nom} ». Compte : ${me.nom}. Voici la preuve de paiement :`),'_blank')};
// création du premier commerce (compte existant sans commerce)
$('#nGo').onclick=async()=>{const nom=$('#nNom').value.trim();if(!nom)return say('Donnez un nom.',1,'#mN');
  const {data,error}=await sb.rpc('cp_nouveau_commerce',{nom});if(error)return say(errTxt(error),1,'#mN');
  await loadMembres();$$('.com').forEach(b=>b.hidden=false);choose(data);show('stock')};
// administration
$('#aTable').onclick=async e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.prol)ficheProlonger(aClients.find(c=>c.proprietaire===b.dataset.prol));
  else if(b.dataset.susp){const {error}=await sb.rpc('cp_admin_suspendre',{p:b.dataset.susp,s:b.dataset.s==='true'});if(error)say(errTxt(error),1,'#mA');loadAdmin()}
  else if(b.dataset.del){const c=aClients.find(x=>x.proprietaire===b.dataset.del);if(!c)return;
    const t=prompt(`Supprimer définitivement le client « ${c.nom} » (${c.email}) ?\n\nSeront effacés : son ou ses commerces (${c.commerces||'aucun'}), ses vendeurs, ses produits, ventes, clients, dépenses, son abonnement et l'historique de ses paiements.\nCette action est définitive.\n\nTapez SUPPRIMER pour confirmer :`);
    if(t===null)return;if(t.trim().toUpperCase()!=='SUPPRIMER')return say('Suppression annulée : il fallait taper SUPPRIMER.',1,'#mA');
    b.disabled=true;say('Suppression en cours…',0,'#mA');
    try{const r=await callFn({action:'admin_supprimer_client',proprietaire:c.proprietaire});await loadAdmin();
      say(`Client « ${c.nom} » supprimé.`+(r.compte_supprime?'':' Son compte de connexion est gardé, car il est aussi client d\'Agence mobile Pro.'),0,'#mA')}
    catch(err){b.disabled=false;say('Suppression impossible : '+errTxt(err),1,'#mA')}}};

// première connexion : choix du mot de passe
$('#pwVoir').onchange=e=>{for(const i of ['#pw1','#pw2'])$(i).type=e.target.checked?'text':'password'};
$('#fPw').onsubmit=async e=>{e.preventDefault();
  const p1=$('#pw1').value.trim(),p2=$('#pw2').value.trim();
  if(!p1)return say('Tapez votre nouveau mot de passe.',1,'#mPw');
  if(p1.length<8)return say('Le mot de passe doit avoir au moins 8 caractères.',1,'#mPw');
  if(p1!==p2)return say('Les deux mots de passe ne sont pas identiques.',1,'#mPw');
  say('Enregistrement…',0,'#mPw');
  const {data,error}=await sb.auth.updateUser({password:p1,data:{doit_changer:false}});
  if(error){const m=error.message||'';return say(/same|different/i.test(m)?'Choisissez un mot de passe différent du mot de passe provisoire.':/weak|least|character|short/i.test(m)?'Mot de passe trop simple : utilisez au moins 8 caractères, avec des lettres et des chiffres.':/session|jwt|expired|missing/i.test(m)?'La connexion a expiré : reconnectez-vous avec le mot de passe provisoire.':'Enregistrement impossible : '+errTxt(error),1,'#mPw')}
  $('#fPw').reset();say('',0,'#mPw');startApp(data.user)};
// administration : créer le compte d'un client (mot de passe provisoire)
$('#aNouvBtn').onclick=()=>{$('#aNouv').hidden=false;$('#aNouvRes').innerHTML='';say('',0,'#mA');$('#anNom').focus()};
$('#anAnnul').onclick=()=>{$('#aNouv').reset();$('#aNouv').hidden=true};
$('#aNouv').onsubmit=async e=>{e.preventDefault();
  const nom=$('#anNom').value.trim(),commerce=$('#anCom').value.trim(),email=$('#anMail').value.trim().toLowerCase(),tel=$('#anTel').value;
  $('#anGo').disabled=true;say('Création du compte…',0,'#mA');
  let r;try{r=await callFn({action:'admin_creer_client',nom,commerce,email,tel})}catch(err){$('#anGo').disabled=false;return say(errTxt(err),1,'#mA')}
  $('#anGo').disabled=false;$('#aNouv').reset();$('#aNouv').hidden=true;say('',0,'#mA');
  const lien=location.origin+location.pathname.replace(/index\.html$/,'');
  const msg=`Bonjour ${nom}, votre compte Commerce Pro est prêt.\n\n1. Ouvrez l'appli : ${lien}\n2. Connectez-vous avec :\n   E-mail : ${r.email}\n   Mot de passe provisoire : ${r.motdepasse}\n3. L'appli vous demandera de choisir votre propre mot de passe.\n\n`+
    (r.fin?`Votre essai gratuit court jusqu'au ${dateFr(r.fin)}. `:'')+`Je reste disponible pour vous aider à mettre vos produits et vos vendeurs.\n${me.nom}`;
  $('#aNouvRes').innerHTML=`<div class="panier" style="position:static;margin:0 0 20px;max-width:640px"><h3 style="margin-top:0">Compte créé pour ${esc(nom)}</h3>
    <p>E-mail : <b>${esc(r.email)}</b><br>Mot de passe provisoire : <b style="font-size:22px;letter-spacing:.05em">${esc(r.motdepasse)}</b></p>
    <p class="mut">Notez-le ou envoyez-le maintenant : il ne sera plus affiché.</p>
    <div class="actions" style="margin-bottom:0">${r.whatsapp?'<button class="wa" id="anWa">Envoyer par WhatsApp</button>':''}<button id="anCopie">Copier le message</button><button id="anMailBtn">E-mail</button></div></div>`;
  if(r.whatsapp)$('#anWa').onclick=()=>open(waUrl(r.whatsapp,msg),'_blank');
  $('#anCopie').onclick=async()=>{try{await navigator.clipboard.writeText(msg);say('Message copié : collez-le dans WhatsApp ou dans un SMS.',0,'#mA')}catch(_){say('Copie impossible : notez le mot de passe affiché.',1,'#mA')}};
  $('#anMailBtn').onclick=()=>{location.href='mailto:'+r.email+'?subject='+encodeURIComponent('Votre compte Commerce Pro')+'&body='+encodeURIComponent(msg)};
  loadAdmin()};

/* ---------- démarrage ---------- */
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){
  const avait=!!navigator.serviceWorker.controller;let recharge=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(avait&&!recharge&&!outbox.length){recharge=true;location.reload()}});
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>r.update()).catch(()=>{});
}
sb.auth.onAuthStateChange(ev=>{if(ev==='SIGNED_OUT')showLogin()});
sb.auth.getSession().then(({data})=>{if(data.session)startApp(data.session.user);else showLogin()}).catch(()=>showLogin());
setTimeout(()=>{if($('#vLogin').hidden&&$('#vApp').hidden&&$('#vPw').hidden)showLogin()},6000);

/* ---------- documents (administration) ---------- */
{const lien=new URL('Guide-utilisateurs.pdf',location.href).href;$('#aGuideLien').textContent=lien;
 $('#aGuideCopie').onclick=async()=>{try{await navigator.clipboard.writeText(lien);$('#aGuideCopie').textContent='Copié ✓'}catch(e){prompt('Copiez le lien :',lien)}}}
