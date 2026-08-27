/* =====================================================================
   app.js — estado da tela, calendário, registro e parecer da IA
   ===================================================================== */

const $ = id => document.getElementById(id);
const CHAVE_REGISTRO = 'cf.registro.v1';
const CHAVE_IA = 'cf.ia.v1';
const CHAVE_TAB = 'cf.tabelas.v2'; // v2: tabela INSS 2026 + redutor IRRF da Lei 15.270/2025
const CHAVE_RASCUNHO = 'cf.rascunho.v1';
const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

let periodos = [{ inicio: '', dias: 30 }];
let periodoAtivo = 0;
let calRef = new Date();
let tabelas = carregarTabelas();
let ultimoResultado = null;
let edicaoId = null;

/* ---------- leitura do formulário ---------- */
function parseFeriadosLocais(txt) {
  const mapa = {};
  (txt || '').split('\n').forEach(linha => {
    const m = linha.trim().match(/^(\d{4}-\d{2}-\d{2})\s*(.*)$/);
    if (m) mapa[m[1]] = m[2] || 'Feriado local';
  });
  return mapa;
}

function lerEstado() {
  return {
    nome: $('nome').value.trim(),
    matricula: $('matricula').value.trim(),
    cargo: $('cargo').value.trim(),
    admissao: $('admissao').value,
    paIni: $('paIni').value,
    faltas: $('faltas').value,
    afast6: $('afast6').checked,
    abonoOn: $('abonoOn').checked,
    diasAbono: $('diasAbono').value,
    abonoPosicao: $('abonoPosicao').value,
    abonoOrigem: $('abonoOrigem').value,
    abonoRequerimento: $('abonoRequerimento').value,
    adiant13: $('adiant13').checked,
    periodos: periodos.map(p => ({ ...p })),
    salario: $('salario').value,
    he: $('he').value,
    an: $('an').value,
    comissoes: $('comissoes').value,
    adicional: $('adicional').value,
    outrosRend: $('outrosRend').value,
    dsrOn: $('dsrOn').checked,
    diasUteis: $('diasUteis').value,
    diasRepouso: $('diasRepouso').value,
    dependentes: $('dependentes').value,
    pensao: $('pensao').value,
    outrosDesc: $('outrosDesc').value,
    sabadoRepouso: $('sabadoRepouso').checked,
    considerarFacultativos: $('considerarFacultativos').checked,
    feriadosLocais: parseFeriadosLocais($('feriadosLocais').value),
    feriadosTexto: $('feriadosLocais').value,
    tabelas
  };
}

function aplicarEstado(s) {
  const set = (id, v) => { const el = $(id); if (!el) return; if (el.type === 'checkbox') el.checked = !!v; else el.value = v ?? ''; };
  ['nome','matricula','cargo','admissao','paIni','faltas','diasAbono','abonoRequerimento','salario','he','an',
   'comissoes','adicional','outrosRend','diasUteis','diasRepouso','dependentes','pensao','outrosDesc']
    .forEach(k => set(k, s[k]));
  $('abonoPosicao').value = s.abonoPosicao || 'depois';
  $('abonoOrigem').value = s.abonoOrigem || 'empregado';
  ['afast6','abonoOn','adiant13','dsrOn','sabadoRepouso','considerarFacultativos'].forEach(k => set(k, s[k]));
  $('feriadosLocais').value = s.feriadosTexto || '';
  periodos = (s.periodos && s.periodos.length) ? s.periodos.map(p => ({ ...p })) : [{ inicio: '', dias: 30 }];
  periodoAtivo = 0;
  const ini = CF.parseISO(periodos[0].inicio);
  if (ini) calRef = new Date(ini.getFullYear(), ini.getMonth(), 1);
  renderPeriodos();
  atualizar();
}

