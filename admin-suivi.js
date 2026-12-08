// ============================================================
// SUIVI DE LA VIE DE L'ÉGLISE : tableau de bord, courbe, irréguliers, cohérence, admissibles,
// clôture de session, anciens et diplômés, parcours d'une personne, relances WhatsApp.
// Chargé après admin.html et admin-plus.js (utilise : $, db, P, LA, LB, esc, norm, iso, nomc, RP, cur, onglet).
// ============================================================
const IND = '243'; // indicatif pays pour WhatsApp quand le numéro commence par 0 (RDC). À changer si besoin.
document.head.appendChild(Object.assign(document.createElement('style'), { textContent: '.cards{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.kc{background:#fff;border-left:4px solid #17a2b8;border-radius:8px;padding:8px 12px;min-width:120px;font-size:12px}.kc b{display:block;font-size:22px;color:#006070}a.wa{background:#25d366;color:#fff;border-radius:6px;padding:4px 8px;text-decoration:none;font-size:12px;font-weight:bold}details{background:#fff;border-radius:8px;padding:6px 10px;margin:6px 0;font-size:13px}' }));
let DN = null, DNt = 0, LAST = [], CB = null, ARCH = [];
const suivi = n => { onglet('plus'); return ({ dash: vDash, courbe: vCourbe, irr: vIrr, coh: vCoh, adm: vAdm, clot: vClot, anc: vAnc })[n](); };

// ---- données (chargées une fois, rafraîchies après 60 s) ----
async function pg(t, cols, ord) {
    let o = 0, r = [];
    for (;;) {
        let q = db.from(t).select(cols); ord.forEach(c => q = q.order(c));
        const { data, error } = await q.range(o, o + 999); if (error) throw error;
        r = r.concat(data); if (data.length < 1000) return r; o += 1000;
    }
}
async function dn(f) {
    if (DN && !f && Date.now() - DNt < 60000) return DN;
    if (!$('plus').hidden) $('plus').textContent = 'Chargement des données…';
    const k = ['participant_id', 'lecon_id', 'date_presence'];
    const [aff, mer, bap, ps, ss] = await Promise.all([
        pg('presences_affermissement', 'participant_id,lecon_id,date_presence,session_id', k), pg('presences_mercredi', 'participant_id,lecon_id,date_presence', k),
        pg('presences_bapteme', 'participant_id,lecon_id,date_presence', k), pg('participant_sessions', 'participant_id,session_id', ['participant_id', 'session_id']), pg('sessions_affermissement', '*', ['id'])]);
    DN = { aff, mer, bap, ps, ss }; DNt = Date.now(); return DN;
}
async function charge(f) { try { return await dn(f); } catch (e) { $('plus').textContent = 'Erreur : ' + e.message; return null; } }

// ---- WhatsApp et lignes de personnes ----
function wa(x, extra) {
    let t = String(x.telephone || '').replace(/\D/g, ''); if (!t) return '';
    if (t.startsWith('00')) t = t.slice(2); else if (t.startsWith('0')) t = IND + t.slice(1); else if (t.length <= 9) t = IND + t;
    const m = `Bonjour ${x.prenom}, c'est l'équipe de La Maison de Miséricorde. Nous avons remarqué votre absence ${extra || 'aux dernières séances'}. Tout va bien ? Nous vous attendons avec joie à la prochaine séance.`;
    return `<a class="wa" target="_blank" rel="noopener" href="https://wa.me/${t}?text=${encodeURIComponent(m)}">WhatsApp</a>`;
}
const ligneP = (x, d, w, extra) => `<div class="pr"><b>${esc(nomc(x))}</b> <span class="tag">${x.m === 'aff' ? 'Aff.' : 'Bap.'}</span> ${esc(x.telephone || 'sans n°')} ${d || ''} ${w ? wa(x, extra) : ''}</div>`;
const fl = l => ({ Mode: l.x.m === 'aff' ? 'Affermissement' : 'Baptême', Code: l.x.code, Prénom: l.x.prenom, Nom: l.x.nom, Postnom: l.x.postnom || '', Téléphone: l.x.telephone || '', Séances: l.n, 'Taux %': l.t });
function xl(nom) {
    if (!LAST.length) return alert("Rien à exporter : lance d'abord le calcul.");
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(LAST), nom.slice(0, 30)); XLSX.writeFile(wb, nom + '.xlsx');
}
const selSess = D => D.ss.slice().sort((a, b) => String(a.nom).localeCompare(String(b.nom))).map(s => `<option value="${s.id}" ${s.est_active ? 'selected' : ''}>${esc(s.nom)}${s.est_active ? ' (active)' : ''}${s.cloturee ? ' (clôturée)' : ''}</option>`).join('');

