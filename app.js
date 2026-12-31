'use strict';
const PROVA = '2027-04-11', CHAVE = 'guia-tst-uem-v1', LETRAS = 'ABCDE';
const $ = s => document.querySelector(s), tela = $('#tela');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/* ---------- dados e progresso ---------- */
let Q = [], porId = {}, C = { temas: [], resumos: {}, cartoes: [], indice: {} }, versao = '', ultimaBusca = 0;
const vazio = () => ({ resp: {}, blocos: [], atual: null, cartoes: {}, plano: null, feitos: {}, check: {}, versao: '' });
let S = vazio();
try { S = Object.assign(vazio(), JSON.parse(localStorage.getItem(CHAVE) || '{}')); } catch { /* começa vazio */ }
function salvar() {
  try { localStorage.setItem(CHAVE, JSON.stringify(S)); }
  catch { avisar('Não foi possível salvar o progresso neste navegador.'); }
}
async function carregar(primeira) {
  const pega = async u => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw Error(u); return r.json(); };
  const [q, c] = await Promise.all([pega('dados/questoes.json'), pega('dados/conteudo.json')]);
  ultimaBusca = Date.now();
  if (q.versao === versao) return false;
  Q = q.questoes; porId = Object.fromEntries(Q.map(x => [x.id, x])); C = c; C.indice ||= {}; NORMAS = {}; versao = q.versao;
  if (S.versao && S.versao !== versao) {
    const novas = q.total - (S.total || 0);
    avisar(novas > 0 ? `Banco atualizado: ${plural(novas, 'questão nova', 'questões novas')}.` : 'Conteúdo atualizado.');
  }
  if (S.versao !== versao) migrarFeitos();
  S.versao = versao; S.total = q.total; salvar();
  return !primeira;
}