/* ---------- períodos de gozo ---------- */
function renderPeriodos() {
  const alvo = $('periodos');
  alvo.innerHTML = '';
  periodos.forEach((p, i) => {
    const linha = document.createElement('div');
    linha.className = 'periodo';
    linha.dataset.ativo = i === periodoAtivo ? '1' : '0';
    const fim = CF.parseISO(p.inicio) && p.dias > 0 ? CF.addDias(CF.parseISO(p.inicio), p.dias - 1) : null;
    linha.innerHTML = `
      <span class="periodo__num">${i + 1}º</span>
      <label class="campo"><span>Início do gozo</span><input type="date" data-campo="inicio" data-i="${i}" value="${p.inicio || ''}"></label>
      <label class="campo"><span>Dias corridos</span><input type="number" min="0" step="1" data-campo="dias" data-i="${i}" value="${p.dias}"></label>
      <span class="periodo__fim">${fim ? 'até ' + CF.br(fim) + ' · retorno ' + CF.br(CF.addDias(fim, 1)) : 'sem data'}</span>
      ${periodos.length > 1 ? `<button type="button" class="periodo__x" data-remover="${i}" aria-label="Remover ${i + 1}º período">&times;</button>` : '<span></span>'}
    `;
    linha.addEventListener('click', e => {
      if (e.target.closest('[data-remover]')) return;
      periodoAtivo = i;
      document.querySelectorAll('.periodo').forEach((el, j) => el.dataset.ativo = j === i ? '1' : '0');
    });
    alvo.appendChild(linha);
  });

  alvo.querySelectorAll('input').forEach(inp => {
    inp.addEventListener('input', e => {
      const i = +e.target.dataset.i, campo = e.target.dataset.campo;
      periodos[i][campo] = campo === 'dias' ? Math.max(0, parseInt(e.target.value || 0, 10)) : e.target.value;
      if (campo === 'inicio') {
        const d = CF.parseISO(e.target.value);
        if (d) calRef = new Date(d.getFullYear(), d.getMonth(), 1);
      }
      atualizarRodapePeriodo(i);
      atualizar();
    });
  });
  alvo.querySelectorAll('[data-remover]').forEach(b => {
    b.addEventListener('click', () => {
      periodos.splice(+b.dataset.remover, 1);
      periodoAtivo = 0;
      renderPeriodos();
      atualizar();
    });
  });
}

function atualizarRodapePeriodo(i) {
  const p = periodos[i];
  const el = document.querySelectorAll('.periodo')[i]?.querySelector('.periodo__fim');
  if (!el) return;
  const ini = CF.parseISO(p.inicio);
  const fim = ini && p.dias > 0 ? CF.addDias(ini, p.dias - 1) : null;
  el.textContent = fim ? `até ${CF.br(fim)} · retorno ${CF.br(CF.addDias(fim, 1))}` : 'sem data';
}

/* ---------- calendário ---------- */
function renderCalendario(estado, resultado) {
  const cfg = estado;
  const ano = calRef.getFullYear(), mes = calRef.getMonth();
  $('calTitulo').textContent = `${MESES[mes]} ${ano}`;

  const primeiro = new Date(ano, mes, 1);
  const inicioGrade = CF.addDias(primeiro, -primeiro.getDay());
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);

  const emGozo = new Map();
  resultado.periodos.forEach((p, i) => {
    if (!p.inicio || !p.dias) return;
    for (let k = 0; k < p.dias; k++) {
      const d = CF.addDias(p.inicio, k);
      emGozo.set(CF.iso(d), k === 0 ? 'inicio' : 'gozo');
    }
  });

  const emAbono = new Set();
  if (resultado.abono) {
    for (let k = 0; k < resultado.abono.dias; k++) emAbono.add(CF.iso(CF.addDias(resultado.abono.inicio, k)));
  }

  const alvo = $('calDias');
  alvo.innerHTML = '';
  for (let i = 0; i < 42; i++) {
    const d = CF.addDias(inicioGrade, i);
    const k = CF.iso(d);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dia';
    b.textContent = d.getDate();

    const fer = CF.feriado(d, cfg);
    const rep = CF.repouso(d, cfg);
    const titulo = [CF.br(d)];

    if (d.getMonth() !== mes) b.classList.add('dia--fora');
    if (rep) { b.classList.add('dia--repouso'); titulo.push(rep); }
    if (fer) { b.classList.add('dia--feriado'); titulo.push(fer.nome); }

    const g = emGozo.get(k);
    if (g === 'inicio') { b.classList.add('dia--inicio'); titulo.push('início das férias'); }
    else if (g === 'gozo') { b.classList.add('dia--gozo'); titulo.push('em gozo'); }
    else if (emAbono.has(k)) { b.classList.add('dia--abono'); titulo.push('dia vendido — convertido em dinheiro'); }

    if (CF.validaInicio(d, cfg).length) { b.classList.add('dia--vedado'); titulo.push('não pode iniciar férias neste dia'); }
    if (k === CF.iso(hoje)) b.classList.add('dia--hoje');

    b.title = titulo.join(' · ');
    b.addEventListener('click', () => {
      periodos[periodoAtivo].inicio = k;
      calRef = new Date(d.getFullYear(), d.getMonth(), 1);
      renderPeriodos();
      atualizar();
    });
    alvo.appendChild(b);
  }
}

/* ---------- verificações de calendário ---------- */
const SELOS = {
  vedado: 'Vedado por lei',
  lei: 'Permitido por lei',
  atencao: 'Exige providência',
  acordo: 'Definido por acordo'
};