// ---- TABLEAU DE BORD ----
async function vDash() {
    const D = await charge(); if (!D) return;
    const ins = m => P.filter(x => x.m === m).length;
    const ligne = (n, rows, ni) => { const s = new Set(rows.map(r => r.date_presence)).size; return `<tr><td>${n}</td><td>${ni}</td><td>${s}</td><td>${rows.length}</td><td>${s ? (rows.length / s).toFixed(1) : '—'}</td><td>${s && ni ? Math.round(rows.length * 100 / (s * ni)) + ' %' : '—'}</td></tr>`; };
    const th = '<table class="m"><thead><tr><th></th><th>Inscrits</th><th>Séances</th><th>Présences</th><th>Moy./séance</th><th>Taux</th></tr></thead><tbody>';
    $('plus').innerHTML = `<h4>Tableau de bord</h4><div class="cards"><div class="kc"><b>${ins('aff')}</b>inscrits affermissement</div><div class="kc"><b>${ins('bap')}</b>inscrits baptême</div><div class="kc"><b>${D.aff.length + D.mer.length + D.bap.length}</b>présences au total</div></div>` +
        '<h4>Par mode</h4>' + th + ligne('Affermissement', D.aff, ins('aff')) + ligne('Mercredi', D.mer, ins('aff')) + ligne('Baptême', D.bap, ins('bap')) + '</tbody></table>' +
        '<h4>Affermissement par session</h4>' + th + D.ss.map(s => ligne(esc(s.nom) + (s.est_active ? ' (active)' : '') + (s.cloturee ? ' (clôturée)' : ''), D.aff.filter(x => x.session_id === s.id), D.ps.filter(p => p.session_id === s.id).length)).join('') + '</tbody></table>' +
        '<p><button onclick="DN=null;suivi(\'dash\')">Actualiser</button></p>';
}

