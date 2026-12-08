// Fonctions avancées de l'administration : sessions, encadrants, import Excel, journal, fusion de doublons
const RP = async (f, a) => { const { data, error } = await db.rpc(f, a); if (error) { alert('Erreur : ' + error.message); return null; } return data; };
const nomc = x => [x.prenom, x.nom, x.postnom].filter(Boolean).join(' ');
const ok = d => d && d.status === 'ok' ? true : (d && alert('Refusé : ' + d.status), false);
function vue(n) { onglet('plus'); ({ sessions: vSessions, encadrants: vEnc, import: vImport, journal: vJournal, seance: vSeance })[n](); }

// ---- SESSIONS ----
async function vSessions() {
    const { data, error } = await db.from('sessions_affermissement').select('*').order('nom');
    if (error) { $('plus').textContent = 'Erreur : ' + error.message; return; }
    $('plus').innerHTML = '<h4>Sessions</h4><div class="pr"><input id="sn" placeholder="Nouvelle session"><button onclick="sAct(\'add\')">Créer</button></div>' +
        data.map(s => `<div class="pr" data-id="${s.id}"><input class="n" value="${esc(s.nom)}">${s.est_active ? '<span class="tag">ACTIVE</span>' : ''}<button onclick="sAct('rename',this)">Renommer</button><button onclick="sAct('active',this)">Activer</button><button class="r" onclick="sAct('delete',this)">Supprimer</button></div>`).join('');
}
async function sAct(a, b) {
    const r = b && b.parentNode; if (a === 'delete' && !confirm('Supprimer cette session ?')) return;
    const nom = a === 'add' ? $('sn').value.trim() : (r && r.querySelector('.n').value.trim());
    if ((a === 'add' || a === 'rename') && !nom) return;
    if (ok(await RP('admin_session', { p_action: a, p_id: r ? r.dataset.id : null, p_nom: nom || null }))) vSessions();
}

// ---- ENCADRANTS ----
async function vEnc() {
    const { data, error } = await db.from('encadrants').select('id,prenom,role,actif').order('prenom');
    if (error) { $('plus').textContent = 'Erreur : ' + error.message; return; }
    $('plus').innerHTML = '<h4>Comptes encadrants</h4>' + data.map(e => `<div class="pr" data-id="${e.id}" data-a="${e.actif}"><input class="n" value="${esc(e.prenom)}"><span class="tag">${esc(e.role)}</span><span class="tag" style="background:${e.actif ? '#28a745;color:#fff' : '#dc3545;color:#fff'}">${e.actif ? 'actif' : 'désactivé'}</span><button onclick="eAct('rename',this)">Renommer</button><button onclick="eAct('actif',this)">${e.actif ? 'Désactiver' : 'Activer'}</button><button class="r" onclick="eAct('delete',this)">Supprimer</button></div>`).join('');
}
async function eAct(a, b) {
    const r = b.parentNode; if (a === 'delete' && !confirm('Supprimer ce compte ?')) return;
    const v = a === 'rename' ? r.querySelector('.n').value.trim() : (a === 'actif' ? String(r.dataset.a !== 'true') : null);
    if (ok(await RP('admin_encadrant', { p_action: a, p_id: r.dataset.id, p_valeur: v }))) vEnc();
}

// ---- IMPORT EXCEL ----
let IMP = [];
function vImport() {
    IMP = [];
    $('plus').innerHTML = '<h4>Importer des inscrits (Excel)</h4><p style="font-size:13px">Colonnes reconnues : prénom, nom, postnom, téléphone, adresse, état civil, profession. Le code est généré automatiquement ; les personnes déjà inscrites (même prénom et nom) sont ignorées.</p><div class="pr"><select id="im"><option value="aff">Affermissement</option><option value="bap">Baptême</option></select><input type="file" id="if" accept=".xlsx,.xls,.csv" onchange="lireImport(this)"></div><div id="ip"></div>';
}
function lireImport(inp) {
    const f = inp.files[0]; if (!f) return; const rd = new FileReader();
    rd.onload = e => {
        const ws = XLSX.read(e.target.result, { type: 'array' }); const rows = XLSX.utils.sheet_to_json(ws.Sheets[ws.SheetNames[0]], { defval: '' });
        const K = { prenom: 'prenom', nom: 'nom', postnom: 'postnom', telephone: 'telephone', tel: 'telephone', adresse: 'adresse', etatcivil: 'etat_civil', profession: 'profession', telephoneurgence: 'telephone_urgence' };
        IMP = rows.map(r => { const o = {}; for (const k in r) { const m = K[norm(k).replace(/[^a-z]/g, '')]; if (m && String(r[k]).trim()) o[m] = String(r[k]).trim(); } return o; }).filter(o => o.nom && o.prenom);
        $('ip').innerHTML = `<p><b>${IMP.length}</b> ligne(s) valides (prénom et nom requis).</p><div style="font-size:13px">${IMP.slice(0, 5).map(o => '• ' + esc(nomc(o) + ' ' + (o.telephone || ''))).join('<br>')}${IMP.length > 5 ? '<br>…' : ''}</div><button onclick="lancerImport()">Importer ${IMP.length} inscrit(s)</button>`;
    };
    rd.readAsArrayBuffer(f);
}
async function lancerImport() {
    if (!IMP.length || !confirm('Importer ' + IMP.length + ' inscrit(s) ?')) return;
    $('ip').textContent = 'Import en cours…';
    const d = await RP('admin_import', { p_mode: $('im').value, p_rows: IMP });
    if (d && d.status === 'ok') { $('ip').innerHTML = `Créés : <b>${d.crees}</b> · Doublons ignorés : <b>${d.doublons}</b> · Erreurs : <b>${d.erreurs}</b>${d.message ? '<br><span class="err">' + esc(d.message) + '</span>' : ''}`; charger(); }
    else $('ip').textContent = 'Import refusé.';
}

