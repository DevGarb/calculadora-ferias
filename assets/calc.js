/* =====================================================================
   calc.js — núcleo de cálculo de férias (CLT)
   Referências: CLT arts. 129 a 145, CF art. 7º XVII, Lei 8.212/91,
   Lei 4.749/65, STF Tema 985, Súmula 172 TST, Súmula 386 STJ.
   ===================================================================== */

const CF = (() => {

  /* ---------- datas ---------- */
  const pad = n => String(n).padStart(2, '0');

  function parseISO(s) {
    if (!s) return null;
    const [y, m, d] = s.split('-').map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
  }
  function iso(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  function br(d) { return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : '—'; }
  function addDias(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function addMeses(d, n) {
    const x = new Date(d.getFullYear(), d.getMonth() + n, 1);
    const ultimo = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
    x.setDate(Math.min(d.getDate(), ultimo));
    return x;
  }
  /** Período de 12 meses: 01/03/2024 → 28/02/2025 */
  function fimPeriodo12(ini) { return addDias(addMeses(ini, 12), -1); }

  /* ---------- feriados nacionais ---------- */
  function pascoa(ano) {
    const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
    const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mes = Math.floor((h + l - 7 * m + 114) / 31);
    const dia = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(ano, mes - 1, dia);
  }

  const _cacheFer = {};
  function feriadosAno(ano) {
    if (_cacheFer[ano]) return _cacheFer[ano];
    const p = pascoa(ano);
    const lista = [
      { d: new Date(ano, 0, 1), nome: 'Confraternização Universal', tipo: 'nacional' },
      { d: addDias(p, -48), nome: 'Carnaval (segunda)', tipo: 'facultativo' },
      { d: addDias(p, -47), nome: 'Carnaval (terça)', tipo: 'facultativo' },
      { d: addDias(p, -46), nome: 'Quarta-feira de Cinzas', tipo: 'facultativo' },
      { d: addDias(p, -2), nome: 'Sexta-feira Santa', tipo: 'nacional' },
      { d: new Date(ano, 3, 21), nome: 'Tiradentes', tipo: 'nacional' },
      { d: new Date(ano, 4, 1), nome: 'Dia do Trabalho', tipo: 'nacional' },
      { d: addDias(p, 60), nome: 'Corpus Christi', tipo: 'facultativo' },
      { d: new Date(ano, 8, 7), nome: 'Independência', tipo: 'nacional' },
      { d: new Date(ano, 9, 12), nome: 'N. Sra. Aparecida', tipo: 'nacional' },
      { d: new Date(ano, 10, 2), nome: 'Finados', tipo: 'nacional' },
      { d: new Date(ano, 10, 15), nome: 'Proclamação da República', tipo: 'nacional' },
      { d: new Date(ano, 10, 20), nome: 'Consciência Negra', tipo: 'nacional' },
      { d: new Date(ano, 11, 25), nome: 'Natal', tipo: 'nacional' }
    ];
    const mapa = {};
    lista.forEach(f => { mapa[iso(f.d)] = { nome: f.nome, tipo: f.tipo }; });
    _cacheFer[ano] = mapa;
    return mapa;
  }

  /** Consulta feriado em uma data, considerando locais informados. */
  function feriado(d, cfg) {
    const k = iso(d);
    const local = (cfg.feriadosLocais || {})[k];
    if (local) return { nome: local, tipo: 'local' };
    const f = feriadosAno(d.getFullYear())[k];
    if (!f) return null;
    if (f.tipo === 'facultativo' && !cfg.considerarFacultativos) return null;
    return f;
  }

  /** Dia de repouso: domingo sempre; sábado se a empresa o trata como descanso. */
  function repouso(d, cfg) {
    const dow = d.getDay();
    if (dow === 0) return 'DSR (domingo)';
    if (dow === 6 && cfg.sabadoRepouso) return 'Descanso (sábado)';
    return null;
  }

  const DIAS_SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const diaSemana = d => DIAS_SEMANA[d.getDay()];

  /** Rótulo curto do dia. Ex.: "DSR (domingo)", "Feriado — Natal", "Dia útil". */
  function natureza(d, cfg) {
    const f = feriado(d, cfg), rp = repouso(d, cfg);
    if (f) return `Feriado — ${f.nome}`;
    if (rp) return rp;
    return 'Dia útil';
  }
  /** Mesma informação em forma de frase, para texto corrido. */
  function naturezaFrase(d, cfg) {
    const f = feriado(d, cfg);
    if (f) return `${diaSemana(d)}, feriado de ${f.nome}`;
    if (d.getDay() === 0) return 'domingo, o repouso semanal remunerado';
    if (repouso(d, cfg)) return 'sábado, tratado como dia de descanso na configuração da empresa';
    return `${diaSemana(d)}, dia útil`;
  }

  /** Anda para frente/trás até cair num dia de trabalho. */
  function proximoUtil(d, cfg) { let x = d, i = 0; while ((repouso(x, cfg) || feriado(x, cfg)) && i++ < 20) x = addDias(x, 1); return x; }
  function utilAnterior(d, cfg) { let x = d, i = 0; while ((repouso(x, cfg) || feriado(x, cfg)) && i++ < 20) x = addDias(x, -1); return x; }

  /* ---------- art. 130: dias de direito por faltas injustificadas ---------- */
  function diasPorFaltas(faltas) {
    const f = Math.max(0, Math.floor(faltas || 0));
    if (f <= 5) return 30;
    if (f <= 14) return 24;
    if (f <= 23) return 18;
    if (f <= 32) return 12;
    return 0;
  }

  /* ---------- tabelas oficiais (editáveis na tela) ----------
     INSS: Portaria Interministerial MPS/MF nº 13/2026 (salário mínimo R$1.621,00).
     IRRF: faixas inalteradas desde 2015; dependente e desconto simplificado idem 2025. */
  const TABELAS_PADRAO = {
    referencia: 'Competência 2026 (Portaria MPS/MF nº 13/2026 — conferir vigência)',
    inss: [
      { ate: 1621.00, aliq: 7.5 },
      { ate: 2902.84, aliq: 9 },
      { ate: 4354.27, aliq: 12 },
      { ate: 8475.55, aliq: 14 }
    ],
    irrf: [
      { ate: 2428.80, aliq: 0, ded: 0 },
      { ate: 2826.65, aliq: 7.5, ded: 182.16 },
      { ate: 3751.05, aliq: 15, ded: 394.16 },
      { ate: 4664.68, aliq: 22.5, ded: 675.49 },
      { ate: Infinity, aliq: 27.5, ded: 908.73 }
    ],
    dependente: 189.59,
    simplificado: 607.20
  };

  function calcINSS(base, faixas) {
    let acum = 0, contrib = 0, anterior = 0;
    for (const f of faixas) {
      const teto = Math.min(base, f.ate);
      if (teto > anterior) contrib += (teto - anterior) * (f.aliq / 100);
      anterior = f.ate;
      acum = teto;
      if (base <= f.ate) break;
    }
    return round2(contrib);
  }

  /* ---------- Lei 15.270/2025: redução/isenção na tabela mensal do IRRF ----------
     Em vigor desde 01/01/2026. Testa e calcula sobre o rendimento BRUTO sujeito
     à incidência mensal (antes do INSS) — não sobre a base após deduções —
     conforme os exemplos oficiais da Receita Federal. A redução não gera
     imposto negativo: no máximo zera o valor apurado na tabela.
     A lei cobre expressamente salário e 13º. Férias GOZADAS são tributadas
     pela mesma tabela progressiva mensal, então a redução se aplica pela
     mesma lógica — mas não há exemplo oficial específico para férias;
     confirme com o contador antes de fechar a folha. Isso não se confunde
     com a isenção de férias INDENIZADAS em rescisão, que já existia antes
     desta lei por natureza indenizatória (Súmula 125 do TST). */
  const LEI_15270_ISENCAO = 5000;
  const LEI_15270_REDUCAO_ATE = 7350;
  const LEI_15270_A = 978.62;
  const LEI_15270_B = 0.133145;

  function calcIRRF(baseBruta, inss, dependentes, pensao, tab) {
    const faixa = b => tab.irrf.find(f => b <= f.ate) || tab.irrf[tab.irrf.length - 1];
    const imposto = b => {
      const f = faixa(b);
      return Math.max(0, round2(b * (f.aliq / 100) - f.ded));
    };
    const baseLegal = Math.max(0, baseBruta - inss - (dependentes || 0) * tab.dependente - (pensao || 0));
    const baseSimpl = Math.max(0, baseBruta - tab.simplificado);
    const impLegal = imposto(baseLegal);
    const impSimpl = imposto(baseSimpl);
    const usaSimpl = impSimpl < impLegal;
    const base = usaSimpl ? baseSimpl : baseLegal;
    const apurado = usaSimpl ? impSimpl : impLegal;

    const isento15270 = baseBruta <= LEI_15270_ISENCAO;
    const reducao15270 = isento15270 ? apurado
      : baseBruta <= LEI_15270_REDUCAO_ATE ? Math.min(apurado, Math.max(0, round2(LEI_15270_A - LEI_15270_B * baseBruta)))
      : 0;
    const valor = round2(apurado - reducao15270);

    return {
      valor, apurado, base,
      aliquota: faixa(base).aliq,
      modelo: usaSimpl ? 'desconto simplificado' : 'deduções legais',
      isento15270, reducao15270
    };
  }

  const round2 = v => Math.round((v + Number.EPSILON) * 100) / 100;
  const pct = v => `${(Math.round(v * 100) / 100).toFixed(2).replace('.', ',')}%`;
  const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0; };

  /* ---------- validação do início do gozo (art. 134 §3º) ---------- */
  function validaInicio(d, cfg) {
    const problemas = [];
    if (repouso(d, cfg) || feriado(d, cfg)) {
      problemas.push(`o próprio início cai em ${naturezaFrase(d, cfg)}`);
    }
    for (let i = 1; i <= 2; i++) {
      const alvo = addDias(d, i);
      if (repouso(alvo, cfg) || feriado(alvo, cfg)) {
        problemas.push(`${br(alvo)} é ${naturezaFrase(alvo, cfg)}, dentro dos 2 dias seguintes ao início`);
      }
    }
    return problemas;
  }

  /* ---------- fracionamento (art. 134 §1º) ---------- */
  function validaFracionamento(periodos) {
    const avisos = [];
    const ativos = periodos.filter(p => p.dias > 0);
    if (ativos.length <= 1) return avisos;
    if (ativos.length > 3) {
      avisos.push({ nivel: 'erro', texto: 'Fracionamento em mais de 3 períodos é vedado (art. 134, §1º).' });
    }
    if (!ativos.some(p => p.dias >= 14)) {
      avisos.push({ nivel: 'erro', texto: 'Nenhum período tem 14 dias corridos ou mais. Um dos períodos precisa ter no mínimo 14 dias (art. 134, §1º).' });
    }
    if (ativos.some(p => p.dias < 5)) {
      avisos.push({ nivel: 'erro', texto: 'Há período com menos de 5 dias corridos. O mínimo dos demais períodos é 5 dias (art. 134, §1º).' });
    }
    return avisos;
  }

  /* ===================================================================
     CÁLCULO PRINCIPAL
     =================================================================== */
  function calcular(s) {
    const tab = s.tabelas || TABELAS_PADRAO;
    const cfg = {
      sabadoRepouso: !!s.sabadoRepouso,
      considerarFacultativos: !!s.considerarFacultativos,
      feriadosLocais: s.feriadosLocais || {}
    };

    const avisos = [];
    const admissao = parseISO(s.admissao);
    const paIni = parseISO(s.paIni);
    const paFim = paIni ? fimPeriodo12(paIni) : null;
    const pcFim = paIni ? fimPeriodo12(addDias(paFim, 1)) : null; // período concessivo

    /* --- direito em dias --- */
    let diasDireito = s.afast6 ? 0 : diasPorFaltas(s.faltas);
    if (s.afast6) {
      avisos.push({ nivel: 'erro', texto: 'Afastamento por auxílio-doença/acidentário superior a 6 meses no período aquisitivo: o colaborador perde o direito às férias desse período e um novo período aquisitivo se inicia no retorno (art. 133, IV e §2º).' });
    } else if (diasDireito === 0) {
      avisos.push({ nivel: 'erro', texto: `${s.faltas} faltas injustificadas no período aquisitivo. Acima de 32 faltas o colaborador não tem direito a férias (art. 130, IV).` });
    } else if (diasDireito < 30) {
      avisos.push({ nivel: 'atencao', texto: `${s.faltas} faltas injustificadas reduzem o direito para ${diasDireito} dias (art. 130).` });
    }

    /* --- abono pecuniário (art. 143) --- */
    const abonoMax = Math.floor(diasDireito / 3);
    let diasAbono = s.abonoOn ? Math.min(Math.max(0, Math.floor(num(s.diasAbono))), abonoMax) : 0;
    if (s.abonoOn && Math.floor(num(s.diasAbono)) > abonoMax) {
      avisos.push({ nivel: 'atencao', texto: `Abono pecuniário limitado a 1/3 do direito: máximo de ${abonoMax} dias. Valor ajustado.` });
    }

    /* --- períodos de gozo --- */
    const periodos = (s.periodos || []).map(p => {
      const ini = parseISO(p.inicio);
      const dias = Math.max(0, Math.floor(num(p.dias)));
      const fim = ini && dias > 0 ? addDias(ini, dias - 1) : null;
      return { inicio: ini, dias, fim, retorno: fim ? addDias(fim, 1) : null, problemas: ini ? validaInicio(ini, cfg) : [] };
    });

    const diasGozo = periodos.reduce((a, p) => a + p.dias, 0);
    const diasEsperados = diasDireito - diasAbono;

    if (diasDireito > 0 && diasGozo !== diasEsperados) {
      avisos.push({
        nivel: 'atencao',
        texto: `Dias programados (${diasGozo}) diferem do saldo a gozar (${diasEsperados} = ${diasDireito} de direito − ${diasAbono} de abono). O cálculo usa os dias programados.`
      });
    }

    validaFracionamento(periodos).forEach(a => avisos.push(a));

    periodos.forEach((p, i) => {
      const rot = periodos.length > 1 ? `${i + 1}º período: ` : '';
      p.problemas.forEach(txt => avisos.push({
        nivel: 'erro',
        texto: `${rot}${txt}. É vedado iniciar as férias no dia de repouso, em feriado, ou nos 2 dias que os antecedem (art. 134, §3º).`
      }));
    });

    /* --- blocos na linha do tempo --- */
    const ativos = periodos.filter(p => p.inicio && p.dias > 0).sort((a, b) => a.inicio - b.inicio);
    for (let i = 1; i < ativos.length; i++) {
      if (ativos[i].inicio <= ativos[i - 1].fim) {
        avisos.push({ nivel: 'erro', texto: `Os períodos ${br(ativos[i - 1].inicio)}–${br(ativos[i - 1].fim)} e ${br(ativos[i].inicio)}–${br(ativos[i].fim)} se sobrepõem.` });
      }
    }

    /* --- onde os dias vendidos entram na linha do tempo (art. 143) ---
       Nos dias vendidos o colaborador trabalha e recebe o abono por fora.
       'antes'  : trabalha os dias vendidos e só então inicia o gozo.
       'depois' : goza as férias, retorna ao trabalho e cumpre os dias vendidos. */
    const posicaoAbono = s.abonoPosicao === 'antes' ? 'antes' : 'depois';
    let abono = null;
    if (diasAbono > 0 && ativos.length) {
      let ini, fim;
      if (posicaoAbono === 'antes') {
        fim = addDias(ativos[0].inicio, -1);
        ini = addDias(fim, -(diasAbono - 1));
      } else {
        ini = addDias(ativos[ativos.length - 1].fim, 1);
        fim = addDias(ini, diasAbono - 1);
      }
      abono = { inicio: ini, fim, dias: diasAbono, posicao: posicaoAbono };
    }

    const primeiro = ativos[0] || null;
    const ultimo = ativos[ativos.length - 1] || null;
    const retornoTrabalho = ultimo ? addDias(ultimo.fim, 1) : null;
    const inicioEvento = abono && abono.posicao === 'antes' ? abono.inicio : (primeiro ? primeiro.inicio : null);
    const fimEvento = abono && abono.posicao === 'depois' ? abono.fim : (ultimo ? ultimo.fim : null);

    /* --- prazos --- */
    let dobra = false;
    if (primeiro && pcFim && primeiro.inicio > pcFim) {
      dobra = true;
      avisos.push({ nivel: 'erro', texto: `Período concessivo encerrado em ${br(pcFim)}. Férias concedidas após esse prazo são pagas em dobro (art. 137). A parcela dobrada tem natureza indenizatória — sem INSS e sem IRRF.` });
    } else if (primeiro && pcFim) {
      const faltamDias = Math.round((pcFim - primeiro.inicio) / 86400000);
      if (faltamDias < 60) {
        avisos.push({ nivel: 'atencao', texto: `Restam ${faltamDias} dias até o fim do período concessivo (${br(pcFim)}). Programar com folga evita a dobra.` });
      }
    }

    if (primeiro) {
      const aviso30 = addDias(primeiro.inicio, -30);
      const pagamento = addDias(inicioEvento, -2);
      avisos.push({ nivel: 'info', texto: `Aviso de férias ao colaborador até ${br(aviso30)} — 30 dias de antecedência (art. 135).` });
      avisos.push({ nivel: 'info', texto: `Pagamento das férias e do abono até ${br(pagamento)} — no máximo 2 dias antes do início do período (art. 145).` });
      const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
      if (aviso30 < hoje && primeiro.inicio > hoje) {
        avisos.push({ nivel: 'atencao', texto: `O prazo do aviso prévio de férias (${br(aviso30)}) já passou. Formalize o aviso e registre a ciência do colaborador.` });
      }
    }

    if (retornoTrabalho) {
      if (repouso(retornoTrabalho, cfg) || feriado(retornoTrabalho, cfg)) {
        const proximo = proximoUtil(retornoTrabalho, cfg);
        avisos.push({ nivel: 'atencao', texto: `O retorno formal, ${br(retornoTrabalho)}, é ${naturezaFrase(retornoTrabalho, cfg)}. Isso é permitido — a lei só restringe o início das férias. O colaborador reassume de fato em ${br(proximo)}; lance repouso no ponto, não falta. Veja o detalhe em Verificações de calendário.` });
      }
    }

    /* --- acordo de venda de dias --- */
    if (diasAbono > 0) {
      if (abono) {
        avisos.push({
          nivel: 'info',
          texto: abono.posicao === 'antes'
            ? `Sequência: os ${abono.dias} dias vendidos correm de ${br(abono.inicio)} a ${br(abono.fim)} com o colaborador na rotina normal de trabalho; o gozo começa em ${br(primeiro.inicio)} e ele volta ao trabalho em ${br(retornoTrabalho)}.`
            : `Sequência: gozo de ${br(primeiro.inicio)} a ${br(ultimo.fim)}; o colaborador volta ao trabalho em ${br(retornoTrabalho)} e os ${abono.dias} dias vendidos correm até ${br(abono.fim)}.`
        });
      } else {
        avisos.push({ nivel: 'atencao', texto: 'Há dias vendidos sem período de gozo com data. Informe o início do gozo para posicionar o abono na linha do tempo.' });
      }

      const requerimento = parseISO(s.abonoRequerimento);
      const limiteReq = paFim ? addDias(paFim, -15) : null;
      if (!requerimento) {
        avisos.push({ nivel: 'atencao', texto: `Registre a data do requerimento do abono. O pedido deve ser feito até 15 dias antes do término do período aquisitivo${limiteReq ? ', ou seja, até ' + br(limiteReq) : ''} (art. 143, §1º).` });
      } else if (limiteReq && requerimento > limiteReq) {
        avisos.push({ nivel: 'erro', texto: `Requerimento do abono em ${br(requerimento)}, depois do limite de ${br(limiteReq)} — 15 dias antes do fim do período aquisitivo. Fora do prazo a empresa não é obrigada a aceitar a conversão (art. 143, §1º).` });
      }

      if (s.abonoOrigem === 'coletivo') {
        avisos.push({ nivel: 'info', texto: 'Em férias coletivas a conversão em abono pecuniário só vale se estiver prevista em acordo coletivo, e vale para todos os empregados alcançados (art. 143, §2º).' });
      }

      if (posicaoAbono === 'depois') {
        avisos.push({ nivel: 'info', texto: 'Os dias vendidos são dias corridos convertidos em dinheiro, não afastamento: nesse intervalo o colaborador cumpre a jornada normal e recebe o salário da competência além do abono. Não lance esses dias como férias no ponto.' });
      }
    }

    if (admissao && paIni && admissao > paIni) {
      avisos.push({ nivel: 'atencao', texto: 'Início do período aquisitivo é anterior à admissão. Confira as datas.' });
    }

    /* --- remuneração base --- */
    const salario = num(s.salario);
    const he = num(s.he), an = num(s.an), com = num(s.comissoes), adic = num(s.adicional);
    const variaveis = he + an + com;
    let dsr = 0;
    if (s.dsrOn && variaveis > 0) {
      const du = Math.max(1, Math.floor(num(s.diasUteis) || 25));
      const dr = Math.max(0, Math.floor(num(s.diasRepouso) || 5));
      dsr = round2(variaveis / du * dr);
    }
    const base = round2(salario + variaveis + adic + dsr);
    const diaria = base / 30;

    if (base > 0 && variaveis > 0 && !s.dsrOn) {
      avisos.push({ nivel: 'atencao', texto: 'Há verbas variáveis sem reflexo de DSR. Horas extras habituais e comissões repercutem no repouso semanal remunerado (Súmula 172 do TST) e integram a base das férias.' });
    }

    /* --- proventos --- */
    const vFeriasSimples = round2(diaria * diasGozo);
    const vTercoFerias = round2(vFeriasSimples / 3);
    const vFeriasDobra = dobra ? vFeriasSimples : 0;
    const vTercoDobra = dobra ? vTercoFerias : 0;
    const vAbono = round2(diaria * diasAbono);
    const vTercoAbono = round2(vAbono / 3);
    const vAdiant13 = s.adiant13 ? round2(base / 2) : 0;

    const proventos = [];
    if (vFeriasSimples) proventos.push({ cod: '0110', desc: 'Férias gozadas', ref: `${diasGozo} dias`, valor: vFeriasSimples });
    if (vTercoFerias) proventos.push({ cod: '0120', desc: '1/3 constitucional', ref: '33,33%', valor: vTercoFerias });
    if (vFeriasDobra) proventos.push({ cod: '0115', desc: 'Férias em dobro (art. 137)', ref: `${diasGozo} dias`, valor: vFeriasDobra });
    if (vTercoDobra) proventos.push({ cod: '0125', desc: '1/3 sobre férias em dobro', ref: '33,33%', valor: vTercoDobra });
    if (vAbono) proventos.push({ cod: '0130', desc: 'Abono pecuniário', ref: `${diasAbono} dias`, valor: vAbono });
    if (vTercoAbono) proventos.push({ cod: '0140', desc: '1/3 sobre abono pecuniário', ref: '33,33%', valor: vTercoAbono });
    if (vAdiant13) proventos.push({ cod: '0150', desc: 'Adiantamento 1ª parcela 13º', ref: '50%', valor: vAdiant13 });

    const totalProventos = round2(proventos.reduce((a, p) => a + p.valor, 0));

    /* --- descontos --- */
    const outrosRend = num(s.outrosRend);
    const baseEncargos = round2(vFeriasSimples + vTercoFerias + outrosRend); // dobra e abono ficam de fora
    const inss = calcINSS(baseEncargos, tab.inss);
    const pensaoValor = round2(baseEncargos * (num(s.pensao) / 100));
    const ir = calcIRRF(baseEncargos, inss, Math.floor(num(s.dependentes)), pensaoValor, tab);
    const outrosDesc = num(s.outrosDesc);

    const descontos = [];
    if (inss) descontos.push({ cod: '9010', desc: 'INSS sobre férias', ref: `${pct(inss / baseEncargos * 100)} efetivo`, valor: inss });
    if (ir.valor) descontos.push({ cod: '9020', desc: 'IRRF sobre férias', ref: pct(ir.aliquota), valor: ir.valor });
    if (pensaoValor) descontos.push({ cod: '9030', desc: 'Pensão alimentícia', ref: pct(num(s.pensao)), valor: pensaoValor });
    if (outrosDesc) descontos.push({ cod: '9090', desc: 'Outros descontos', ref: '—', valor: outrosDesc });

    const totalDescontos = round2(descontos.reduce((a, d) => a + d.valor, 0));
    const liquido = round2(totalProventos - totalDescontos);

    if (vAbono) {
      avisos.push({ nivel: 'info', texto: 'Abono pecuniário e seu 1/3 não sofrem incidência de INSS nem de IRRF (art. 28, §9º, "e", 6 da Lei 8.212/91 e Súmula 386 do STJ).' });
    }
    if (vAdiant13) {
      avisos.push({ nivel: 'info', texto: 'O adiantamento do 13º não sofre retenção agora: INSS e IRRF do 13º incidem sobre o valor integral na 2ª parcela, em dezembro.' });
    }
    if (vTercoFerias) {
      avisos.push({ nivel: 'info', texto: 'O 1/3 constitucional integra a base do INSS desde 15/09/2020 (STF, Tema 985).' });
    }
    if (baseEncargos > 0 && ir.isento15270) {
      avisos.push({ nivel: 'info', texto: `Rendimento bruto de ${moeda(baseEncargos)} está dentro do limite de ${moeda(LEI_15270_ISENCAO)}: IRRF zerado pelo redutor da Lei 15.270/2025 (vigente desde 01/01/2026). A lei cobre expressamente salário e 13º; sobre férias gozadas aplica-se pela mesma lógica da tabela mensal, mas sem exemplo oficial específico — confirme com o contador.` });
    } else if (ir.reducao15270 > 0) {
      avisos.push({ nivel: 'info', texto: `IRRF reduzido em ${moeda(ir.reducao15270)} pelo redutor da Lei 15.270/2025 (rendimento bruto entre ${moeda(LEI_15270_ISENCAO)} e ${moeda(LEI_15270_REDUCAO_ATE)}). Sem exemplo oficial específico para férias gozadas — confirme com o contador.` });
    }
    if (outrosRend > 0) {
      avisos.push({ nivel: 'atencao', texto: 'Outros rendimentos do mês somados à base — INSS e IRRF calculados sobre o total pago na competência.' });
    }

    /* ===============================================================
       VERIFICAÇÕES DE CALENDÁRIO
       Cada item diz o que a data é e sob que regime ela está:
       vedado por lei | permitido por lei | exige providência | acordo
       =============================================================== */
    const verificacoes = [];
    const marcar = (data, rotulo, veredito, texto, base) => verificacoes.push({
      data, dataBr: br(data), diaSemana: diaSemana(data), natureza: natureza(data, cfg), rotulo, veredito, texto, base
    });

    // início de cada período de gozo
    ativos.forEach((p, i) => {
      const rot = ativos.length > 1 ? `Início do ${i + 1}º período de gozo` : 'Início do gozo';
      if (p.problemas.length) {
        marcar(p.inicio, rot, 'vedado',
          `${p.problemas.join('; ')}. Iniciar férias em dia de repouso, em feriado ou nos dois dias que os antecedem é proibido. A regra é legal e não pode ser afastada por acordo nem por pedido do colaborador — escolha outra data de início.`,
          'CLT art. 134, §3º');
      } else {
        marcar(p.inicio, rot, 'lei',
          'Data livre para iniciar: não é repouso nem feriado, e não há repouso ou feriado nos dois dias seguintes.',
          'CLT art. 134, §3º');
      }
      const vespera = addDias(p.inicio, -1);
      if (repouso(vespera, cfg) || feriado(vespera, cfg)) {
        marcar(vespera, `Véspera do ${ativos.length > 1 ? (i + 1) + 'º ' : ''}início`, 'lei',
          `É ${naturezaFrase(vespera, cfg)} e não integra as férias: a contagem dos dias corridos só começa em ${br(p.inicio)}. O colaborador não "perde" esse descanso, mas ele também não é abatido do saldo.`,
          'CLT art. 130');
      }
    });

    // feriados e repousos dentro do gozo
    const feriadosNoGozo = [];
    ativos.forEach(p => {
      for (let k = 0; k < p.dias; k++) {
        const d = addDias(p.inicio, k);
        const f = feriado(d, cfg);
        if (f) feriadosNoGozo.push({ d, nome: f.nome });
      }
    });
    if (feriadosNoGozo.length) {
      marcar(feriadosNoGozo[0].d, `${feriadosNoGozo.length} feriado${feriadosNoGozo.length > 1 ? 's' : ''} dentro do gozo`, 'lei',
        `${feriadosNoGozo.map(x => `${br(x.d)} (${x.nome})`).join(', ')}. Férias correm em dias corridos: feriados e repousos que caem dentro do período não prorrogam, não suspendem e não geram dia a mais. O colaborador não tem direito a compensação por isso.`,
        'CLT art. 130');
    }

    // retorno ao trabalho
    if (retornoTrabalho) {
      const rp = repouso(retornoTrabalho, cfg), fr = feriado(retornoTrabalho, cfg);
      if (rp || fr) {
        const efetivo = proximoUtil(retornoTrabalho, cfg);
        marcar(retornoTrabalho, 'Retorno ao trabalho', 'lei',
          `É ${naturezaFrase(retornoTrabalho, cfg)} — e isso é permitido. A CLT regula apenas o início das férias; sobre o encerramento e o retorno ela é silente, então terminar o gozo na véspera de um repouso não é irregular. O retorno formal é ${br(retornoTrabalho)} e a reassunção efetiva em ${br(efetivo)} (${diaSemana(efetivo)}). No ponto, lance repouso — nunca falta. Se a convenção coletiva ou a política interna exigir retorno em dia útil, aí a restrição existe por acordo, não por lei.`,
          'CLT art. 134, §3º — restringe só o início');
      } else {
        marcar(retornoTrabalho, 'Retorno ao trabalho', 'lei',
          `É ${naturezaFrase(retornoTrabalho, cfg)}: reassunção normal, sem providência extra no ponto.`,
          'CLT art. 130');
      }
    }

    // posição dos dias vendidos
    if (abono) {
      let semServico = 0;
      for (let k = 0; k < abono.dias; k++) {
        const d = addDias(abono.inicio, k);
        if (repouso(d, cfg) || feriado(d, cfg)) semServico++;
      }
      marcar(abono.inicio, `Dias vendidos ${abono.posicao === 'antes' ? 'antes' : 'depois'} do gozo`, 'acordo',
        `A lei autoriza converter até 1/3 das férias em dinheiro, mas não diz em que ponto do calendário esses dias ficam. Colocá-los ${abono.posicao === 'antes' ? 'antes' : 'depois'} do gozo é decisão de acordo individual, convenção coletiva ou política da empresa — não há regra legal impondo um ou outro. Registre a opção escolhida no aviso de férias e no recibo.${semServico ? ` Dos ${abono.dias} dias vendidos, ${semServico} caem em repouso ou feriado: são dias corridos convertidos em dinheiro, sem prestação de serviço.` : ''}`,
        'CLT art. 143');
    }

    // prazo de pagamento
    if (inicioEvento) {
      const limitePgto = addDias(inicioEvento, -2);
      if (repouso(limitePgto, cfg) || feriado(limitePgto, cfg)) {
        const util = utilAnterior(limitePgto, cfg);
        marcar(limitePgto, 'Limite de pagamento', 'atencao',
          `O limite cai em ${naturezaFrase(limitePgto, cfg)}. O prazo do art. 145 é máximo e não se prorroga para o dia útil seguinte: antecipe o crédito para ${br(util)} (${diaSemana(util)}).`,
          'CLT art. 145');
      } else {
        marcar(limitePgto, 'Limite de pagamento', 'lei',
          'Férias, terço e abono devem estar creditados até esta data — no máximo 2 dias antes do início do período. O descumprimento é infração e tem gerado condenação ao pagamento em dobro na Justiça do Trabalho.',
          'CLT art. 145');
      }
    }

    // prazo do aviso de férias
    if (primeiro) {
      const limiteAviso = addDias(primeiro.inicio, -30);
      if (repouso(limiteAviso, cfg) || feriado(limiteAviso, cfg)) {
        const util = utilAnterior(limiteAviso, cfg);
        marcar(limiteAviso, 'Limite do aviso de férias', 'atencao',
          `O limite cai em ${naturezaFrase(limiteAviso, cfg)}. Antecipe a entrega do aviso para ${br(util)} (${diaSemana(util)}) e colha a ciência por escrito.`,
          'CLT art. 135');
      } else {
        marcar(limiteAviso, 'Limite do aviso de férias', 'lei',
          'Comunicação por escrito ao colaborador, com ciência dele, no mínimo 30 dias antes do início do gozo.',
          'CLT art. 135');
      }
    }

    verificacoes.sort((a, b) => a.data - b.data);

    return {
      verificacoes,
      admissao, paIni, paFim, pcFim, dobra,
      diasDireito, diasAbono, abonoMax, diasGozo, diasEsperados,
      abono, posicaoAbono, retornoTrabalho, inicioEvento, fimEvento,
      periodos, base, diaria, dsr, variaveis,
      proventos, descontos, totalProventos, totalDescontos, liquido,
      inss, ir, baseEncargos,
      avisos: dedupe(avisos),
      tabelaRef: tab.referencia
    };
  }

  function dedupe(arr) {
    const vistos = new Set();
    return arr.filter(a => { if (vistos.has(a.texto)) return false; vistos.add(a.texto); return true; });
  }

  /* ---------- formatação ---------- */
  const fmtBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const moeda = v => fmtBRL.format(v || 0);

  return {
    parseISO, iso, br, addDias, addMeses, fimPeriodo12,
    feriado, repouso, feriadosAno, diasPorFaltas, validaInicio, diaSemana,
    calcular, moeda, round2, num, TABELAS_PADRAO
  };
})();