function renderChecagens(r) {
  const alvo = $('checagensLista');
  alvo.innerHTML = '';
  if (!r.verificacoes.length) {
    alvo.innerHTML = '<p class="nota">Informe as datas do gozo para ver a análise de cada data do calendário.</p>';
    return;
  }
  r.verificacoes.forEach(v => {
    const div = document.createElement('div');
    div.className = 'checagem';
    div.dataset.v = v.veredito;
    div.innerHTML = `
      <div class="checagem__data">
        <b>${v.dataBr}</b>
        <span>${v.diaSemana}</span>
        <span class="checagem__natureza">${escapar(v.natureza)}</span>
      </div>
      <div class="checagem__corpo">
        <p class="checagem__rotulo">${escapar(v.rotulo)}<i class="selo" data-v="${v.veredito}">${SELOS[v.veredito]}</i></p>
        <p class="checagem__texto">${escapar(v.texto)}</p>
        <p class="checagem__base">${escapar(v.base)}</p>
      </div>`;
    alvo.appendChild(div);
  });
}

/* ---------- recibo ---------- */
function renderRecibo(estado, r) {
  $('rNome').textContent = estado.nome || 'Colaborador sem nome';
  $('rSub').textContent = `Matrícula ${estado.matricula || '—'} · ${estado.cargo || 'Cargo não informado'}`;
  $('rPa').textContent = r.paIni ? `${CF.br(r.paIni)} a ${CF.br(r.paFim)}` : '—';

  const ativos = r.periodos.filter(p => p.inicio && p.dias);
  $('rGozo').textContent = ativos.length
    ? ativos.map(p => `${CF.br(p.inicio)}–${CF.br(p.fim)}`).join(' · ')
    : '—';
  $('rRetorno').textContent = r.retornoTrabalho ? CF.br(r.retornoTrabalho) : '—';
  $('rAbonoLinha').hidden = !r.abono;
  if (r.abono) $('rAbono').textContent = `${CF.br(r.abono.inicio)}–${CF.br(r.abono.fim)} (${r.abono.posicao === 'antes' ? 'antes' : 'depois'})`;

  const corpo = $('rLinhas');
  corpo.innerHTML = '';
  if (!r.proventos.length && !r.descontos.length) {
    corpo.innerHTML = '<tr class="vazia"><td colspan="5">Informe salário, período aquisitivo e data de início para calcular.</td></tr>';
  } else {
    r.proventos.forEach(p => corpo.appendChild(linhaVerba(p, 'provento')));
    r.descontos.forEach(d => corpo.appendChild(linhaVerba(d, 'desconto')));
  }

  $('rProventos').textContent = CF.moeda(r.totalProventos);
  $('rDescontos').textContent = CF.moeda(r.totalDescontos);
  $('rLiquido').textContent = CF.moeda(r.liquido);
  $('rBase').textContent = CF.moeda(r.base);
  $('rDiaria').textContent = CF.moeda(r.diaria);
  $('rBaseEnc').textContent = CF.moeda(r.baseEncargos);
  $('rModeloIR').textContent = r.ir.isento15270 ? 'isento — Lei 15.270/2025' : r.ir.valor ? r.ir.modelo : 'isento na faixa';
  $('rTabRef').textContent = `Tabelas: ${r.tabelaRef}`;

  const temErro = r.avisos.some(a => a.nivel === 'erro');
  const carimbo = $('rCarimbo');
  if (r.dobra) { carimbo.textContent = 'Em dobro'; carimbo.dataset.tom = 'alerta'; }
  else if (temErro) { carimbo.textContent = 'Pendente'; carimbo.dataset.tom = 'alerta'; }
  else if (r.diasAbono) { carimbo.textContent = 'Com abono'; carimbo.dataset.tom = 'ok'; }
  else { carimbo.textContent = 'Conferido'; carimbo.dataset.tom = 'ok'; }
}

function linhaVerba(v, tipo) {
  const tr = document.createElement('tr');
  tr.dataset.tipo = tipo;
  tr.innerHTML = `<td>${v.cod}</td><td>${v.desc}</td><td>${v.ref}</td>
    <td>${tipo === 'provento' ? CF.moeda(v.valor) : ''}</td>
    <td>${tipo === 'desconto' ? CF.moeda(v.valor) : ''}</td>`;
  return tr;
}

/* ---------- avisos ---------- */
function renderAvisos(r) {
  const ul = $('avisos');
  ul.innerHTML = '';
  const ordem = { erro: 0, atencao: 1, info: 2 };
  const lista = [...r.avisos].sort((a, b) => ordem[a.nivel] - ordem[b.nivel]);
  $('qtdAvisos').textContent = lista.filter(a => a.nivel !== 'info').length;

  if (!lista.length) {
    ul.innerHTML = '<li class="tudo-ok"><b>OK</b>Sem pendências. Complete os dados para a conferência legal.</li>';
    return;
  }
  const rotulo = { erro: 'Erro', atencao: 'Atenção', info: 'Nota' };
  lista.forEach(a => {
    const li = document.createElement('li');
    li.dataset.n = a.nivel;
    li.innerHTML = `<b>${rotulo[a.nivel]}</b><span>${escapar(a.texto)}</span>`;
    ul.appendChild(li);
  });
}