// ---- JOURNAL ----
async function vJournal() {
    $('plus').textContent = 'Chargement…'; const L = await RP('admin_journal', { p_limit: 200 }); if (!L) return;
    const PI = new Map(P.map(x => [String(x.id), x]));
    const det = l => {
        const a = l.avant || {}, b = l.apres || {}, r = l.apres || l.avant || {}, pid = r.participant_id || (/^participants/.test(l.table_name) ? r.id : null), x = pid && PI.get(String(pid));
        const k = Object.keys({ ...a, ...b }).filter(c => c !== 'updated_at' && JSON.stringify(a[c]) !== JSON.stringify(b[c]));
        return (x ? '<b>' + esc(nomc(x)) + '</b> — ' : '') + esc(k.map(c => c + ': ' + (a[c] ?? '∅') + ' → ' + (b[c] ?? '∅')).join(' · ')).slice(0, 300);
    };
    $('plus').innerHTML = '<h4>Journal (200 dernières modifications)</h4><div class="tw"><table><thead><tr><th>Date</th><th>Qui</th><th>Action</th><th>Table</th><th>Détail</th></tr></thead><tbody>' +
        L.map(l => `<tr><td>${new Date(l.created_at).toLocaleString('fr-FR')}</td><td>${esc(l.admin_email)}</td><td>${l.action}</td><td>${esc(l.table_name)}</td><td style="white-space:normal">${det(l)}</td></tr>`).join('') + '</tbody></table></div>';
}

// ---- FUSION DE DOUBLONS ----
async function fusion() {
    const c = prompt('Code du dossier À GARDER (le dossier ouvert sera supprimé, ses présences et côtes transférées) :'); if (!c) return;
    const k = P.find(x => x.m === cur.m && String(x.code).trim().toLowerCase() === c.trim().toLowerCase());
    if (!k || k === cur) return alert('Dossier introuvable dans le même mode.');
    if (!confirm(`Fusionner ${nomc(cur)} (${cur.code}) DANS ${nomc(k)} (${k.code}) ?\nLe premier sera supprimé.`)) return;
    if (ok(await RP('admin_fusion', { p_mode: cur.m, p_keep: k.id, p_drop: cur.id }))) { $('fiche').hidden = true; await charger(); alert('Fusion terminée.'); }
}

// ---- DÉPLACER UNE SÉANCE ENTIÈRE ----
function vSeance() {
    $('plus').innerHTML = '<h4>Déplacer une séance entière</h4><p style="font-size:13px">Choisis le mode, la leçon, puis la date à déplacer : toutes ses présences passent à la nouvelle date (et/ou à une autre leçon). Les personnes qui ont déjà une présence à la destination sont ignorées.</p>' +
        '<div class="pr"><select id="sm" onchange="majSM()"><option value="aff">Affermissement</option><option value="mer">Mercredi</option><option value="bap">Baptême</option></select><select id="sl" onchange="majSD()"></select><select id="sd"></select></div>' +
        '<div class="pr"><label>Nouvelle date <input type="date" id="snd"></label><label>Nouvelle leçon <select id="snl"></select></label><button onclick="deplacer()">Déplacer</button></div><div id="sr" style="padding:6px 0"></div>';
    majSM();
}
function majSM() { const m = $('sm').value; $('sl').innerHTML = opts(m); $('snl').innerHTML = '<option value="">(même leçon)</option>' + opts(m); majSD(); }
async function majSD() {
    const m = $('sm').value, l = $('sl').value, c = {}; let o = 0;
    if (!l) { $('sd').innerHTML = '<option value="">Aucune leçon</option>'; return; }
    for (;;) {
        const { data, error } = await db.from(T[m]).select('date_presence').eq('lecon_id', l).range(o, o + 999);
        if (error) { alert('Erreur : ' + error.message); return; }
        data.forEach(r => c[r.date_presence] = (c[r.date_presence] || 0) + 1);
        if (data.length < 1000) break; o += 1000;
    }
    $('sd').innerHTML = Object.keys(c).sort().map(d => `<option value="${d}">${d} — ${c[d]} présence(s)</option>`).join('') || '<option value="">Aucune présence</option>';
}
async function deplacer() {
    const m = $('sm').value, l = $('sl').value, d = $('sd').value, nl = $('snl').value, nd = $('snd').value;
    if (!l || !d || (!nl && !nd)) return alert('Choisis la séance à déplacer et une nouvelle date ou une nouvelle leçon.');
    if (!confirm(`Déplacer toutes les présences du ${d}${nd ? ' vers le ' + nd : ''}${nl ? ' (leçon : ' + $('snl').selectedOptions[0].text + ')' : ''} ?`)) return;
    const r = await RP('admin_deplacer_seance', { p_mode: m, p_lecon: l, p_date: d, p_new_lecon: nl || null, p_new_date: nd || null });
    if (r && r.status === 'ok') { $('sr').innerHTML = `<b>${r.deplaces}</b> présence(s) déplacée(s)${r.ignores ? ` · <b>${r.ignores}</b> ignorée(s) (déjà présentes à la destination)` : ''}`; majSD(); }
    else if (r) alert(r.status === 'identique' ? 'Rien à changer.' : 'Refusé : ' + r.status);
}