// ---- COURBE DES PRÉSENCES ----
async function vCourbe() {
    const D = await charge(); if (!D) return;
    const L = [['Affermissement', D.aff, '#17a2b8'], ['Mercredi', D.mer, '#6f42c1'], ['Baptême', D.bap, '#fd7e14']];
    const dates = [...new Set(L.flatMap(l => l[1].map(r => r.date_presence)))].sort();
    if (!dates.length) { $('plus').textContent = 'Aucune présence enregistrée.'; return; }
    const cnt = L.map(([n, r]) => { const c = {}; r.forEach(x => c[x.date_presence] = (c[x.date_presence] || 0) + 1); return dates.map(d => c[d] || 0); });
    const W = 720, H = 280, mx = Math.max(1, ...cnt.flat()), X = i => 40 + i * (W - 60) / Math.max(1, dates.length - 1), Y = v => H - 30 - v * (H - 50) / mx;
    let s = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;background:#fff;border-radius:8px">`;
    for (let g = 0; g <= 4; g++) { const v = Math.round(mx * g / 4); s += `<line x1="40" x2="${W - 20}" y1="${Y(v)}" y2="${Y(v)}" stroke="#eee"/><text x="4" y="${Y(v) + 4}" font-size="11">${v}</text>`; }
    cnt.forEach((c, k) => { s += `<polyline fill="none" stroke="${L[k][2]}" stroke-width="2.5" points="${c.map((v, i) => X(i) + ',' + Y(v)).join(' ')}"/>` + c.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="4" fill="${L[k][2]}"><title>${L[k][0]} — ${dates[i]} : ${v}</title></circle>`).join(''); });
    const pas = Math.ceil(dates.length / 10);
    dates.forEach((d, i) => { if (i % pas === 0) s += `<text x="${X(i)}" y="${H - 10}" font-size="10" text-anchor="middle">${d.slice(5)}</text>`; });
    $('plus').innerHTML = '<h4>Courbe des présences par date</h4>' + s + '</svg><p>' + L.map(l => `<span class="tag" style="background:${l[2]};color:#fff">${l[0]}</span>`).join(' ') + '</p><p style="font-size:12px">Survole un point pour voir la date et le nombre de présents.</p>';
}

// ---- PARTICIPANTS IRRÉGULIERS ----
async function vIrr(n) {
    n = n || 3; const D = await charge(); if (!D) return; const out = [];
    [['aff', D.aff], ['bap', D.bap]].forEach(([m, rows]) => {
        const S = [...new Set(rows.map(r => r.date_presence))].sort(), A = new Map();
        rows.forEach(r => { const k = String(r.participant_id); (A.get(k) || A.set(k, new Set()).get(k)).add(r.date_presence); });
        P.filter(x => x.m === m && A.has(String(x.id))).forEach(x => { const a = A.get(String(x.id)); let c = 0; for (let i = S.length - 1; i >= 0 && !a.has(S[i]); i--) c++; if (c >= n) out.push({ x, c, der: [...a].sort().pop() }); });
    });
    out.sort((a, b) => b.c - a.c);
    LAST = out.map(o => ({ Mode: o.x.m === 'aff' ? 'Affermissement' : 'Baptême', Prénom: o.x.prenom, Nom: o.x.nom, Postnom: o.x.postnom || '', Téléphone: o.x.telephone || '', 'Séances manquées': o.c, 'Dernière présence': o.der }));
    $('plus').innerHTML = `<h4>Participants irréguliers</h4><div class="pr">Absents depuis au moins <select onchange="vIrr(+this.value)">${[2, 3, 4, 5].map(v => `<option ${v === n ? 'selected' : ''}>${v}</option>`).join('')}</select> séances consécutives <button onclick="xl('Irreguliers')">Excel</button></div><p>${out.length} personne(s) (déjà venues au moins une fois)</p>` +
        out.map(o => ligneP(o.x, `— ${o.c} séances manquées, dernière présence le ${o.der}`, 1)).join('');
}

// ---- CONTRÔLE DE COHÉRENCE ----
async function vCoh() {
    const D = await charge(); if (!D) return;
    const idA = new Set(P.filter(x => x.m === 'aff').map(x => String(x.id))), idB = new Set(P.filter(x => x.m === 'bap').map(x => String(x.id)));
    const lA = new Set(LA.map(l => l.id)), lB = new Set(LB.map(l => l.id)), today = iso(new Date());
    const nm = id => { const x = P.find(p => String(p.id) === String(id)); return x ? nomc(x) : 'inconnu ' + id; };
    const sec = (t, a) => `<details ${a.length ? 'open' : ''}><summary><b>${t}</b> — ${a.length}</summary>${a.slice(0, 40).map(s => '<div>• ' + s + '</div>').join('')}${a.length > 40 ? '<div>…</div>' : ''}</details>`;
    const orph = [], sl = [], dt = [];
    [['Affermissement', D.aff, idA, lA], ['Mercredi', D.mer, idA, lA], ['Baptême', D.bap, idB, lB]].forEach(([n, r, ids, ls]) => r.forEach(x => {
        if (!ids.has(String(x.participant_id))) orph.push(`${n} : participant ${esc(x.participant_id)} (${x.date_presence})`);
        if (!ls.has(x.lecon_id)) sl.push(`${n} : leçon inconnue, ${esc(nm(x.participant_id))} (${x.date_presence})`);
        if (x.date_presence > today || x.date_presence < '2020-01-01' || (n === 'Mercredi' && new Date(x.date_presence + 'T12:00:00').getDay() !== 3)) dt.push(`${n} : ${esc(nm(x.participant_id))} le ${x.date_presence}`);
    }));
    const used = new Set([...D.aff, ...D.mer, ...D.bap].map(r => r.lecon_id));
    const vides = [...LA.filter(l => l.type !== 'cote').map(l => [l, 'Aff./Mercredi']), ...LB.map(l => [l, 'Baptême'])].filter(([l]) => !used.has(l.id)).map(([l, m]) => esc(m + ' : ' + l.nom));
    const hasA = new Set([...D.aff, ...D.mer].map(r => String(r.participant_id))), hasB = new Set(D.bap.map(r => String(r.participant_id)));
    const sans = P.filter(x => !(x.m === 'aff' ? hasA : hasB).has(String(x.id))).map(x => esc(nomc(x) + ' (' + (x.m === 'aff' ? 'aff.' : 'bap.') + ', code ' + x.code + ')'));
    $('plus').innerHTML = '<h4>Contrôle de cohérence</h4>' + sec('Présences sans inscrit', orph) + sec('Présences sans leçon connue', sl) + sec('Dates suspectes (futur, avant 2020, mercredi hors mercredi)', dt) + sec('Leçons sans aucune présence', vides) + sec('Inscrits sans aucune présence', sans);
}

// ---- ADMISSIBLES À VALIDER ----
function calcAdm(D, mode, sid, seuil) {
    const rows = mode === 'bap' ? D.bap : D.aff.filter(r => r.session_id === sid), S = new Set(rows.map(r => r.date_presence)), A = new Map();
    rows.forEach(r => { const k = String(r.participant_id); (A.get(k) || A.set(k, new Set()).get(k)).add(r.date_presence); });
    const ids = new Set(D.ps.filter(s => s.session_id === sid).map(s => String(s.participant_id)));
    const membres = mode === 'bap' ? P.filter(x => x.m === 'bap') : P.filter(x => x.m === 'aff' && ids.has(String(x.id)));
    const L = membres.map(x => { const n = (A.get(String(x.id)) || new Set()).size; return { x, n, t: S.size ? Math.round(n * 100 / S.size) : 0 }; });
    return { S: S.size, ok: L.filter(l => l.t >= seuil).sort((a, b) => b.t - a.t), risque: L.filter(l => l.t < seuil).sort((a, b) => a.t - b.t) };
}
async function vAdm() {
    const D = await charge(); if (!D) return;
    $('plus').innerHTML = `<h4>Admissibles à valider</h4><div class="pr"><select id="am2" onchange="$('as').hidden=this.value==='bap'"><option value="aff">Affermissement</option><option value="bap">Baptême</option></select><select id="as">${selSess(D)}</select><label>Seuil <input id="ase" type="number" value="75" min="1" max="100" style="width:60px"> %</label><button onclick="rAdm()">Calculer</button><button onclick="xl('Admissibles')">Excel</button></div><div id="ar"></div>`;
}
function rAdm() {
    const m = $('am2').value, seuil = +$('ase').value, r = calcAdm(DN, m, $('as').value, seuil);
    LAST = [...r.ok.map(l => ({ Statut: 'Admissible', ...fl(l) })), ...r.risque.map(l => ({ Statut: 'En dessous du seuil', ...fl(l) }))];
    const li = (l, w) => ligneP(l.x, `— ${l.n}/${r.S} séances (${l.t} %)`, w, 'aux dernières séances');
    $('ar').innerHTML = r.S ? `<p>${r.S} séance(s) pour cette sélection · seuil ${seuil} %</p><h4 style="color:#28a745">Admissibles (${r.ok.length})</h4>${r.ok.map(l => li(l)).join('')}<h4 style="color:#dc3545">En dessous du seuil (${r.risque.length})</h4>${r.risque.map(l => li(l, 1)).join('')}` : '<p>Aucune séance enregistrée pour cette sélection.</p>';
}

// ---- CLÔTURE DE SESSION ----
async function vClot() {
    const D = await charge(); if (!D) return;
    $('plus').innerHTML = `<h4>Clôture de session</h4><p style="font-size:13px">Calcule le bilan d'une session d'affermissement, télécharge une sauvegarde Excel, puis archive la liste des validés (anciens et attestations). Aucune donnée n'est supprimée.</p><div class="pr"><select id="cs2">${selSess(D)}</select><label>Seuil <input id="cse" type="number" value="75" min="1" max="100" style="width:60px"> %</label><button onclick="bilan()">Calculer le bilan</button></div><div id="cr"></div>`;
}
function bilan() {
    const sid = $('cs2').value, seuil = +$('cse').value, s = DN.ss.find(x => x.id === sid); if (!s) return;
    const r = calcAdm(DN, 'aff', sid, seuil), pres = DN.aff.filter(x => x.session_id === sid).length, n = r.ok.length + r.risque.length;
    CB = { s, seuil, r, bilan: { session: s.nom, seuil, inscrits: n, seances: r.S, presences: pres, moyenne_par_seance: r.S ? +(pres / r.S).toFixed(1) : 0, valides: r.ok.length, non_valides: r.risque.length } };
    $('cr').innerHTML = `<div class="cards"><div class="kc"><b>${n}</b>inscrits</div><div class="kc"><b>${r.S}</b>séances</div><div class="kc"><b>${pres}</b>présences</div><div class="kc"><b>${r.ok.length}</b>validés</div><div class="kc"><b>${r.risque.length}</b>non validés</div></div>${s.cloturee ? '<p class="err">Cette session est déjà clôturée : une nouvelle clôture remplacera son archive.</p>' : ''}<button class="r" onclick="cloturer()">Télécharger la sauvegarde et clôturer</button><h4>Validés (${r.ok.length})</h4>` + r.ok.map(l => `<div>• ${esc(nomc(l.x))} — ${l.t} %</div>`).join('');
}
async function cloturer() {
    if (!CB) return; const { s, seuil, r, bilan } = CB;
    if (!confirm(`Clôturer la session « ${s.nom} » et archiver ${r.ok.length} validé(s) ?`)) return;
    LAST = [...r.ok.map(l => ({ Statut: 'Validé', ...fl(l) })), ...r.risque.map(l => ({ Statut: 'Non validé', ...fl(l) }))]; xl('Bilan_' + String(s.nom).replace(/\W+/g, '_'));
    const v = r.ok.map(l => ({ id: l.x.id, code: l.x.code, prenom: l.x.prenom, nom: l.x.nom, postnom: l.x.postnom || '', telephone: l.x.telephone || '', taux: l.t, presences: l.n, seances: r.S }));
    const d = await RP('admin_cloturer_session', { p_session: s.id, p_seuil: seuil, p_bilan: bilan, p_valides: v });
    if (d && d.status === 'ok') { alert('Session clôturée et archivée.'); DN = null; CB = null; vClot(); } else if (d) alert('Refusé : ' + d.status);
}

// ---- ANCIENS ET DIPLÔMÉS ----
async function vAnc() {
    ARCH = (await RP('admin_archives', {})) || [];
    $('plus').innerHTML = '<h4>Anciens et diplômés</h4><div class="pr"><input id="aq" placeholder="Rechercher un nom ou un code…" oninput="rAnc()"></div><div id="al"></div>'; rAnc();
}
function rAnc() {
    const q = norm($('aq').value).split(/\s+/).filter(Boolean);
    $('al').innerHTML = ARCH.map((a, i) => {
        const v = (a.valides || []).map((x, j) => [x, j]).filter(([x]) => q.every(w => norm(nomc(x) + ' ' + x.code).includes(w)));
        return (v.length || !q.length) ? `<details ${q.length ? 'open' : ''}><summary><b>${esc(a.session_nom)}</b> — clôturée le ${new Date(a.cloture_le).toLocaleDateString('fr-FR')} · ${(a.valides || []).length} validé(s) · seuil ${a.seuil} %</summary>${v.map(([x, j]) => `<div class="pr">${esc(nomc(x))} · ${esc(x.code)} · ${x.taux} % <button onclick="attestation(${i},${j})">Attestation PDF</button></div>`).join('')}</details>` : '';
    }).join('') || '<p>Aucune session archivée.</p>';
}
function attestation(i, j) {
    const a = ARCH[i], v = a.valides[j]; if (!window.jspdf) return alert('Le module PDF n\'est pas chargé. Recharge la page.');
    const d = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const ligne = (t, y, taille, gras, col) => { d.setFont('helvetica', gras ? 'bold' : 'normal'); d.setFontSize(taille); d.setTextColor(col || 60); d.text(t, 148.5, y, { align: 'center' }); };
    d.setDrawColor(0, 96, 112); d.setLineWidth(1.5); d.rect(8, 8, 281, 194);
    ligne('ATTESTATION', 50, 34, 1, 0); ligne('La Maison de Miséricorde certifie que', 80, 15);
    ligne(nomc(v).toUpperCase(), 104, 28, 1, 0); ligne(`a suivi avec assiduité la session « ${a.session_nom} »`, 126, 15);
    ligne(`et a validé son parcours (présence : ${v.taux} %, ${v.presences} séance(s) sur ${v.seances}).`, 138, 13);
    ligne('Fait le ' + new Date().toLocaleDateString('fr-FR'), 164, 12); ligne('La direction', 186, 12, 1); ligne('Code : ' + v.code, 196, 9);
    d.save('Attestation_' + String(nomc(v)).replace(/\W+/g, '_') + '.pdf');
}

// ---- PARCOURS D'UNE PERSONNE (bouton dans la fiche) ----
async function parcours() {
    if (!cur) return; const D = await charge(); if (!D) return;
    const arch = (await RP('admin_archives', {})) || [], me = norm(nomc(cur)), profils = P.filter(x => norm(nomc(x)) === me);
    const nm = id => (D.ss.find(s => s.id === id) || {}).nom || '?'; let h = '<h4>Parcours</h4>';
    profils.forEach(x => {
        h += `<div><b>${x.m === 'aff' ? 'Affermissement' : 'Baptême'}</b> (code ${esc(x.code)})</div>`;
        (x.m === 'bap' ? [['Baptême', D.bap]] : [['Affermissement', D.aff], ['Mercredi', D.mer]]).forEach(([n, r]) => { const d = r.filter(p => String(p.participant_id) === String(x.id)).map(p => p.date_presence).sort(); h += `<div>• ${n} : ${d.length} présence(s)${d.length ? ', du ' + d[0] + ' au ' + d[d.length - 1] : ''}</div>`; });
        if (x.m === 'aff') h += `<div>• Sessions : ${esc(D.ps.filter(p => String(p.participant_id) === String(x.id)).map(p => nm(p.session_id)).join(', ') || '—')}</div>`;
        arch.forEach(a => (a.valides || []).filter(v => String(v.id) === String(x.id)).forEach(v => h += `<div>✔ Validé : ${esc(a.session_nom)} (${v.taux} %)</div>`));
    });
    $('pc').innerHTML = h + (profils.length > 1 ? '<div><i>Même nom trouvé dans plusieurs modes : parcours regroupé.</i></div>' : '');
}