const escapar = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- ciclo de atualização ---------- */
function atualizar() {
  const estado = lerEstado();
  const r = CF.calcular(estado);
  ultimoResultado = { estado, r };
  salvarRascunho(estado);

  $('paFim').textContent = r.paFim ? CF.br(r.paFim) : '—';
  $('pcFim').textContent = r.pcFim ? CF.br(r.pcFim) : '—';
  $('diasDireito').textContent = `${r.diasDireito} dias`;
  $('abonoMax').textContent = `máx. ${r.abonoMax}`;
  $('venda').disabled = !estado.abonoOn;
  $('diasAbono').max = r.abonoMax;
  $('linhaTempo').innerHTML = textoLinhaTempo(r);
  $('diasUteis').disabled = !estado.dsrOn;
  $('diasRepouso').disabled = !estado.dsrOn;

  renderRecibo(estado, r);
  renderAvisos(r);
  renderCalendario(estado, r);
  renderChecagens(r);
}

function textoLinhaTempo(r) {
  if (!r.diasAbono) return 'Sem venda de dias.';
  if (!r.abono) return 'Informe o início do gozo para montar a sequência.';
  const gozo = r.periodos.filter(p => p.inicio && p.dias)
    .map(p => `<b>${p.dias} dias de férias</b> ${CF.br(p.inicio)}–${CF.br(p.fim)}`).join(' &rarr; ');
  const vend = `<b>${r.abono.dias} dias vendidos</b> ${CF.br(r.abono.inicio)}–${CF.br(r.abono.fim)}, trabalhando`;
  return r.abono.posicao === 'antes'
    ? `${vend} &rarr; ${gozo} &rarr; volta ao trabalho em ${CF.br(r.retornoTrabalho)}`
    : `${gozo} &rarr; volta ao trabalho em ${CF.br(r.retornoTrabalho)} &rarr; ${vend}`;
}

/* ---------- tabelas editáveis ---------- */
function carregarTabelas() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_TAB));
    if (salvo && salvo.inss && salvo.irrf) {
      salvo.irrf = salvo.irrf.map(f => ({ ...f, ate: f.ate === null ? Infinity : f.ate }));
      return salvo;
    }
  } catch (e) { /* tabela inválida no storage: usa o padrão */ }
  return JSON.parse(JSON.stringify(CF.TABELAS_PADRAO));
}

function salvarTabelas() {
  const copia = JSON.parse(JSON.stringify(tabelas, (k, v) => v === Infinity ? null : v));
  localStorage.setItem(CHAVE_TAB, JSON.stringify(copia));
}

function renderTabelas() {
  $('tabRef').value = tabelas.referencia;
  $('tabDep').value = tabelas.dependente;
  $('tabSimpl').value = tabelas.simplificado;

  const inss = $('tabINSS');
  inss.innerHTML = '<thead><tr><th>Até (R$)</th><th style="text-align:right">Alíquota %</th></tr></thead><tbody>' +
    tabelas.inss.map((f, i) => `<tr>
      <td><input type="number" step="0.01" data-t="inss" data-i="${i}" data-c="ate" value="${f.ate}"></td>
      <td><input type="number" step="0.01" data-t="inss" data-i="${i}" data-c="aliq" value="${f.aliq}"></td>
    </tr>`).join('') + '</tbody>';

  const irrf = $('tabIRRF');
  irrf.innerHTML = '<thead><tr><th>Até (R$)</th><th style="text-align:right">%</th><th style="text-align:right">Dedução</th></tr></thead><tbody>' +
    tabelas.irrf.map((f, i) => `<tr>
      <td><input type="${f.ate === Infinity ? 'text' : 'number'}" step="0.01" data-t="irrf" data-i="${i}" data-c="ate" value="${f.ate === Infinity ? 'acima' : f.ate}" ${f.ate === Infinity ? 'disabled' : ''}></td>
      <td><input type="number" step="0.01" data-t="irrf" data-i="${i}" data-c="aliq" value="${f.aliq}"></td>
      <td><input type="number" step="0.01" data-t="irrf" data-i="${i}" data-c="ded" value="${f.ded}"></td>
    </tr>`).join('') + '</tbody>';

  document.querySelectorAll('[data-t]').forEach(inp => {
    inp.addEventListener('input', e => {
      const { t, i, c } = e.target.dataset;
      tabelas[t][+i][c] = parseFloat(e.target.value) || 0;
      salvarTabelas();
      atualizar();
    });
  });
}