/* ---------- datas ---------- */
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const data = s => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d, 12); };
const hoje = () => iso(new Date());
const somar = (s, n) => { const d = data(s); d.setDate(d.getDate() + n); return iso(d); };
const distancia = (a, b) => Math.round((data(b) - data(a)) / 864e5);
const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const curta = s => { const d = data(s); return `${SEM[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
const relogio = s => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

/* ---------- estatísticas ---------- */
const ultima = id => (S.resp[id] || []).at(-1);
const doTema = t => Q.filter(q => q.norma === t);
function numeros(qs) {
  const f = qs.filter(q => ultima(q.id)), ok = f.filter(q => ultima(q.id).ok);
  return { total: qs.length, feitas: f.length, certas: ok.length, pct: f.length ? Math.round(100 * ok.length / f.length) : 0 };
}
const temaDe = id => C.temas.find(t => t.id === id) || { id, t: '' };
const NOVOS_DIA = 20; // cartões inéditos por dia na revisão geral; ao estudar um tema não há limite
const novosRestam = () => Math.max(0, NOVOS_DIA - (S.novos?.d === hoje() ? S.novos.n : 0));
const ineditos = t => C.cartoes.filter(c => (!t || c.n === t) && !S.cartoes[c.id]);
const vencidos = t => C.cartoes.filter(c => (!t || c.n === t) && S.cartoes[c.id]?.prox <= hoje());
const cartoesHoje = t => [...vencidos(t), ...(t ? ineditos(t) : embaralhar(ineditos()).slice(0, novosRestam()))];

/* ---------- interface básica ---------- */
let tAviso;
function avisar(m) { const a = $('#aviso'); a.textContent = m; a.classList.add('on'); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('on'), 4200); }
function perguntar(titulo, texto, sim, nao = 'Voltar') {
  const d = $('#dialogo');
  d.innerHTML = `<form method="dialog"><h2>${esc(titulo)}</h2><p>${esc(texto)}</p><div class="linha"><button class="bt cheio" value="sim">${esc(sim)}</button><button class="bt" value="nao">${esc(nao)}</button></div></form>`;
  d.returnValue = ''; d.showModal();
  return new Promise(r => d.addEventListener('close', () => r(d.returnValue === 'sim'), { once: true }));
}
const bolhas = qs => `<span class="bolhas" aria-hidden="true">${qs.map(q => { const u = ultima(q.id); return `<i class="${u ? (u.ok ? 'c' : 'e') : ''}"></i>`; }).join('')}</span>`;

/* ---------- início ---------- */
function vInicio() {
  const n = numeros(Q), dias = distancia(hoje(), PROVA), hj = hoje(), venc = cartoesHoje().length;
  const agenda = S.plano ? cronograma().filter(d => d.data === hj) : [];
  const prox = S.plano ? cronograma().find(d => d.data > hj) : null;
  return `
  <div class="dupla">
    <section class="folha">
      <p class="leve">${dias > 1 ? 'Faltam' : dias === 1 ? 'Falta' : 'Prova objetiva'}</p>
      <p><span class="dias num">${dias > 0 ? dias : dias === 0 ? 'É hoje' : 'Realizada'}</span> ${dias > 0 ? (dias === 1 ? 'dia para a prova' : 'dias para a prova') : ''}</p>
      <p class="leve">11 de abril de 2027, 14h. São 40 questões em 4 horas, e a nota mínima é 6,00: 24 acertos.</p>
      <div class="linha">${S.atual ? '<a class="bt cheio" href="#/bloco">Continuar o bloco aberto</a>' : '<a class="bt cheio" href="#/questoes">Resolver questões</a>'}</div>
    </section>
    <section class="folha">
      <h2>Para hoje</h2>
      ${!S.plano ? '<p>Informe quando você começa e em que dias estuda. O cronograma se ajusta até a prova.</p><div class="linha"><a class="bt" href="#/plano">Montar meu cronograma</a></div>'
        : agenda.length ? agenda[0].tarefas.map(t => tarefaHtml(t)).join('') : `<p>Nada marcado para hoje.${prox ? ` A próxima sessão é ${curta(prox.data)}.` : ''}</p>`}
      <p class="leve">${venc ? `<a href="#/cartoes">${plural(venc, 'cartão', 'cartões')} para revisar hoje</a>` : 'Nenhum cartão para revisar hoje.'}</p>
    </section>
  </div>
  <section class="folha">
    <div class="linha entre"><h1>Sua folha de respostas</h1><p class="num leve">${n.feitas} de ${n.total} respondidas${n.feitas ? `, ${n.pct}% de acerto` : ''}</p></div>
    <div class="legenda"><span class="bolhas"><i></i>não feita</span><span class="bolhas"><i class="c"></i>certa</span><span class="bolhas"><i class="e"></i>errada na última vez</span></div>
    <div class="gab">${C.temas.filter(t => doTema(t.id).length).map(t => { const qs = doTema(t.id), x = numeros(qs); return `<a class="gab-l" href="#/tema/${t.id}" aria-label="${t.id}, ${esc(t.t)}: ${x.certas} certas de ${x.feitas} respondidas, ${x.total} no total"><b>${t.id}</b>${bolhas(qs)}<span class="num pq leve">${x.feitas ? x.pct + '%' : ''}</span></a>`; }).join('')}</div>
  </section>
  <p class="pq leve">Material de estudo independente, sem vínculo com a UEM. Questões inéditas, elaboradas a partir das normas do Edital 485/2026-PRH. Confira datas e retificações em <a href="https://www.uem.br/concurso" rel="noopener">uem.br/concurso</a>.</p>`;
}

/* ---------- questões: montar bloco ---------- */
let filtro = { temas: new Set(), qtd: '10', quais: 'todas' };
function candidatas() {
  return Q.filter(q => (!filtro.temas.size || filtro.temas.has(q.norma)) &&
    (filtro.quais === 'todas' || (filtro.quais === 'novas' ? !ultima(q.id) : ultima(q.id) && !ultima(q.id).ok)));
}
const embaralhar = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const menosFeitas = a => embaralhar(a).sort((x, y) => (S.resp[x.id]?.length || 0) - (S.resp[y.id]?.length || 0));
function vQuestoes() {
  const erradas = Q.filter(q => ultima(q.id) && !ultima(q.id).ok).length;
  const ficha = (nome, valor, rot, marcada, tipo = 'radio') => `<label class="ficha"><input type="${tipo}" name="${nome}" value="${valor}" ${marcada ? 'checked' : ''}><span>${rot}</span></label>`;
  const c = candidatas().length;
  return `<div class="linha entre"><h1>Questões</h1><button class="bt" data-a="pdf" data-o="questoes">Exportar em PDF</button></div>
  ${S.atual ? `<section class="folha"><div class="linha entre"><p><b>Você tem um bloco aberto:</b> ${esc(S.atual.titulo)}, ${Object.keys(S.atual.resp).length} de ${S.atual.ids.length} respondidas.</p><a class="bt cheio" href="#/bloco">Continuar</a></div></section>` : ''}
  <div class="dupla">
    <section class="folha">
      <h2>Simulado</h2>
      <p>40 questões como na prova: 38 específicas e 2 do ECA, com 4 horas no relógio. Cada acerto vale 0,25.</p>
      <div class="linha"><button class="bt cheio" data-a="simulado">Começar simulado</button></div>
    </section>
    <section class="folha">
      <h2>Rever o que errei</h2>
      <p>${erradas ? `${plural(erradas, 'questão está errada', 'questões estão erradas')} na sua última tentativa.` : 'As questões que você errar ficam guardadas aqui.'}</p>
      <div class="linha"><button class="bt" data-a="erradas" ${erradas ? '' : 'disabled'}>Refazer as erradas</button></div>
    </section>
  </div>
  <form class="folha" id="montar">
    <h2>Treino</h2>
    <p class="leve">O gabarito comentado aparece quando você finaliza o bloco.</p>
    <fieldset><legend>Quais questões</legend><div class="fichas">${ficha('quais', 'todas', 'Todas', filtro.quais === 'todas')}${ficha('quais', 'novas', 'Ainda não feitas', filtro.quais === 'novas')}${ficha('quais', 'erradas', 'Só as que errei', filtro.quais === 'erradas')}</div></fieldset>
    <fieldset><legend>Quantas</legend><div class="fichas">${['10', '20', '40', 'todas'].map(v => ficha('qtd', v, v === 'todas' ? 'Todas' : v, filtro.qtd === v)).join('')}</div></fieldset>
    <fieldset><legend>Temas <span class="leve pq">(sem marcar nenhum, entram todos)</span></legend><div class="fichas">${C.temas.filter(t => doTema(t.id).length).map(t => ficha('tema', t.id, `${t.id} <span class="num pq">${doTema(t.id).length}</span>`, filtro.temas.has(t.id), 'checkbox')).join('')}</div></fieldset>
    <div class="linha"><button class="bt cheio" id="btTreino" ${c ? '' : 'disabled'}>${rotTreino(c)}</button></div>
  </form>
  ${S.blocos.length ? `<section class="folha"><h2>Blocos feitos</h2><div class="lista">${S.blocos.slice().reverse().slice(0, 15).map(b => `<a href="#/correcao/${b.id}"><span><b>${esc(b.titulo)}</b><br><span class="pq leve">${new Date(b.fim).toLocaleDateString('pt-BR')}, ${relogio((b.fim - b.ini) / 1000)}</span></span><span class="num">${b.ok} de ${b.ids.length}</span></a>`).join('')}</div></section>` : ''}`;
}
const rotTreino = c => !c ? 'Nenhuma questão com esse filtro' : `Começar com ${plural(filtro.qtd === 'todas' ? c : Math.min(c, +filtro.qtd), 'questão', 'questões')}`;
async function abrirBloco(titulo, tipo, qs) {
  if (S.atual && !await perguntar('Descartar o bloco aberto?', `As respostas de "${S.atual.titulo}" ainda não foram corrigidas e serão perdidas.`, 'Descartar e começar outro')) return;
  S.atual = { titulo, tipo, ids: qs.map(q => q.id), resp: {}, pos: 0, ini: Date.now(), limite: tipo === 'simulado' ? 4 * 3600 : 0 };
  salvar(); ir('#/bloco');
}
function montarSimulado() {
  const eca = menosFeitas(Q.filter(q => q.norma === 'ECA')).slice(0, 2);
  const temas = C.temas.filter(t => t.id !== 'ECA' && doTema(t.id).length), soma = temas.reduce((s, t) => s + t.p, 0);
  const cota = temas.map(t => { const v = 38 * t.p / soma, i = Math.min(Math.floor(v), doTema(t.id).length); return { t, i, r: v - Math.floor(v) + Math.random() * .3 }; });
  let falta = 38 - cota.reduce((s, x) => s + x.i, 0);
  while (falta > 0) {
    const livres = cota.filter(x => x.i < doTema(x.t.id).length).sort((a, b) => b.r - a.r);
    if (!livres.length) break;
    livres[0].i++; livres[0].r -= 1; falta--;
  }
  return [...embaralhar(cota.flatMap(x => menosFeitas(doTema(x.t.id)).slice(0, x.i))), ...eca];
}

/* ---------- resolver ---------- */
const itensHtml = q => (q.itens ? `<ul class="itens">${q.itens.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : '');
function vBloco() {
  const b = S.atual;
  if (!b) { ir('#/questoes'); return ''; }
  b.ids = b.ids.filter(id => porId[id]);
  if (!b.ids.length) { S.atual = null; salvar(); ir('#/questoes'); return ''; }
  b.pos = Math.min(b.pos, b.ids.length - 1);
  const q = porId[b.ids[b.pos]], r = b.resp[q.id], feitas = Object.keys(b.resp).length;
  return `<div class="barra"><div><b>${esc(b.titulo)}</b><br><span class="pq leve num">${feitas} de ${b.ids.length} respondidas</span></div>
    <div class="linha">${b.limite ? '<span class="tempo num" id="tempo" role="timer" aria-label="Tempo restante"></span>' : ''}<button class="bt" data-a="sair">${b.limite ? 'Sair' : 'Pausar'}</button></div></div>
  <div class="bloco">
    <section class="folha" id="questao">
      <div class="linha entre"><h1 class="num" style="font-size:1.2rem">Questão ${b.pos + 1} de ${b.ids.length}</h1><span class="pq leve">${b.limite ? '' : q.norma}</span></div>
      <p class="enun">${esc(q.enunciado)}</p>
      ${itensHtml(q)}
      ${q.afirmativas ? `<ol class="afirm">${q.afirmativas.map(a => `<li><b>${a.n}.</b><span>${esc(a.t)}</span></li>`).join('')}</ol>` : ''}
      <div class="alts" role="group" aria-label="Alternativas">${q.alternativas.map((a, i) => `<button class="alt" data-a="marcar" data-i="${i}" aria-pressed="${r === i}"><span class="letra">${LETRAS[i]}</span><span>${esc(a.t)}</span></button>`).join('')}</div>
      <div class="linha entre"><button class="bt" data-a="anda" data-n="-1" ${b.pos ? '' : 'disabled'}>Anterior</button>
      ${b.pos < b.ids.length - 1 ? '<button class="bt cheio" data-a="anda" data-n="1">Próxima</button>' : '<button class="bt cheio" data-a="finalizar">Finalizar e ver o gabarito</button>'}</div>
    </section>
    <aside class="folha mapa" aria-label="Mapa do bloco"><h2>Folha de respostas</h2>
      <div class="mapa-g">${b.ids.map((id, i) => `<button class="num ${id in b.resp ? 'on' : ''}" data-a="vai" data-n="${i}" ${i === b.pos ? 'aria-current="true"' : ''} aria-label="Questão ${i + 1}${id in b.resp ? ', respondida' : ', em branco'}">${i + 1}</button>`).join('')}</div>
      <button class="bt" data-a="finalizar">Finalizar bloco</button>
      <button class="bt simples pq" data-a="descartar">Descartar sem corrigir</button>
    </aside>
  </div>`;
}
function corrigir() {
  const b = S.atual, agora = Date.now(); let ok = 0;
  const fim = b.limite ? Math.min(agora, b.ini + b.limite * 1000) : agora;
  for (const id of b.ids) {
    const e = id in b.resp ? b.resp[id] : null, certo = e === porId[id].correta;
    if (certo) ok++;
    (S.resp[id] ||= []).push({ d: fim, ok: certo, e });
    if (S.resp[id].length > 10) S.resp[id].shift();
  }
  const feito = { id: String(b.ini), titulo: b.titulo, tipo: b.tipo, ids: b.ids, resp: b.resp, ini: b.ini, fim, ok };
  S.blocos.push(feito); if (S.blocos.length > 60) S.blocos.shift();
  S.atual = null; salvar(); ir(`#/correcao/${feito.id}`);
}
async function finalizar() {
  const falta = S.atual.ids.length - Object.keys(S.atual.resp).length;
  if (falta && !await perguntar('Finalizar mesmo assim?', `${plural(falta, 'questão está em branco e conta', 'questões estão em branco e contam')} como erro.`, 'Finalizar', 'Continuar respondendo')) return;
  corrigir();
}
setInterval(() => {
  const b = S.atual; if (!b?.limite || !Q.length) return;
  const resta = b.limite - (Date.now() - b.ini) / 1000, el = $('#tempo');
  if (el) { el.textContent = relogio(resta); el.classList.toggle('fim', resta < 600); }
  if (resta <= 0) { if ($('#dialogo').open) $('#dialogo').close('nao'); corrigir(); avisar('O tempo acabou. O simulado foi corrigido.'); }
}, 1000);

/* ---------- correção comentada ---------- */
let soErros = false;
function vCorrecao(id) {
  const b = S.blocos.find(x => x.id === id);
  if (!b) return '<h1>Bloco não encontrado</h1><p>Este resultado não está salvo neste aparelho. <a href="#/questoes">Voltar às questões</a></p>';
  const qs = b.ids.map((x, i) => ({ q: porId[x], i })).filter(x => x.q), sim = b.tipo === 'simulado', nota = b.ok * .25;
  const temas = [...new Set(qs.map(x => x.q.norma))].map(t => { const d = qs.filter(x => x.q.norma === t); return { t, n: d.length, ok: d.filter(x => b.resp[x.q.id] === x.q.correta).length }; }).sort((a, z) => a.ok / a.n - z.ok / z.n || z.n - a.n);
  const mostra = soErros ? qs.filter(x => b.resp[x.q.id] !== x.q.correta) : qs;
  return `<h1>${esc(b.titulo)}: resultado</h1>
  <section class="folha">
    ${sim ? `<div class="placar"><span class="nota num">${nota.toFixed(2).replace('.', ',')}</span><p>${b.ok} acertos em ${b.ids.length}. ${nota >= 6 ? 'Você atingiu o mínimo de 6,00 exigido no edital.' : `Abaixo do mínimo de 6,00: ${24 - b.ok === 1 ? 'faltou 1 acerto' : `faltaram ${24 - b.ok} acertos`}.`}</p></div>`
    : `<div class="placar"><span class="nota num">${b.ok} de ${b.ids.length}</span><p>${Math.round(100 * b.ok / b.ids.length)}% de acerto.</p></div>`}
    <p class="leve num">Tempo: ${relogio((b.fim - b.ini) / 1000)}</p>
    <div><h2>Acertos por tema</h2><p class="pq leve">Do pior para o melhor. Toque em um tema para estudar.</p><div class="temas-r">${temas.map(t => `<a href="#/tema/${t.t}"><b>${t.t}</b><span class="num ${t.ok / t.n < .6 ? 'baixo' : ''}">${t.ok} de ${t.n}</span></a>`).join('')}</div></div>
    <div class="linha"><a class="bt" href="#/questoes">Novo bloco</a><button class="bt" data-a="pdf" data-o="gabarito" data-b="${b.id}">Exportar em PDF</button></div>
  </section>
  <section class="folha">
    <div class="linha entre"><h2>Gabarito comentado</h2><label class="marcar"><input type="checkbox" data-a="soErros" ${soErros ? 'checked' : ''}> Mostrar só erros</label></div>
    <div>${mostra.map(({ q, i }, k) => questaoCorrigida(q, i, b.resp[q.id], k === 0)).join('') || '<p>Nenhum erro neste bloco.</p>'}</div>
  </section>`;
}
function questaoCorrigida(q, i, r, aberta) {
  const branco = r === undefined, certo = r === q.correta;
  return `<details class="corr" ${aberta ? 'open' : ''}><summary><span class="selo ${certo ? 'c' : branco ? 'b' : 'e'}">${certo ? 'Certa' : branco ? 'Em branco' : 'Errada'}</span><span><b class="num">Questão ${i + 1}</b> <span class="leve pq">${q.norma}</span><span class="resumo-q pq leve">${esc(q.enunciado)}</span></span></summary>
  <div class="corr-c"><p class="enun">${esc(q.enunciado)}</p>${itensHtml(q)}
    ${q.afirmativas ? `<ol class="afirm">${q.afirmativas.map(a => `<li><b>${a.n}.</b><span>${esc(a.t)}<br><span class="leve">${esc(a.c)}</span></span></li>`).join('')}</ol>` : ''}
    <div class="alts">${q.alternativas.map((a, k) => { const g = k === q.correta, x = k === r && !g; return `<div class="res ${g ? 'g' : x ? 'x' : ''}"><span class="letra">${LETRAS[k]}</span><div>${g ? `<span class="tag">Gabarito${k === r ? ', sua resposta' : ''}</span>` : x ? '<span class="tag">Sua resposta</span>' : ''}<p>${esc(a.t)}</p><p class="com">${esc(a.c)}</p></div></div>`; }).join('')}</div>
    <p class="fonte">Fonte: ${q.norma}, ${/^\d/.test(q.ref) ? 'item ' : ''}${esc(q.ref)}${q.pagina ? `, página ${q.pagina} do PDF` : ''}.${linkItem(q.norma, q.ref, q.pagina)}</p></div></details>`;
}

/* ---------- conteúdo ---------- */
function vConteudo() {
  const nq = id => doTema(id).length, nc = id => C.cartoes.filter(c => c.n === id).length, normas = Object.keys(C.indice).length;
  const item = t => `<details class="cap-t" data-t="${t.id}"><summary aria-label="Capítulos da ${t.id}"><a href="#/${C.indice[t.id] ? 'norma' : 'tema'}/${t.id}"><b>${t.id}</b> <span class="leve">${esc(t.t)}</span></a></summary>
      <div class="atalhos">${atalho(`#/tema/${t.id}`, 'Resumo')}${C.indice[t.id] ? atalho(`#/norma/${t.id}`, nomeInteira(t.id)) : ''}${nq(t.id) ? `<button class="mini" data-a="treinarTema" data-t="${t.id}">${plural(nq(t.id), 'questão', 'questões')}</button>` : ''}${nc(t.id) ? atalho(`#/cartoes/${t.id}`, plural(nc(t.id), 'cartão', 'cartões')) : ''}</div>
      <ul class="caps">${capitulos(t.id).map(c => `<li class="n${c.nivel}"><a href="${c.h}">${esc(c.t)}</a></li>`).join('')}</ul></details>`;
  return `<h1>Índice do conteúdo</h1>
  <section class="folha"><p>Abra qualquer assunto quando quiser, sem depender do cronograma. Toque no nome para abrir a norma, ou na seta para ver os capítulos.</p>
    <p><label for="buscaIndice" class="pq leve">Buscar norma ou capítulo</label><input type="search" id="buscaIndice" class="busca" placeholder="Ex.: ergonomia, 35.5, escada" autocomplete="off"></p>
    <div class="linha"><button class="bt simples" data-a="abrirIndice">Mostrar todos os capítulos</button></div><div id="indice">${C.temas.map(item).join('')}</div><p id="indiceVazio" hidden>Nenhum capítulo com essas palavras. Para procurar no texto, abra a norma completa e use a busca dela.</p></section>
  ${normas ? `<section class="folha"><h2>Estudar sem internet</h2><p>${S.offline === versao ? 'As normas estão guardadas neste aparelho.' : S.offline ? 'Há normas novas ou atualizadas. Toque para guardar de novo.' : `Guarde os ${normas} textos completos neste aparelho. São cerca de ${C.mb} MB.`}</p><div class="linha"><button class="bt" data-a="guardar">${S.offline ? 'Atualizar as normas guardadas' : 'Guardar as normas'}</button></div></section>` : ''}`;
}
const atalho = (h, t) => `<a class="mini" href="${h}">${esc(t)}</a>`;
// Capítulos da norma completa; onde ela ainda não existe, os tópicos do resumo.
const capitulos = id => C.indice[id] ? C.indice[id].map(([b, t, , nivel]) => ({ t, nivel, h: `#/norma/${id}/b${b}` }))
  : (C.resumos[id] || '').split('\n').filter(l => l.startsWith('## ')).map((l, i) => ({ t: l.slice(3), nivel: 1, h: `#/tema/${id}/${i}` }));
const semAcento = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function filtrarIndice(v) {
  const p = semAcento(v).split(/\s+/).filter(Boolean); let algum = false;
  document.querySelectorAll('.cap-t').forEach(d => {
    const bate = s => p.every(x => semAcento(s).includes(x)), tema = bate(d.querySelector('summary').textContent); let n = 0;
    d.querySelectorAll('.caps li').forEach(l => { const ok = !p.length || tema || bate(d.dataset.t + ' ' + l.textContent); l.hidden = !ok; if (ok) n++; });
    d.hidden = p.length > 0 && !tema && !n; d.open = p.length > 0 && !tema && n > 0; if (!d.hidden) algum = true;
  });
  $('#indiceVazio').hidden = algum;
}
function texto(md) {
  const f = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'), out = [], L = md.split('\n');
  for (let i = 0; i < L.length; i++) {
    const l = L[i].trim(); if (!l) continue;
    if (l.startsWith('## ')) out.push(`<h2>${f(l.slice(3))}</h2>`);
    else if (l.startsWith('> ')) out.push(`<p class="pega">${f(l.slice(2))}</p>`);
    else if (l.startsWith('- ')) { const li = []; while (L[i]?.trim().startsWith('- ')) li.push(`<li>${f(L[i++].trim().slice(2))}</li>`); i--; out.push(`<ul>${li.join('')}</ul>`); }
    else if (l.startsWith('|')) {
      const t = []; while (L[i]?.trim().startsWith('|')) t.push(L[i++].trim().slice(1, -1).split('|').map(c => f(c.trim()))); i--;
      out.push(`<div class="rola"><table><thead><tr>${t[0].map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${t.slice(2).map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    } else out.push(`<p>${f(l)}</p>`);
  }
  return out.join('');
}
const fonte = u => u.includes('fundacentro') ? 'da Fundacentro' : u.includes('bombeiros.pr') ? 'dos Bombeiros do Paraná' : u.includes('camara.leg') ? 'da Câmara dos Deputados' : 'do Ministério do Trabalho';
function topoTema(t, aba) {
  const id = t.id, qs = doTema(id), n = numeros(qs), ct = C.cartoes.filter(c => c.n === id).length;
  return `<div class="pilha"><p class="pq"><a href="#/conteudo">Índice do conteúdo</a></p><h1>${t.id}: ${esc(t.t)}</h1>
    <div class="linha">${bolhas(qs)}<span class="leve pq num">${n.feitas ? `${n.certas} certas de ${n.feitas} respondidas` : plural(n.total, 'questão disponível', 'questões disponíveis')}</span></div>
    <div class="linha"><button class="bt cheio" data-a="treinarTema" data-t="${id}" ${qs.length ? '' : 'disabled'}>Treinar ${plural(qs.length, 'questão', 'questões')}</button>${ct ? `<a class="bt" href="#/cartoes/${id}">Estudar ${plural(ct, 'cartão', 'cartões')}</a>` : ''}</div>${t.u ? `
    <p class="pq"><a href="${esc(t.u)}" target="_blank" rel="noopener">${C.indice[id] ? `Conferir no texto oficial, no` : `Ler ${id === 'ECA' ? 'a lei completa' : 'a norma completa'} no`} site ${fonte(t.u)}</a></p>` : ''}</div>
    ${C.indice[id] ? `<nav class="abas" aria-label="${id}"><a href="#/tema/${id}" ${aba === 'resumo' ? 'aria-current="page"' : ''}>Resumo</a><a href="#/norma/${id}" ${aba === 'norma' ? 'aria-current="page"' : ''}>${nomeInteira(id)}</a></nav>` : ''}`;
}
function vTema(id) {
  const t = C.temas.find(x => x.id === id); if (!t) return '<h1>Tema não encontrado</h1>';
  return `${topoTema(t, 'resumo')}
  <article class="folha texto">${C.resumos[id] ? texto(C.resumos[id]) : '<h2>Resumo ainda não publicado</h2><p>Enquanto isso, estude os cartões e treine as questões. Os dois indicam o item e a página da norma.</p>'}</article>`;
}

/* ---------- norma completa ---------- */
let NORMAS = {};
async function pegarNorma(id) {
  if (NORMAS[id]) return NORMAS[id];
  const r = await fetch(`dados/normas/${id}.json`, { cache: 'no-cache' }); if (!r.ok) throw Error(id);
  return NORMAS[id] = await r.json();
}
const marcas = s => esc(s).replace(/\[\[(.):(.*?)\]\]/g, (_, k, t) => k === 's' ? `<s>${t}</s>` : k === 'm' ? `<small class="nota-n">${t}</small>` : k === '^' ? `<sup>${t}</sup>` : `<sub>${t}</sub>`);
// Referência citada (item 5.4.2, Art. 18-A, Quadro 1) no formato usado no link.
const chaveRef = ref => { let m = /^Art(?:igos?|s?\.)\s*(\d+)[º°]?(-[A-Z])?/.exec(ref); if (m) return 'Art' + m[1] + (m[2] || ''); m = /\d+(?:\.\d+)+/.exec(ref) || /^\d+$/.exec(ref); if (m) return m[0]; m = /^(Quadro|Tabela) (\d+)/.exec(ref); return m ? m[1] + m[2] : ''; };
const chaveBloco = b => b.n ? b.n.replace(/\.$/, '').replace(/^Art\. /, 'Art') : /^(Quadro|Tabela) \d+/.test(b.x || '') ? chaveRef(b.x) : '';
const nomeInteira = id => id === 'ECA' ? 'Lei completa' : 'Norma completa';
const linkItem = (id, ref, pag) => { const c = chaveRef(ref); return C.indice[id] && (c || pag) ? ` <a href="#/norma/${id}/i${c}@${pag || ''}">Ler na ${id === 'ECA' ? 'lei' : 'norma'}</a>` : ''; };
function blocoHtml(b, i, id, ant) {
  const pag = ant && b.p !== ant.p ? `<p class="pag">página ${b.p}</p>` : '', a = `id="b${i}"`;
  if (b.k === 'tb') { let cob = 0; const fixa = b.l.some(r => r.reduce((x, c) => x + c[1], 0) > 5), l = (c, g, p) => `<${g}${p ? ' class="fixa"' : ''}${c[1] > 1 ? ` colspan="${c[1]}"` : ''}${c[2] > 1 ? ` rowspan="${c[2]}"` : ''}>${marcas(c[0])}</${g}>`; return `${pag}<div class="rola" ${a} tabindex="0"><table${fixa ? ' class="larga-t"' : ''}>${b.l.map((r, k) => `<tr>${r.map((c, q) => { const p = fixa && !q && !cob && c[1] < 3; if (!q) cob = cob ? cob - 1 : c[2] - 1; return l(c, k || b.cont ? 'td' : 'th', p); }).join('')}</tr>`).join('')}</table></div>`; }
  if (b.k === 'f') return `${pag}<div class="rola fig" ${a} tabindex="0"><img src="dados/normas/fig/${b.s}" loading="lazy" width="${b.w}" height="${b.h}" ${b.w > 520 ? 'class="larga"' : ''} alt="Figura ou quadro da página ${b.p} da ${id}"></div>`;
  if (b.k[0] === 'h') return `${pag}<h${+b.k[1] + 1} ${a}>${marcas(b.x)}</h${+b.k[1] + 1}>`;
  const cl = [b.k === 'a' && 'alinea', b.nv && 'nova-r'].filter(Boolean).join(' '), x = b.n && b.x.startsWith(b.n) ? `<b>${b.n}</b>${marcas(b.x.slice(b.n.length))}` : marcas(b.x);
  return `${pag}<p ${a} ${cl ? `class="${cl}"` : ''}>${x}</p>`;
}
// Divide a norma em n partes de tamanho parecido, sempre cortando no começo de um capítulo.
function parteDaNorma(id, j, n) {
  const s = C.indice[id], T = s.length, tot = s.reduce((x, c) => x + c[2], 0), ini = []; let ac = 0, k = 0;
  if (T <= n) for (let i = 0; i < n; i++) ini.push(Math.floor(i * T / n));
  else for (let p = 0; p < n; p++) {
    while (k < T - (n - p) && ac + s[k][2] / 2 < p * tot / n) ac += s[k++][2];
    ini.push(k); ac += s[k++][2];
  }
  const a = ini[j - 1], z = Math.max(a, (ini[j] ?? T) - 1), curto = t => (/^(\d+(\.\d+)*)/.exec(t) || /^(anexo\s+(n[º°o.]*\s*)?\S+?)(?=[\s:,]|$)/i.exec(t) || [0, t.split(/[:(]/)[0].trim()])[1];
  let ax = ''; const nome = i => { const t = curto(s[i][1]); if (s[i][3] === 1) return t; for (ax = '', i--; i >= 0; i--) if (s[i][3] === 1) { ax = curto(s[i][1]); break; } return ax && !/^\d/.test(ax) ? `${ax}, ${/^\d/.test(t) ? 'item ' : ''}${t}` : t; };
  const arts = s.slice(a, z + 1).map(c => /\(arts?\. (\S+?)(?: [ae] (\S+?))?\)$/.exec(c[1])).filter(Boolean);
  if (arts.length) { const u = arts[arts.length - 1], i = arts[0][1], f = u[2] || u[1], tab = s.slice(a, z + 1).filter(c => /^TABELA/.test(c[1])); return { b0: s[a][0], b1: z + 1 < T ? s[z + 1][0] : Infinity, rot: (i === f ? `art. ${i}` : `arts. ${i} a ${f}`) + (tab.length ? ' e tabelas' : '') }; }
  return { b0: s[a][0], b1: z + 1 < T ? s[z + 1][0] : Infinity, rot: a === z ? nome(a) : `${nome(a)} a ${nome(z)}` };
}
let naNorma = null; // norma e trecho que estão na tela, para só rolar quando o destino é o mesmo
function vNorma(id, alvo = '') {
  const t = C.temas.find(x => x.id === id); if (!t || !C.indice[id]) return vTema(id);
  const N = NORMAS[id];
  if (!N) {
    const h = location.hash;
    pegarNorma(id).then(() => location.hash === h && mostrar()).catch(() => { if (location.hash === h) tela.querySelector('.carregando').outerHTML = `<section class="folha"><h2>Não foi possível abrir a norma</h2><p>Ela ainda não está guardada neste aparelho e a internet não respondeu. O <a href="#/tema/${id}">resumo</a> continua disponível.</p></section>`; });
    return topoTema(t, 'norma') + '<p class="carregando">Carregando a norma…</p>';
  }
  const m = /^p(\d+)-(\d+)$/.exec(alvo), P = m && +m[1] >= 1 && +m[1] <= +m[2] ? parteDaNorma(id, +m[1], +m[2]) : null;
  const corpo = N.b.map((b, i) => !P || i >= P.b0 && i < P.b1 ? blocoHtml(b, i, id, N.b[i - 1]) : '').join('');
  if (P) {
    const tar = S.plano && cronograma().flatMap(d => d.tarefas).find(x => x.tema === id && x.volta === 1 && x.j === +m[1] && partesDe(x) === +m[2]), j = +m[1], n = +m[2];
    return `${topoTema(t, 'norma')}<section class="folha hoje-n"><h2>${n > 1 ? `Parte ${j} de ${n}: ` : 'Conteúdo do dia: '}${esc(P.rot)}</h2><div class="atalhos">${atalho(`#/tema/${id}`, 'Resumo')}${j > 1 ? atalho(`#/norma/${id}/p${j - 1}-${n}`, 'Parte anterior') : ''}${j < n ? atalho(`#/norma/${id}/p${j + 1}-${n}`, 'Próxima parte') : ''}${atalho(`#/norma/${id}`, 'Norma inteira')}</div></section>
      <article class="folha texto norma">${corpo}${N.fonte ? `<p class="pag">Fonte: ${esc(N.fonte)}</p>` : ''}</article>
      <section class="folha"><h2>Fim do conteúdo do dia</h2>${tar ? tarefaHtml(tar, false) : ''}<div class="linha"><button class="bt cheio" data-a="treinarTema" data-t="${id}" ${doTema(id).length ? '' : 'disabled'}>Treinar questões da ${id}</button><a class="bt" href="#/cartoes/${id}">Estudar cartões</a><a class="bt" href="#/plano">Voltar ao cronograma</a></div></section>`;
  }
  return `${topoTema(t, 'norma')}<section class="folha"><p><label for="buscaNorma" class="pq leve">Buscar palavra ou item na ${id}</label><input type="search" id="buscaNorma" class="busca" placeholder="Ex.: ${esc(C.indice[id].find(c => /^\d+\.\d/.test(c[1]))?.[1].split(' ')[0] || (id === 'ECA' || id === 'CSCIP' ? 'art. 18' : 'prazo'))} ou uma palavra" autocomplete="off"></p><div id="achados" aria-live="polite"></div>
    <details class="sumario"><summary><b>Capítulos</b></summary><ul class="caps">${capitulos(id).map(c => `<li class="n${c.nivel}"><a href="${c.h}">${esc(c.t)}</a></li>`).join('')}</ul></details>
    <p class="pq leve">${N.b.some(b => /\[\[s:/.test(b.x || '')) ? 'O texto riscado é a redação antiga, que não vale mais.' : ''}${N.b.some(b => b.nv) ? ' Os trechos com barra azul são redação nova: confira a data em que passam a valer.' : ''}${N.b.some(b => b.k === 'f') ? ' Figuras e quadros grandes são recortes do PDF oficial.' : ''}${N.fonte ? ` Fonte: ${esc(N.fonte)}` : ''}</p></section>
  <article class="folha texto norma" data-n="${id}">${corpo}</article><a class="bt subir" href="#/norma/${id}/topo">Capítulos</a>`;
}
function rolarPara(id, alvo) {
  let el = null; const N = NORMAS[id], m = /^i([\w.-]*)@(\d*)$/.exec(alvo || '');
  if (m) {
    const pg = +m[2], n = chaveBloco, velho = b => /^\S*\s*\[\[s:/.test(b.x);
    const c = N.b.map((b, i) => ({ b, i, d: pg ? Math.abs(b.p - pg) : 0 })).filter(x => m[1] ? n(x.b) === m[1] && x.d < 2 : x.b.p === pg).sort((a, z) => a.d - z.d || (a.b.x ? velho(a.b) : 0) - (z.b.x ? velho(z.b) : 0));
    const i = c.length ? c[0].i : N.b.findIndex(b => b.p >= pg); el = document.getElementById('b' + i);
  } else if (/^b\d+$/.test(alvo || '')) el = document.getElementById(alvo);
  if (alvo === 'topo') { const s = $('.sumario'); if (s) { s.open = true; s.scrollIntoView(); s.querySelector('summary').focus({ preventScroll: true }); } return true; }
  if (!el) return false;
  document.querySelectorAll('.alvo').forEach(x => x.classList.remove('alvo')); el.classList.add('alvo'); el.scrollIntoView({ block: 'start' }); return true;
}
function buscarNaNorma(id, v) {
  const p = semAcento(v.trim()).split(/\s+/).filter(Boolean), out = $('#achados'); if (v.trim().length < 2) { out.innerHTML = ''; return; }
  const limpo = b => (b.x || (b.l || []).flat().map(c => c[0]).join(' ')).replace(/\[\[.:|\]\]/g, '');
  const art = /^art(?:igo|\.)?\s*(\d+)[º°]?(-[a-z])?$/i.exec(v.trim()), num = art ? `Art. ${art[1]}${(art[2] || '').toUpperCase()}` : /^\d+(\.\d+)*\.?$/.test(v.trim()) && v.trim().replace(/\.$/, '');
  const r = NORMAS[id].b.map((b, i) => ({ b, i, t: limpo(b) })).filter(x => num && num.includes('.') ? art ? x.b.n === num || (x.b.n || '').startsWith(num + '-') : (x.b.n || '').replace(/\.$/, '') === num || (x.b.n || '').startsWith(num + '.') : p.every(w => semAcento(x.t).includes(w)));
  out.innerHTML = `<p class="pq leve">${r.length ? plural(r.length, 'trecho', 'trechos') : 'Nenhum trecho encontrado'}${r.length > 40 ? ', mostrando os 40 primeiros' : ''}</p><ul class="caps">${r.slice(0, 40).map(x => { const k = Math.max(0, (p.length ? semAcento(x.t).indexOf(p[0]) : 0) - 50), ini = num ? 0 : k; return `<li><a href="#/norma/${id}/b${x.i}">${ini ? '…' : ''}${esc(x.t.slice(ini, ini + 150))}${x.t.length > ini + 150 ? '…' : ''}</a> <span class="pq leve">p. ${x.b.p}</span></li>`; }).join('')}</ul>`;
}
// Rede de celular falha às vezes: tenta de novo antes de desistir.
async function insistir(f, vezes = 5) { for (let i = 1; ; i++) try { return await f(); } catch (e) { if (i === vezes) throw e; await new Promise(r => setTimeout(r, 400 * i)); } }
async function guardarNormas(bt) {
  if (!navigator.serviceWorker?.controller) return avisar('Feche o guia, abra de novo e tente outra vez. Este navegador ainda não ativou o uso sem internet.');
  bt.disabled = true; let feito = 0;
  try {
    const ids = Object.keys(C.indice), N = await Promise.all(ids.map(id => insistir(() => pegarNorma(id)))), figs = N.flatMap(n => n.b.filter(b => b.k === 'f').map(b => `dados/normas/fig/${b.s}`));
    const fila = figs.slice(), um = async () => { for (let u; (u = fila.shift());) { await insistir(async () => { const r = await fetch(u); if (!r.ok) throw Error(u); await r.blob(); }); bt.textContent = `Guardando: ${Math.round(100 * ++feito / figs.length)}%`; } };
    await Promise.all([1, 2, 3, 4, 5, 6].map(um));
    S.offline = versao; salvar(); avisar('Normas guardadas neste aparelho.');
  } catch { avisar('Não foi possível guardar tudo. Verifique a internet e tente de novo.'); }
  if (location.hash.startsWith('#/conteudo')) mostrar(true);
}

/* ---------- cartões (repetição espaçada) ---------- */
const PASSOS = [1, 3, 7, 15, 30, 60];
let baralho = null;
const passoDe = c => S.cartoes[c.id]?.n ?? -1;
function vCartoes(tema) {
  if (!baralho || baralho.tema !== (tema || '')) baralho = { tema: tema || '', fila: embaralhar(cartoesHoje(tema).slice()), vira: false, feitos: 0 };
  const b = baralho, c = b.fila[0], todos = C.cartoes.filter(x => !tema || x.n === tema);
  const temas = C.temas.filter(t => C.cartoes.some(x => x.n === t.id)), novos = ineditos(tema).length;
  const escolha = `<p class="linha"><label for="temaCartoes">Tema</label><select id="temaCartoes" data-a="temaCartoes"><option value="">Todos, com até ${NOVOS_DIA} novos por dia</option>${temas.map(t => `<option value="${t.id}" ${t.id === tema ? 'selected' : ''}>${t.id}: ${esc(t.t)}</option>`).join('')}</select></p>`;
  if (!c) {
    const prox = todos.map(x => S.cartoes[x.id]?.prox).filter(Boolean).sort()[0];
    return `<div class="estreito"><h1>Cartões</h1>${escolha}<section class="folha"><h2>${b.feitos ? 'Revisão de hoje concluída' : 'Nada para revisar hoje'}</h2><p>${prox ? `Os próximos cartões voltam em ${curta(prox)}.` : 'Ainda não há cartões neste tema.'}${!tema && novos ? ` Faltam ${plural(novos, 'cartão inédito', 'cartões inéditos')}.` : ''}</p>
      <div class="linha">${!tema && novos ? `<button class="bt" data-a="maisCartoes">Estudar mais ${Math.min(NOVOS_DIA, novos)}</button>` : ''}${todos.length ? `<button class="bt" data-a="todosCartoes">Rever ${tema ? 'todos' : 'os já estudados'}</button><button class="bt" data-a="pdf" data-o="cartoes" data-t="${b.tema}">Exportar em PDF</button>` : ''}</div></section></div>`;
  }
  const p = passoDe(c), dif = PASSOS[Math.max(0, p)], fac = PASSOS[Math.min(PASSOS.length - 1, p + 2)];
  return `<div class="estreito"><div class="linha entre"><h1>Cartões</h1><span class="leve num">${plural(b.fila.length, 'restante', 'restantes')}</span><button class="bt" data-a="pdf" data-o="cartoes" data-t="${b.tema}">Exportar em PDF</button></div>${escolha}
    <div class="cartao"><span class="pq leve">${c.n}</span><p class="p">${esc(c.f)}</p>${b.vira ? `<div class="r"><p>${esc(c.v)}</p><span class="fonte">${/^\d/.test(c.r) ? 'Item ' : ''}${esc(c.r)}${c.pag ? `, página ${c.pag}` : ''}${linkItem(c.n, c.r, c.pag)}</span></div>` : ''}</div>
    ${b.vira ? `<div class="graus"><button class="bt" data-a="grau" data-g="0">Errei<small>volta já</small></button><button class="bt" data-a="grau" data-g="1">Difícil<small>${plural(dif, 'dia', 'dias')}</small></button><button class="bt" data-a="grau" data-g="2">Sabia<small>${plural(fac, 'dia', 'dias')}</small></button></div>`
      : '<button class="bt cheio" data-a="virar">Mostrar resposta</button>'}</div>`;
}
function darGrau(g) {
  const b = baralho, c = b.fila.shift(), p = passoDe(c);
  if (!S.cartoes[c.id]) S.novos = { d: hoje(), n: (S.novos?.d === hoje() ? S.novos.n : 0) + 1 };
  if (g === 0) { S.cartoes[c.id] = { n: -1, prox: hoje() }; b.fila.splice(Math.min(3, b.fila.length), 0, c); }
  else { const n = g === 1 ? Math.max(0, p) : Math.min(PASSOS.length - 1, p + 2); S.cartoes[c.id] = { n, prox: somar(hoje(), PASSOS[n]) }; b.feitos++; }
  b.vira = false; salvar();
}

/* ---------- plano: cronograma e checklist ---------- */
let cacheC = null;
// Reparte os temas pelos dias, em ordem, dando mais espaço aos de maior peso e sem deixar dia vazio.
function repartir(temas, dias, volta) {
  const T = temas.length, D = dias.length; if (!T || !D) return;
  const soma = temas.reduce((s, t) => s + t.p, 0), suf = volta === 2 ? '@2' : '';
  // l = dias de leitura. Tema com "dias" em temas.json é lido nesse número de dias, no mínimo; nos outros, o último dia fica só para as questões.
  const quer = t => volta === 1 && t.dias || 1, leitura = (t, n) => n > quer(t) ? n - 1 : n;
  const por = (d, t, j, n) => d.tarefas.push({ k: `${t.id}#${j}/${n}${suf}`, tema: t.id, volta, j, n, l: leitura(t, n) });
  if (D >= T) {
    const extra = D - T, cota = temas.map(t => ({ t, n: 1 + Math.floor(extra * t.p / soma), r: extra * t.p / soma % 1 }));
    let falta = D - cota.reduce((s, c) => s + c.n, 0), i = 0;
    for (const c of cota.slice().sort((a, b) => b.r - a.r)) if (falta-- > 0) c.n++;
    for (const c of cota) while (c.n < quer(c.t)) {          // pega um dia emprestado do tema mais leve que tenha sobra
      const d = cota.filter(x => x !== c && x.n > 1 && x.n > quer(x.t) && x.t.p < c.t.p).sort((a, b) => a.t.p - b.t.p || b.n - a.n)[0];
      if (!d) break; d.n--; c.n++;
    }
    for (const c of cota) {                                  // sem sobra: as partes dividem o dia com os temas seguintes
      const n = Math.max(c.n, quer(c.t)); for (let j = 1; j <= n; j++) por(dias[Math.min(i + j - 1, D - 1)], c.t, j, n);
      i += c.n;
    }
  } else {
    let ac = 0, ant = -1;
    temas.forEach((t, k) => { ant = Math.max(D - T + k, Math.min(ant + 1, Math.floor(ac / soma * D))); for (let j = 1, n = quer(t); j <= n; j++) por(dias[Math.min(ant + j - 1, D - 1)], t, j, n); ac += t.p; });
  }
}
// Quando a divisão de um tema muda, leva para as partes novas o que já estava marcado nas antigas.
function migrarFeitos() {
  if (!S.plano) return;
  const velhas = {}, novas = cronograma().flatMap(d => d.tarefas).filter(t => t.tema), certas = new Set(novas.map(t => t.k));
  for (const k of Object.keys(S.feitos)) { const m = /^(.+)#(\d+)\/(\d+)(@2)?$/.exec(k); if (m && !certas.has(k)) (velhas[m[1] + (m[4] || '')] ||= []).push({ k, j: +m[2], n: +m[3] }); }
  for (const t of novas) {
    const v = velhas[t.tema + (t.volta === 2 ? '@2' : '')]; if (!v || S.feitos[t.k]) continue;
    const a = (t.j - 1) / t.l, b = t.j / t.l; let lido = 0;
    for (const x of v) { const l = Math.max(1, x.n - 1); if (x.j <= l) lido += Math.max(0, Math.min(b, x.j / l) - Math.max(a, (x.j - 1) / l)); }
    const leu = t.j > t.l || lido >= .75 * (b - a), fim = t.j < t.n || v.some(x => x.j === x.n);
    if (leu && fim) S.feitos[t.k] = 1;
  }
  Object.values(velhas).flat().forEach(x => { if (novas.some(t => x.k.startsWith(t.tema + '#'))) delete S.feitos[x.k]; });
}
function cronograma(p = S.plano) {
  const k = JSON.stringify(p) + versao;
  if (cacheC?.k === k) return cacheC.v;
  const datas = []; for (let d = p.inicio; d < PROVA; d = somar(d, 1)) if (p.dias.includes(data(d).getDay())) datas.push(d);
  const duas = p.voltas === 2, peso = l => l.reduce((s, t) => s + t.p, 0);
  const temas = C.temas.slice().sort((a, b) => (b.id === 'NR-01') - (a.id === 'NR-01') || b.p - a.p);
  const t1 = temas.filter(t => !(p.pular || []).includes(t.id));
  const pos = id => { const i = (p.ordem2 || []).indexOf(id); return i < 0 ? 99 : i; };
  const t2 = duas ? temas.filter(t => !(p.pular2 || []).includes(t.id)).sort((a, b) => pos(a.id) - pos(b.id)) : [];
  const N = datas.length, dias = datas.map(d => ({ data: d, tarefas: [] }));
  const R = !t1.length && !t2.length ? N : N < 3 ? 0 : Math.max(1, Math.round(N * (duas ? .2 : .25))), E = N - R;
  // Com duas voltas: cerca de 50% do período na 1ª, 30% na 2ª e 20% na reta final.
  const w1 = 5 * peso(t1), w2 = 3 * peso(t2);
  const n1 = !t2.length ? E : !t1.length ? 0 : Math.max(1, Math.min(E - 1, Math.round(E * w1 / (w1 + w2))));
  repartir(t1, dias.slice(0, n1), 1);
  repartir(t2, E === 1 ? dias.slice(0, 1) : dias.slice(n1, E), 2);
  dias.forEach((d, i) => { d.etapa = i >= E ? 3 : i < n1 ? 1 : 2; });
  for (let r = 0; r < R; r++) {
    const ult = r === R - 1;
    dias[E + r].tarefas.push(ult ? { k: 'final', tx: 'Revisão leve: cartões e pegadinhas. Separe documento e caneta.' } : r % 2 === 0 ? { k: `sim${r / 2 + 1}`, sim: 1, tx: `Simulado completo ${r / 2 + 1}` } : { k: `rev${(r + 1) / 2}`, rev: 1, tx: 'Refaça as questões erradas e revise os cartões' });
  }
  const v = dias.filter(d => d.tarefas.length); cacheC = { k, v }; return v;
}
const ETAPAS = { 1: '1ª volta: aprender', 2: '2ª volta: corrigir falhas', 3: 'Reta final: simulados e revisão' };
const periodos = v => [1, 2, 3].map(e => ({ e, d: v.filter(x => x.etapa === e) })).filter(x => x.d.length).map(({ e, d }) => ({ e, ini: d[0].data, fim: d.at(-1).data, n: d.length }));
// Quando a 2ª volta começa, a ordem passa a ser do pior para o melhor acerto e não muda mais.
function fixarOrdem() {
  const p = S.plano; if (p?.voltas !== 2 || p.ordem2) return;
  const ini = cronograma().find(d => d.etapa === 2)?.data;
  if (!ini || ini > hoje()) return;
  const nota = t => { const n = numeros(doTema(t.id)); return n.feitas ? n.pct : -1; };
  p.ordem2 = C.temas.slice().sort((a, b) => nota(a) - nota(b) || b.p - a.p).map(t => t.id); salvar();
}
function textoTarefa(t) {
  if (!t.tema) return t.tx;
  if (t.volta === 2) {
    if (t.j > 1) return 'volte aos pontos que errou e refaça as questões';
    const n = numeros(doTema(t.tema));
    return !n.feitas ? 'resolva as questões e estude o conteúdo' : n.pct < 60 ? `refaça as questões e reestude o tema inteiro (acerto de ${n.pct}%)`
      : n.pct <= 80 ? `refaça as questões e reveja só os itens errados (acerto de ${n.pct}%)` : `basta refazer as questões (acerto de ${n.pct}%)`;
  }
  return t.j === 1 ? `estude o conteúdo${t.n === 1 ? ' e resolva as questões' : ''}` : t.j > t.l ? 'resolva as questões e reveja os erros' : t.j === t.n ? 'termine o conteúdo e resolva as questões' : `continue o conteúdo, parte ${t.j}`;
}
const partesDe = t => t.l;
function atalhosDe(t) {
  if (t.sim) return atalho('#/questoes', 'Abrir simulado'); if (t.rev) return atalho('#/questoes', 'Refazer erradas') + atalho('#/cartoes', 'Cartões'); if (!t.tema) return atalho('#/cartoes', 'Cartões');
  const id = t.tema, tem = C.indice[id], q = doTema(id).length ? `<button class="mini" data-a="treinarTema" data-t="${id}">Questões</button>` : '', res = atalho(`#/tema/${id}`, 'Resumo');
  if (t.volta === 2) return q + res + (tem ? atalho(`#/norma/${id}`, nomeInteira(id)) : '');
  if (t.j > t.l) return q + atalho(`#/cartoes/${id}`, 'Cartões') + res;
  return (t.j === 1 || !tem ? res : '') + (tem ? atalho(`#/norma/${id}/p${t.j}-${partesDe(t)}`, `${id === 'ECA' ? 'Lei' : 'Norma'}: ${parteDaNorma(id, t.j, partesDe(t)).rot}`) : '') + (t.j === t.n ? q : '');
}
const tarefaHtml = (t, links = true) => `<div class="tarefa"><label class="marcar"><input type="checkbox" data-a="feito" data-k="${esc(t.k)}" ${S.feitos[t.k] ? 'checked' : ''}><span>${t.tema ? `<a href="#/tema/${t.tema}">${t.tema}</a>${t.volta === 2 ? ' (2ª volta)' : ''}: ` : ''}${t.sim ? `<a href="#/questoes">${esc(t.tx)}</a>` : esc(textoTarefa(t))}</span></label>${links ? `<div class="atalhos">${atalhosDe(t)}</div>` : ''}</div>`;
function lerPlano(form) {
  const d = new FormData(form), a = S.plano || {};
  return { inicio: d.get('ini'), dias: d.getAll('dia').map(Number), voltas: +d.get('voltas'), pular: a.pular || [], pular2: a.pular2 || [] };
}
const MIN2 = 10;
function previa(p) {
  if (!p.inicio || !p.dias.length) return 'Escolha a data e os dias da semana.';
  const v = cronograma(p);
  if (!v.length) return 'Não há dia de estudo entre essa data e a prova.';
  if (p.voltas === 2 && v.length < MIN2) return `São só ${plural(v.length, 'dia', 'dias')} de estudo até a prova. Para duas voltas são necessários pelo menos ${MIN2}. Marque mais dias ou escolha uma vez.`;
  return `${plural(v.length, 'dia', 'dias')} de estudo. ` + periodos(v).map(x => `${p.voltas === 2 || x.e === 3 ? ETAPAS[x.e].split(':')[0] : 'Estudo dos temas'}: ${curta(x.ini)} a ${curta(x.fim)}`).join('. ') + '.';
}
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
let ajustando = false;
function vPlano(aba) {
  const abas = `<h1>Plano de estudo</h1><nav class="abas" aria-label="Plano"><a href="#/plano" ${aba !== 'checklist' ? 'aria-current="page"' : ''}>Cronograma</a><a href="#/plano/checklist" ${aba === 'checklist' ? 'aria-current="page"' : ''}>Checklist</a></nav>`;
  if (aba === 'checklist') return abas + vChecklist();
  if (hoje() >= PROVA) return abas + '<p>A data da prova já chegou. O cronograma foi encerrado.</p>';
  if (!S.plano || ajustando) {
    const p = S.plano || { inicio: hoje(), dias: [1, 2, 3, 4, 5], voltas: 1 };
    return `${abas}<form class="folha" id="formPlano"><h2>Quando você estuda?</h2>
      <fieldset><legend><label for="ini">Começo em</label></legend><div><input type="date" id="ini" name="ini" min="${p.inicio < hoje() ? p.inicio : hoje()}" max="2027-04-10" value="${p.inicio}" required></div></fieldset>
      <fieldset><legend>Dias da semana</legend><div class="fichas">${SEM.map((s, i) => `<label class="ficha"><input type="checkbox" name="dia" value="${i}" ${p.dias.includes(i) ? 'checked' : ''}><span>${s}</span></label>`).join('')}</div></fieldset>
      <fieldset><legend>Estudar todo o conteúdo</legend><div class="fichas">${[[1, 'Uma vez'], [2, 'Duas vezes']].map(([n, r]) => `<label class="ficha"><input type="radio" name="voltas" value="${n}" ${(p.voltas || 1) === n ? 'checked' : ''}><span>${r}</span></label>`).join('')}</div>
      <p class="leve">Na segunda volta você começa pelas questões e volta ao conteúdo só onde errou. Os temas com pior acerto vêm primeiro.</p></fieldset>
      <p class="pega" id="previa" aria-live="polite">${previa({ ...p, pular: p.pular || [] })}</p>
      <p class="leve">Os temas que mais caem recebem mais dias. O fim do período fica para simulados e revisão.</p>
      <div class="linha"><button class="bt cheio">Gerar cronograma</button>${S.plano ? '<button type="button" class="bt" data-a="cancelarPlano">Cancelar</button>' : ''}</div></form>`;
  }
  const v = cronograma(), h = hoje(), tot = v.flatMap(d => d.tarefas), f = tot.filter(t => S.feitos[t.k]).length;
  const atras = v.filter(d => d.data < h).flatMap(d => d.tarefas).filter(t => !S.feitos[t.k]).length; let mes = -1, etapa = 0;
  const duas = S.plano.voltas === 2;
  return `${abas}<section class="folha"><div class="linha entre"><p class="num"><b>${f} de ${tot.length}</b> tarefas concluídas</p><button class="bt simples" data-a="ajustarPlano">Mudar dias ou voltas</button></div><div class="trilho"><i style="width:${tot.length ? 100 * f / tot.length : 0}%"></i></div>
    ${duas ? `<div class="etapas">${periodos(v).map(x => { const ts = v.filter(d => d.etapa === x.e).flatMap(d => d.tarefas); return `<div><b>${ETAPAS[x.e]}</b><span class="leve num">${curta(x.ini)} a ${curta(x.fim)}<br>${ts.filter(t => S.feitos[t.k]).length} de ${ts.length} tarefas</span></div>`; }).join('')}</div>${S.plano.ordem2 || !v.some(d => d.etapa === 2) ? '' : '<p class="pq leve">Quando a 2ª volta começar, a ordem dos temas será refeita, do pior para o melhor acerto.</p>'}` : ''}
    ${atras ? `<div class="linha entre pega"><p>${plural(atras, 'tarefa ficou', 'tarefas ficaram')} para trás.</p><button class="bt" data-a="replanejar">Redistribuir a partir de hoje</button></div>` : ''}</section>
  <section class="folha">${v.map(d => { const m = data(d.data).getMonth(), cab = m !== mes ? `<h2 class="mes">${MESES[m]}</h2>` : '', eta = duas && d.etapa !== etapa ? `<p class="etapa">${ETAPAS[d.etapa]}</p>` : ''; mes = m; etapa = d.etapa; return `${cab}${eta}<div class="dia ${d.data === h ? 'hoje' : d.data < h ? 'passou' : ''}"><span class="num">${curta(d.data)}${d.data === h ? '<br><b>hoje</b>' : ''}</span><div>${d.tarefas.map(t => tarefaHtml(t)).join('')}</div></div>`; }).join('')}
  <div class="dia"><b class="num">dom, 11/04</b><b>Prova objetiva, às 14h</b></div></section>`;
}
const DATAS = [
  ['isen', 'Pedir isenção da taxa, se for o caso', '12 a 15/02/2027', '2027-02-15'], ['insc', 'Fazer a inscrição em uem.br/concurso', '12/02 a 04/03/2027', '2027-03-04'],
  ['taxa', 'Pagar a taxa de R$ 177,72', 'até 05/03/2027', '2027-03-05'], ['homo', 'Conferir a homologação da inscrição', '12/03/2027', '2027-03-12'],
  ['reco', 'Pedir reconsideração, se não homologada', '15 e 16/03/2027', '2027-03-16'], ['ensa', 'Ver bloco e sala da prova', '31/03/2027', '2027-03-31'],
  ['prov', 'Fazer a prova', '11/04/2027, 14h', '2027-04-11'], ['gaba', 'Conferir o gabarito provisório', '12/04/2027', '2027-04-12'],
  ['recu', 'Recorrer do gabarito, se for o caso', '13 e 14/04/2027', '2027-04-14'], ['resu', 'Ver o resultado da prova', '27/04/2027', '2027-04-27']];
const KIT = [['doc', 'Documento de identidade original com foto (ou digital, no aplicativo oficial)'], ['can', 'Caneta esferográfica azul ou preta, que não seja de corpo opaco'],
  ['hor', 'Chegar entre 13h20 e 13h50. Depois disso o portão fecha'], ['fol', 'Reservar tempo para a folha de respostas: ela está dentro das 4 horas'], ['sai', 'Só é possível sair depois de 1h30 de prova'], ['cel', 'Deixar celular, relógio e calculadora fora: são proibidos']];
function vChecklist() {
  const cx = (k, t) => `<label class="marcar"><input type="checkbox" data-a="check" data-k="${k}" ${S.check[k] ? 'checked' : ''}><span>${t}</span></label>`;
  return `<section class="folha"><h2>Normas do edital</h2><p class="leve">A última coluna se preenche sozinha com o seu acerto nas questões.</p><div class="rola"><table><thead><tr><th>Tema</th><th>Estudei</th><th>Revisei</th><th class="n">Acerto</th></tr></thead><tbody>
    ${C.temas.map(t => { const n = numeros(doTema(t.id)), c = s => `<input type="checkbox" style="width:1.25rem;height:1.25rem;accent-color:var(--caneta)" data-a="check" data-k="${t.id}:${s}" aria-label="${t.id}, ${s === 'e' ? 'estudei' : 'revisei'}" ${S.check[`${t.id}:${s}`] ? 'checked' : ''}>`; return `<tr><td><a href="#/tema/${t.id}">${t.id}</a> <span class="leve pq">${esc(t.t)}</span></td><td>${c('e')}</td><td>${c('r')}</td><td class="n">${n.feitas ? n.pct + '%' : 'sem respostas'}</td></tr>`; }).join('')}</tbody></table></div></section>
  <div class="dupla"><section class="folha"><h2>Datas do edital</h2><div>${DATAS.map(([k, t, d, lim]) => cx('data:' + k, `${t}<br><span class="pq leve num">${d}${!S.check['data:' + k] && lim < hoje() ? ', prazo encerrado' : ''}</span>`)).join('')}</div></section>
  <section class="folha"><h2>Dia da prova</h2><div>${KIT.map(([k, t]) => cx('kit:' + k, t)).join('')}</div></section></div>`;
}

/* ---------- exportar em PDF (pela impressão do navegador) ---------- */
const TITULO = document.title;
let exp = { oque: 'questoes', bloco: '', temas: new Set() };
const OQUE = { questoes: 'Questões', gabarito: 'Gabarito comentado', cartoes: 'Cartões' };
function itensPdf() {
  const no = id => !exp.temas.size || exp.temas.has(id);
  if (exp.oque === 'cartoes') return C.temas.flatMap(t => no(t.id) ? C.cartoes.filter(c => c.n === t.id) : []);
  const b = exp.bloco && S.blocos.find(x => x.id === exp.bloco);
  return b ? b.ids.map(id => porId[id]).filter(Boolean) : C.temas.flatMap(t => no(t.id) ? doTema(t.id) : []);
}
function vPdf() {
  const cart = exp.oque === 'cartoes', porTema = cart || !exp.bloco, n = itensPdf().length;
  const conta = t => cart ? C.cartoes.filter(c => c.n === t.id).length : doTema(t.id).length, temas = C.temas.filter(conta);
  return `<h1>Exportar em PDF</h1><form class="folha" id="formPdf">
    <fieldset><legend>O que exportar</legend><div class="fichas">${Object.entries(OQUE).map(([v, r]) => `<label class="ficha"><input type="radio" name="oque" value="${v}" ${exp.oque === v ? 'checked' : ''}><span>${r}</span></label>`).join('')}</div>
    <p class="leve">${{ questoes: 'Caderno sem respostas, com a folha de respostas na última página.', gabarito: 'Traz as respostas. A numeração é a mesma do caderno exportado com esta mesma escolha.', cartoes: 'Folhas A4 com 8 cartões para recortar. Imprima frente e verso, virando pela borda longa.' }[exp.oque]}</p></fieldset>
    ${!cart && S.blocos.length ? `<fieldset><legend><label for="pdfBloco">De onde</label></legend><div><select id="pdfBloco" name="bloco"><option value="">Escolher por tema</option>${S.blocos.slice().reverse().map(b => `<option value="${b.id}" ${exp.bloco === b.id ? 'selected' : ''}>${esc(b.titulo)}, ${new Date(b.fim).toLocaleDateString('pt-BR')}, ${b.ok} de ${b.ids.length}</option>`).join('')}</select></div></fieldset>` : ''}
    ${porTema ? `<fieldset><legend>Temas <span class="leve pq">(sem marcar nenhum, entram todos)</span></legend><div class="fichas">${temas.map(t => `<label class="ficha"><input type="checkbox" name="tema" value="${t.id}" ${exp.temas.has(t.id) ? 'checked' : ''}><span>${t.id} <span class="num pq">${conta(t)}</span></span></label>`).join('')}</div></fieldset>` : ''}
    <div class="linha"><button class="bt cheio" ${n ? '' : 'disabled'}>${n ? `Gerar PDF com ${cart ? plural(n, 'cartão', 'cartões') : plural(n, 'questão', 'questões')}` : 'Nada para exportar'}</button></div>
    <p class="pq leve">Na tela que abrir, escolha "Salvar como PDF" ou a sua impressora, em papel A4. No iPhone, se ela não abrir pelo ícone instalado, abra o guia no Safari.</p>
  </form>`;
}
function papelHtml() {
  const L = itensPdf(), b = exp.oque !== 'cartoes' && S.blocos.find(x => x.id === exp.bloco), gab = exp.oque === 'gabarito';
  if (exp.oque === 'cartoes') {
    const fl = []; for (let i = 0; i < L.length; i += 8) fl.push(L.slice(i, i + 8));
    const cel = (c, verso) => `<div class="pc">${c ? `<small>${c.n}${verso ? `, ${/^\d/.test(c.r) ? 'item ' : ''}${esc(c.r)}` : ''}</small><p>${esc(verso ? c.v : c.f)}</p>` : ''}</div>`;
    return fl.map(f => {
      const oito = [...f, ...Array(8 - f.length).fill(null)];
      const verso = oito.map((_, i) => oito[i % 2 ? i - 1 : i + 1]); // colunas trocadas: ao virar a folha, cada resposta cai atrás da sua pergunta
      return `<section class="pf">${oito.map(c => cel(c, 0)).join('')}</section><section class="pf verso">${verso.map(c => cel(c, 1)).join('')}</section>`;
    }).join('');
  }
  const origem = b ? `${b.titulo}, ${new Date(b.fim).toLocaleDateString('pt-BR')}` : exp.temas.size ? [...new Set(L.map(q => q.norma))].join(', ') : 'Todos os temas';
  const cab = `<header class="ph"><h1>${gab ? 'Gabarito comentado' : 'Caderno de questões'}</h1><p>Técnico em Segurança do Trabalho, UEM, Edital 485/2026-PRH. ${esc(origem)}. ${plural(L.length, 'questão', 'questões')}.</p><p class="pn">Questões inéditas de estudo, sem vínculo com a UEM. Gerado em ${new Date().toLocaleDateString('pt-BR')}.</p>${gab ? '' : '<p class="pl">Nome: <i></i> Data: <i class="c"></i></p>'}</header>`;
  const corpo = L.map((q, i) => {
    const r = b ? b.resp[q.id] : undefined;
    return `<article class="pq1${gab ? ' g' : ''}"><h2>Questão ${i + 1} <small>${q.norma}</small></h2><p>${esc(q.enunciado)}</p>${itensHtml(q)}
    ${q.afirmativas ? `<ol class="pa">${q.afirmativas.map(a => `<li><b>${a.n}.</b> ${esc(a.t)}${gab ? `<br><em>${esc(a.c)}</em>` : ''}</li>`).join('')}</ol>` : ''}
    ${q.alternativas.map((a, k) => `<div class="po${gab && k === q.correta ? ' ok' : ''}"><b>${LETRAS[k]})</b><div>${esc(a.t)}${gab ? `${k === q.correta ? ' <strong>[gabarito]</strong>' : ''}${k === r ? ' <strong>[sua resposta]</strong>' : ''}<br><em>${esc(a.c)}</em>` : ''}</div></div>`).join('')}
    ${gab ? `<p class="pn">Fonte: ${q.norma}, ${/^\d/.test(q.ref) ? 'item ' : ''}${esc(q.ref)}${q.pagina ? `, página ${q.pagina} do PDF` : ''}.${b && r === undefined ? ' Você deixou em branco.' : ''}</p>` : ''}</article>`;
  }).join('');
  return gab ? `${cab}<section class="pg">${L.map((q, i) => `<span>${i + 1}. <b>${LETRAS[q.correta]}</b></span>`).join('')}</section><div class="p2">${corpo}</div>`
    : `${cab}<div class="p2">${corpo}</div><section class="pr"><h1>Folha de respostas</h1><div>${L.map((_, i) => `<p><b>${i + 1}</b>${[...LETRAS].map(l => `<i>${l}</i>`).join('')}</p>`).join('')}</div></section>`;
}
function gerarPdf() {
  $('#papel').innerHTML = papelHtml(); document.body.classList.add('com-papel');
  document.title = `${OQUE[exp.oque]} - Guia TST UEM 2027`; // vira o nome sugerido do arquivo
  window.print();
}

/* ---------- navegação e eventos ---------- */
const ir = h => { if (location.hash === h) mostrar(); else location.hash = h; };
function mostrar(manter) {
  const [, r = 'inicio', arg, arg2] = location.hash.split('/'), trecho = arg2 && decodeURIComponent(arg2);
  const vista = r === 'norma' ? `${arg}|${/^p\d/.test(trecho || '') ? trecho : ''}|${!!NORMAS[arg]}` : null;
  if (vista && vista === naNorma && !manter && trecho && rolarPara(arg, trecho)) return;
  if (!manter && telaAtual) memoria[telaAtual] = { y: scrollY, d: [...tela.querySelectorAll('details')].map(x => x.open) };
  const volta = !manter && veioDaNorma && memoria[location.hash];
  const V = { inicio: vInicio, questoes: vQuestoes, bloco: vBloco, correcao: vCorrecao, conteudo: vConteudo, tema: vTema, norma: vNorma, cartoes: vCartoes, plano: vPlano, pdf: vPdf };
  if (r !== 'cartoes') baralho = null;
  if (document.body.classList.contains('com-papel')) { $('#papel').innerHTML = ''; document.body.classList.remove('com-papel'); document.title = TITULO; }
  document.body.classList.toggle('em-bloco', r === 'bloco' && !!S.atual);
  fixarOrdem();
  const html = (V[r] || vInicio)(arg && decodeURIComponent(arg), trecho);
  if (html === '') return;
  tela.innerHTML = html; naNorma = vista; telaAtual = location.hash; veioDaNorma = r === 'norma' || r === 'tema';
  const ativo = { bloco: 'questoes', correcao: 'questoes', pdf: 'questoes', tema: 'conteudo', norma: 'conteudo' }[r] || r;
  document.querySelectorAll('.menu a').forEach(a => a.getAttribute('href') === '#/' + ativo ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (manter) return;
  scrollTo(0, 0); tela.focus({ preventScroll: true });
  if (r === 'norma' && NORMAS[arg] && trecho) rolarPara(arg, trecho);
  else if (r === 'tema' && trecho) tela.querySelectorAll('.texto h2')[+trecho]?.scrollIntoView();
  else if (volta && r !== 'norma') { tela.querySelectorAll('details').forEach((x, i) => { if (volta.d[i] !== undefined) x.open = volta.d[i]; }); scrollTo(0, volta.y); } // volta ao ponto de onde saiu
}
let telaAtual = '', veioDaNorma = false; const memoria = {};
const refoca = (sel) => { mostrar(true); document.querySelector(sel)?.focus({ preventScroll: true }); };
function andar(p) { const b = S.atual; b.pos = Math.max(0, Math.min(b.ids.length - 1, p)); salvar(); mostrar(); }
function responder(i) { const b = S.atual, id = b.ids[b.pos]; if (b.resp[id] === i) delete b.resp[id]; else b.resp[id] = i; salvar(); refoca(`.alt[data-i="${i}"]`); }
const ACOES = {
  marcar: e => responder(+e.dataset.i), anda: e => andar(S.atual.pos + +e.dataset.n), vai: e => andar(+e.dataset.n), finalizar, sair: () => { if (S.atual.limite) avisar('O bloco ficou guardado, mas o relógio do simulado continua correndo.'); ir('#/questoes'); },
  descartar: async () => { if (await perguntar('Descartar este bloco?', 'As respostas não serão corrigidas nem guardadas.', 'Descartar')) { S.atual = null; salvar(); ir('#/questoes'); } },
  simulado: () => abrirBloco('Simulado', 'simulado', montarSimulado()),
  erradas: () => abrirBloco('Erradas', 'treino', embaralhar(Q.filter(q => ultima(q.id) && !ultima(q.id).ok))),
  treinarTema: e => abrirBloco(`Treino ${e.dataset.t}`, 'treino', menosFeitas(doTema(e.dataset.t))),
  virar: () => { baralho.vira = true; refoca('.graus .bt'); }, grau: e => { darGrau(+e.dataset.g); refoca('.cartao ~ .bt'); },
  pdf: e => { const d = e.dataset; exp = { oque: d.o, bloco: d.b || '', temas: new Set(d.t ? [d.t] : []) }; ir('#/pdf'); },
  todosCartoes: () => { const t = baralho.tema; baralho.fila = embaralhar(C.cartoes.filter(c => t ? c.n === t : S.cartoes[c.id])); mostrar(); },
  maisCartoes: () => { baralho.fila = embaralhar(ineditos()).slice(0, NOVOS_DIA); mostrar(); },
  ajustarPlano: () => { ajustando = true; mostrar(); }, cancelarPlano: () => { ajustando = false; mostrar(); },
  guardar: e => guardarNormas(e),
  abrirIndice: e => { const d = [...document.querySelectorAll('.cap-t:not([hidden])')], abrir = d.some(x => !x.open); d.forEach(x => { x.open = abrir; }); e.textContent = abrir ? 'Esconder os capítulos' : 'Mostrar todos os capítulos'; },
  replanejar: () => {
const p = S.plano, partes = { 1: {}, 2: {} };
    cronograma().forEach(d => d.tarefas.forEach(t => { if (t.tema) (partes[t.volta][t.tema] ||= []).push(!!S.feitos[t.k]); }));
    const prontos = v => Object.keys(partes[v]).filter(t => partes[v][t].every(Boolean));
    S.plano = { inicio: hoje(), dias: p.dias, voltas: p.voltas || 1, pular: [...new Set([...(p.pular || []), ...prontos(1)])], pular2: [...new Set([...(p.pular2 || []), ...prontos(2)])] };
    salvar(); mostrar(); avisar('Cronograma redistribuído.');
  }
};
document.addEventListener('click', e => { const el = e.target.closest('button[data-a]'); if (el) ACOES[el.dataset.a]?.(el); });
let tBusca;
document.addEventListener('input', e => {
  if (e.target.id === 'buscaIndice') filtrarIndice(e.target.value);
  if (e.target.id === 'buscaNorma') { clearTimeout(tBusca); tBusca = setTimeout(() => { const a = $('.norma[data-n]'); if (a) buscarNaNorma(a.dataset.n, e.target.value); }, 180); }
});
document.addEventListener('change', e => {
  const el = e.target, a = el.dataset.a;
  if (a === 'feito' || a === 'check') { const o = a === 'feito' ? S.feitos : S.check; if (el.checked) o[el.dataset.k] = 1; else delete o[el.dataset.k]; salvar(); if (a === 'feito') refoca(`[data-k="${CSS.escape(el.dataset.k)}"]`); }
  else if (a === 'temaCartoes') { ir('#/cartoes' + (el.value ? '/' + encodeURIComponent(el.value) : '')); }
  else if (a === 'soErros') { soErros = el.checked; refoca('[data-a=soErros]'); }
  else if (el.form?.id === 'formPdf') {
    const d = new FormData(el.form), mudou = d.get('oque') !== exp.oque;
    exp = { oque: d.get('oque'), bloco: d.has('bloco') ? d.get('bloco') : exp.bloco, temas: mudou ? new Set() : new Set(d.getAll('tema')) };
    refoca(el.id ? '#' + el.id : `#formPdf [name=${el.name}][value="${el.value}"]`);
  }
  else if (el.form?.id === 'formPlano') $('#previa').textContent = previa(lerPlano(el.form));
  else if (el.form?.id === 'montar') {
    const d = new FormData(el.form); filtro = { temas: new Set(d.getAll('tema')), qtd: d.get('qtd'), quais: d.get('quais') };
    const c = candidatas().length, b = $('#btTreino'); b.textContent = rotTreino(c); b.disabled = !c;
  }
});
document.addEventListener('submit', e => {
  if (e.target.id === 'formPdf') { e.preventDefault(); gerarPdf(); }
  if (e.target.id === 'montar') { e.preventDefault(); const c = menosFeitas(candidatas()); const t = [...filtro.temas]; abrirBloco(t.length === 1 ? `Treino ${t[0]}` : 'Treino', 'treino', embaralhar(filtro.qtd === 'todas' ? c : c.slice(0, +filtro.qtd))); }
  if (e.target.id === 'formPlano') {
    e.preventDefault(); const p = lerPlano(e.target);
    if (!p.dias.length) return avisar('Marque pelo menos um dia da semana.');
    const n = cronograma(p).length;
    if (!n || (p.voltas === 2 && n < MIN2)) return avisar(previa(p));
    S.plano = p;
    ajustando = false; salvar(); mostrar();
  }
});
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || $('#dialogo').open || !location.hash.startsWith('#/bloco') || !S.atual) return;
  const i = 'abcde'.indexOf(e.key.toLowerCase());
  if (i >= 0 && e.key.length === 1) responder(i);
  else if (e.key === 'ArrowRight') andar(S.atual.pos + 1);
  else if (e.key === 'ArrowLeft') andar(S.atual.pos - 1);
});
addEventListener('hashchange', () => { if (Q.length) mostrar(); });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Q.length && Date.now() - ultimaBusca > 18e5 && !location.hash.startsWith('#/bloco')) carregar().then(m => m && mostrar(true)).catch(() => { });
});
carregar(true).then(() => mostrar()).catch(() => { tela.innerHTML = '<section class="folha"><h1>Não foi possível carregar as questões</h1><p>Verifique a internet e abra a página de novo. Depois da primeira abertura, o guia também funciona sem conexão.</p></section>'; });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