/* ---------- registro ---------- */
const lerRegistro = () => { try { return JSON.parse(localStorage.getItem(CHAVE_REGISTRO)) || []; } catch (e) { return []; } };
const gravarRegistro = l => localStorage.setItem(CHAVE_REGISTRO, JSON.stringify(l));

/* ---------- rascunho automático do formulário ---------- */
function lerRascunho() { try { return JSON.parse(localStorage.getItem(CHAVE_RASCUNHO)); } catch (e) { return null; } }
function salvarRascunho(estado) { localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify({ edicaoId, estado })); }
function apagarRascunho() { localStorage.removeItem(CHAVE_RASCUNHO); }

function salvarCalculo() {
  const { estado, r } = ultimoResultado;
  if (!estado.nome) { toast('Informe o nome do colaborador antes de salvar.', 'erro'); $('nome').focus(); return; }

  const lista = lerRegistro();
  const item = {
    id: edicaoId || String(Date.now()),
    salvoEm: new Date().toISOString(),
    estado,
    resumo: {
      nome: estado.nome,
      matricula: estado.matricula,
      pa: r.paIni ? `${CF.br(r.paIni)} – ${CF.br(r.paFim)}` : '—',
      inicio: r.periodos[0]?.inicio ? CF.br(r.periodos[0].inicio) : '—',
      dias: r.diasGozo,
      abono: r.diasAbono,
      sequencia: r.abono ? (r.abono.posicao === 'antes' ? 'venda antes do gozo' : 'venda depois do gozo') : '',
      retorno: r.retornoTrabalho ? CF.br(r.retornoTrabalho) : '—',
      liquido: r.liquido,
      erros: r.avisos.filter(a => a.nivel === 'erro').length
    }
  };
  const i = lista.findIndex(x => x.id === item.id);
  if (i >= 0) lista[i] = item; else lista.unshift(item);
  gravarRegistro(lista);
  edicaoId = item.id;
  renderRegistro();
  toast(i >= 0 ? 'Cálculo atualizado no registro.' : 'Cálculo salvo no registro.');
}

function renderRegistro() {
  const lista = lerRegistro();
  const corpo = $('listaCorpo');
  $('qtdRegistro').textContent = lista.length;
  $('listaVazia').hidden = lista.length > 0;
  $('lista').hidden = lista.length === 0;
  corpo.innerHTML = '';

  lista.forEach(item => {
    const s = item.resumo;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="nome">${escapar(s.nome)}${s.matricula ? ` <span class="num" style="color:var(--tinta-45)">· ${escapar(s.matricula)}</span>` : ''}</td>
      <td class="num">${s.pa}</td>
      <td class="num">${s.inicio}</td>
      <td class="num">${s.dias}${s.abono ? ` + ${s.abono} vendidos` : ''}${s.sequencia ? `<span style="display:block;font-size:11px;color:var(--tinta-45)">${s.sequencia}</span>` : ''}</td>
      <td class="num">${CF.moeda(s.liquido)}</td>
      <td><span class="marca-status" ${s.erros ? 'data-n="alerta"' : ''}>${s.erros ? s.erros + ' pendência' + (s.erros > 1 ? 's' : '') : 'conferido'}</span></td>
      <td><div class="lista__acoes">
        <button type="button" class="botao botao--pequeno botao--fantasma" data-abrir="${item.id}">Abrir</button>
        <button type="button" class="botao botao--pequeno botao--fantasma" data-duplicar="${item.id}">Duplicar</button>
        <button type="button" class="botao botao--pequeno botao--fantasma" data-excluir="${item.id}">Excluir</button>
      </div></td>`;
    corpo.appendChild(tr);
  });

  corpo.querySelectorAll('[data-abrir]').forEach(b => b.addEventListener('click', () => {
    const item = lerRegistro().find(x => x.id === b.dataset.abrir);
    if (!item) return;
    edicaoId = item.id;
    aplicarEstado(item.estado);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    toast(`Editando o cálculo de ${item.resumo.nome}.`);
  }));
  corpo.querySelectorAll('[data-duplicar]').forEach(b => b.addEventListener('click', () => {
    const item = lerRegistro().find(x => x.id === b.dataset.duplicar);
    if (!item) return;
    edicaoId = null;
    aplicarEstado(item.estado);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    toast('Cópia carregada. Ajuste os dados e salve como novo cálculo.');
  }));
  corpo.querySelectorAll('[data-excluir]').forEach(b => b.addEventListener('click', () => {
    const lista = lerRegistro().filter(x => x.id !== b.dataset.excluir);
    if (edicaoId === b.dataset.excluir) edicaoId = null;
    gravarRegistro(lista);
    renderRegistro();
    toast('Cálculo removido do registro.');
  }));
}

function exportarCSV() {
  const lista = lerRegistro();
  if (!lista.length) { toast('Não há cálculos para exportar.', 'erro'); return; }
  const cab = ['Colaborador','Matricula','Periodo aquisitivo','Inicio do gozo','Dias de gozo','Dias vendidos','Sequencia','Retorno ao trabalho','Liquido','Pendencias'];
  const linhas = lista.map(i => [
    i.resumo.nome, i.resumo.matricula, i.resumo.pa, i.resumo.inicio,
    i.resumo.dias, i.resumo.abono, i.resumo.sequencia || '', i.resumo.retorno || '',
    String(i.resumo.liquido).replace('.', ','), i.resumo.erros
  ]);
  const csv = [cab, ...linhas].map(l => l.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = 'registro-ferias.csv'; a.click();
  URL.revokeObjectURL(url);
  toast('CSV exportado.');
}

/* ---------- parecer da IA ---------- */
function lerConfigIA() { try { return JSON.parse(localStorage.getItem(CHAVE_IA)) || {}; } catch (e) { return {}; } }

function resumoParaIA() {
  const { estado, r } = ultimoResultado;
  const l = [];
  l.push(`Colaborador: ${estado.nome || '(não informado)'} | Cargo: ${estado.cargo || '-'} | Admissão: ${CF.br(r.admissao)}`);
  l.push(`Período aquisitivo: ${CF.br(r.paIni)} a ${CF.br(r.paFim)} | Limite do período concessivo: ${CF.br(r.pcFim)}`);
  l.push(`Faltas injustificadas: ${estado.faltas} | Dias de direito (art. 130): ${r.diasDireito} | Afastamento > 6 meses: ${estado.afast6 ? 'sim' : 'não'}`);
  l.push(`Programação: ${r.periodos.filter(p => p.inicio).map((p, i) => `${i + 1}º ${CF.br(p.inicio)} a ${CF.br(p.fim)} (${p.dias} dias, retorno ${CF.br(p.retorno)})`).join('; ') || 'sem datas'}`);
  l.push(`Dias de gozo: ${r.diasGozo} | Dias vendidos (abono, art. 143): ${r.diasAbono} | Adiantamento 13º: ${estado.adiant13 ? 'sim' : 'não'} | Pagamento em dobro: ${r.dobra ? 'SIM' : 'não'}`);
  if (r.abono) {
    l.push(`Posição dos dias vendidos: ${r.abono.posicao} do gozo — de ${CF.br(r.abono.inicio)} a ${CF.br(r.abono.fim)}, dias em que o colaborador trabalha normalmente.`);
    l.push(`Origem do acordo: ${estado.abonoOrigem === 'coletivo' ? 'acordo coletivo (férias coletivas)' : 'requerimento do empregado'} | Data do requerimento: ${estado.abonoRequerimento ? CF.br(CF.parseISO(estado.abonoRequerimento)) : 'não informada'}`);
    l.push(`Retorno ao trabalho: ${CF.br(r.retornoTrabalho)} | Fim do evento de férias: ${CF.br(r.fimEvento)}`);
  }
  l.push(`Base de cálculo: ${CF.moeda(r.base)} (salário ${CF.moeda(CF.num(estado.salario))}, variáveis ${CF.moeda(r.variaveis)}, DSR sobre variáveis ${CF.moeda(r.dsr)})`);
  l.push('Verbas:');
  r.proventos.forEach(p => l.push(`  + ${p.cod} ${p.desc} (${p.ref}): ${CF.moeda(p.valor)}`));
  r.descontos.forEach(d => l.push(`  - ${d.cod} ${d.desc} (${d.ref}): ${CF.moeda(d.valor)}`));
  l.push(`Total de proventos: ${CF.moeda(r.totalProventos)} | Descontos: ${CF.moeda(r.totalDescontos)} | Líquido: ${CF.moeda(r.liquido)}`);
  l.push(`Base de encargos: ${CF.moeda(r.baseEncargos)} | IRRF apurado por ${r.ir.modelo}${r.ir.isento15270 ? ' (zerado pelo redutor da Lei 15.270/2025)' : r.ir.reducao15270 ? ` (reduzido em ${CF.moeda(r.ir.reducao15270)} pela Lei 15.270/2025)` : ''} | Tabelas: ${r.tabelaRef}`);
  l.push('Verificações de calendário (data | regime | ponto):');
  r.verificacoes.forEach(v => l.push(`  ${v.dataBr} (${v.diaSemana}, ${v.natureza}) | ${SELOS[v.veredito]} | ${v.rotulo} — ${v.base}`));
  l.push('Alertas detectados pelo sistema:');
  r.avisos.forEach(a => l.push(`  [${a.nivel}] ${a.texto}`));
  return l.join('\n');
}

const PROMPT_SISTEMA = `Você é analista sênior de Departamento Pessoal no Brasil, especialista em férias, DSR e folha de pagamento, com domínio da CLT (arts. 129 a 145), da Constituição (art. 7º, XVII), da Lei 8.212/91, da Lei 4.749/65, das súmulas do TST e da jurisprudência do STF sobre encargos.

Você recebe o resultado de um cálculo de férias já feito por um sistema. Sua função é conferir e orientar, não recalcular tudo do zero.

Responda em português do Brasil, direto, no máximo 300 palavras, nesta estrutura:
## Conferência
Um parágrafo curto: o cálculo está coerente? Aponte divergência de valor só se tiver certeza aritmética.
## Riscos
Lista de riscos trabalhistas concretos deste caso (dobra, fracionamento irregular, início vedado, prazo de aviso e de pagamento, perda de direito). Cite o artigo. Se não houver risco, diga isso em uma linha.
## Próximos passos
Lista objetiva do que o DP deve executar, com prazos em datas.

Regras: não invente valores de tabela; se algo depender da competência vigente, diga para conferir. Não repita literalmente os alertas que o sistema já mostrou — agregue análise. Use apenas ## para títulos e - para listas.`;

async function pedirParecer() {
  const cfg = lerConfigIA();
  if (!cfg.chave) { toast('Configure a chave da API primeiro.', 'erro'); $('modalChave').showModal(); return; }

  const estadoEl = $('iaEstado'), saidaEl = $('iaSaida'), botao = $('btnIA');
  botao.disabled = true;
  saidaEl.hidden = true;
  estadoEl.hidden = false;
  estadoEl.innerHTML = '<span class="carregando">Analisando o cálculo…</span>';

  try {
    const resposta = await fetch(`${cfg.base.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${cfg.chave}` },
      body: JSON.stringify({
        model: cfg.modelo,
        messages: [
          { role: 'system', content: PROMPT_SISTEMA },
          { role: 'user', content: resumoParaIA() }
        ]
      })
    });

    if (!resposta.ok) {
      const txt = await resposta.text();
      let detalhe = txt;
      try { detalhe = JSON.parse(txt).error?.message || txt; } catch (e) { /* corpo não-JSON */ }
      throw new Error(`${resposta.status} — ${detalhe.slice(0, 300)}`);
    }

    const dados = await resposta.json();
    const texto = dados.choices?.[0]?.message?.content?.trim();
    if (!texto) throw new Error('A resposta chegou vazia. Confira o nome do modelo.');

    estadoEl.hidden = true;
    saidaEl.hidden = false;
    saidaEl.innerHTML = markdownSimples(texto);
  } catch (erro) {
    estadoEl.hidden = false;
    saidaEl.hidden = true;
    estadoEl.textContent = `Não foi possível obter o parecer: ${erro.message}`;
  } finally {
    botao.disabled = false;
  }
}

function markdownSimples(txt) {
  const linhas = escapar(txt).split('\n');
  let html = '', emLista = false;
  const inline = t => t
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/`(.+?)`/g, '<code>$1</code>');
  for (const linha of linhas) {
    const l = linha.trim();
    if (/^#{2,4}\s/.test(l)) {
      if (emLista) { html += '</ul>'; emLista = false; }
      html += `<h4>${inline(l.replace(/^#{2,4}\s*/, ''))}</h4>`;
    } else if (/^[-*]\s/.test(l)) {
      if (!emLista) { html += '<ul>'; emLista = true; }
      html += `<li>${inline(l.replace(/^[-*]\s*/, ''))}</li>`;
    } else if (!l) {
      if (emLista) { html += '</ul>'; emLista = false; }
    } else {
      if (emLista) { html += '</ul>'; emLista = false; }
      html += `<p>${inline(l)}</p>`;
    }
  }
  if (emLista) html += '</ul>';
  return html;
}

/* ---------- toast ---------- */
let timerToast;
function toast(msg, tom) {
  const el = $('toast');
  el.textContent = msg;
  el.dataset.tom = tom || 'ok';
  el.dataset.visivel = '1';
  clearTimeout(timerToast);
  timerToast = setTimeout(() => el.dataset.visivel = '0', 3600);
}

/* ---------- ligações ---------- */
function iniciar() {
  // período aquisitivo padrão: 12 meses encerrados no mês passado
  const hoje = new Date();
  const paIni = new Date(hoje.getFullYear() - 1, hoje.getMonth(), 1);
  calRef = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 1);

  renderTabelas();
  renderRegistro();

  const rascunho = lerRascunho();
  if (rascunho && rascunho.estado) {
    edicaoId = rascunho.edicaoId || null;
    aplicarEstado(rascunho.estado);
    toast('Rascunho anterior recuperado.');
  } else {
    $('paIni').value = CF.iso(paIni);
    renderPeriodos();
  }

  document.querySelectorAll('.entrada input, .entrada textarea, .entrada select').forEach(el => {
    if (el.dataset.t || el.dataset.campo) return;
    el.addEventListener('input', atualizar);
    el.addEventListener('change', atualizar);
  });

  ['tabRef','tabDep','tabSimpl'].forEach(id => $(id).addEventListener('input', () => {
    tabelas.referencia = $('tabRef').value;
    tabelas.dependente = parseFloat($('tabDep').value) || 0;
    tabelas.simplificado = parseFloat($('tabSimpl').value) || 0;
    salvarTabelas();
    atualizar();
  }));

  $('btnResetTab').addEventListener('click', () => {
    tabelas = JSON.parse(JSON.stringify(CF.TABELAS_PADRAO));
    salvarTabelas();
    renderTabelas();
    atualizar();
    toast('Tabelas restauradas para o padrão.');
  });

  $('btnAddPeriodo').addEventListener('click', () => {
    if (periodos.length >= 3) { toast('O fracionamento é limitado a 3 períodos (art. 134, §1º).', 'erro'); return; }
    periodos.push({ inicio: '', dias: 5 });
    periodoAtivo = periodos.length - 1;
    renderPeriodos();
    atualizar();
  });

  $('calAnt').addEventListener('click', () => { calRef = CF.addMeses(calRef, -1); atualizar(); });
  $('calProx').addEventListener('click', () => { calRef = CF.addMeses(calRef, 1); atualizar(); });

  $('btnSalvar').addEventListener('click', salvarCalculo);
  $('btnCSV').addEventListener('click', exportarCSV);
  $('btnImprimir').addEventListener('click', () => window.print());
  $('btnIA').addEventListener('click', pedirParecer);

  $('btnLimpar').addEventListener('click', () => {
    edicaoId = null;
    document.querySelectorAll('.entrada input[type=text]:not(#tabRef), .entrada input[type=date]').forEach(el => { if (!el.dataset.t) el.value = ''; });
    $('nome').value = ''; $('matricula').value = ''; $('cargo').value = '';
    $('faltas').value = 0; $('afast6').checked = false; $('abonoOn').checked = false;
    $('adiant13').checked = false; $('outrosRend').value = 0; $('outrosDesc').value = 0;
    $('diasAbono').value = 10; $('abonoRequerimento').value = '';
    $('abonoPosicao').value = 'depois'; $('abonoOrigem').value = 'empregado';
    $('pensao').value = 0; $('dependentes').value = 0;
    $('paIni').value = CF.iso(paIni);
    periodos = [{ inicio: '', dias: 30 }];
    periodoAtivo = 0;
    renderPeriodos();
    apagarRascunho();
    atualizar();
    toast('Campos limpos. O registro de cálculos foi mantido.');
  });

  // modal da chave
  const cfg = lerConfigIA();
  if (cfg.base) $('iaBase').value = cfg.base;
  if (cfg.modelo) $('iaModelo').value = cfg.modelo;
  if (cfg.chave) { $('iaChave').value = cfg.chave; $('iaEstado').textContent = `Conectado ao modelo ${cfg.modelo}. Clique para pedir o parecer do cálculo atual.`; }

  $('btnChave').addEventListener('click', () => $('modalChave').showModal());
  $('btnSalvarChave').addEventListener('click', () => {
    const dados = { base: $('iaBase').value.trim(), modelo: $('iaModelo').value.trim(), chave: $('iaChave').value.trim() };
    if (!dados.chave) { toast('Informe a chave da API.', 'erro'); return; }
    localStorage.setItem(CHAVE_IA, JSON.stringify(dados));
    $('iaEstado').hidden = false;
    $('iaEstado').textContent = `Conectado ao modelo ${dados.modelo}. Clique para pedir o parecer do cálculo atual.`;
    $('modalChave').close();
    toast('Chave salva neste navegador.');
  });
  $('btnApagarChave').addEventListener('click', () => {
    localStorage.removeItem(CHAVE_IA);
    $('iaChave').value = '';
    $('iaEstado').hidden = false;
    $('iaEstado').textContent = 'Configure a chave para receber a análise do cálculo.';
    $('modalChave').close();
    toast('Chave apagada.');
  });

  atualizar();
}

document.addEventListener('DOMContentLoaded', iniciar);
