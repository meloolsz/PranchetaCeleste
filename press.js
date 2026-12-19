/* Prancheta Celeste — coletiva pós-jogo.
   Depois de cada jogo do Cruzeiro, três perguntas da imprensa: uma sobre o resultado, uma sobre
   um personagem do jogo e uma sobre a tabela ou o próximo compromisso. Cada resposta mexe nos
   termômetros da Gestão (vestiário, torcida, confiança) e vira matéria no portal.
   As perguntas são dados: when decide se a pergunta cabe no jogo, o efeito é pago na resposta.
   A coletiva fica disponível até o próximo jogo; quem não responde não ganha nem perde nada. */

const PRESS_REP = ['Repórter de rádio', 'Setorista do portal', 'Repórter de TV', 'Comentarista do jornal', 'Repórter da TV a cabo'];

// c: resumo do jogo montado em pressPrepare. a: tom, fala e efeito de cada resposta.
const PRESS_Q = [
  /* ---------- 1. o resultado ---------- */
  { slot: 1, w: 10, when: (c) => c.res === 'v' && c.diff >= 3, q: (c) => `${c.gc} a ${c.go} no ${c.opp}. Foi a melhor atuação do Cruzeiro no ano?`, a: [
    { tone: 'Pés no chão', say: (c) => `Foi uma noite boa, mas ainda não ganhamos nada. Amanhã já tem treino.`, fx: { moral: 2, conf: 2 } },
    { tone: 'Exaltar o grupo', say: (c) => `Foi, sim. Esse grupo merece. Quando todo mundo corre junto, o Cruzeiro é isso aí.`, fx: { moral: 4, torcida: 2 } },
    { tone: 'Provocar', say: (c) => `O placar podia ter sido maior. Dominamos do primeiro ao último minuto.`, fx: { torcida: 4, conf: -2, moral: 1 } },
  ] },
  { slot: 1, w: 6, when: (c) => c.res === 'v', q: (c) => `Vitória sobre o ${c.opp}${c.home ? ' no Mineirão' : ' fora de casa'}. O que mais agradou?`, a: [
    { tone: 'Coletivo', say: () => `A entrega. Foi uma vitória do grupo, todo mundo se ajudou sem a bola.`, fx: { moral: 3 } },
    { tone: 'Exigente', say: () => `O resultado. A atuação ainda pode melhorar bastante, e eu vou cobrar isso no vídeo.`, fx: { conf: 3, moral: -1 } },
    { tone: 'Torcida', say: (c) => (c.home ? `A torcida. O Mineirão empurrou a gente no momento mais difícil.` : `A postura fora de casa. E o carinho de quem viajou para nos ver.`), fx: { torcida: 4 } },
  ] },
  { slot: 1, w: 9, when: (c) => c.res === 'e' && c.xgC > c.xgO + 0.6, q: (c) => `O Cruzeiro criou muito mais (${c.xgC.toFixed(1)} a ${c.xgO.toFixed(1)} em gols esperados) e só empatou. Faltou o quê?`, a: [
    { tone: 'Confiante', say: () => `Faltou capricho no último toque. Se a gente jogar assim, as vitórias vêm.`, fx: { moral: 2, conf: 1 } },
    { tone: 'Cobrar o ataque', say: () => `Faltou eficiência. Atacante vive de gol, e hoje a gente desperdiçou demais.`, fx: { conf: 2, moral: -3 } },
    { tone: 'Culpar a arbitragem', say: () => `Teve lance capital que o árbitro não viu. Isso precisa ser revisto.`, fx: { torcida: 3, conf: -3 } },
  ] },
  { slot: 1, w: 6, when: (c) => c.res === 'e', q: (c) => `Empate em ${c.gc} a ${c.go} com o ${c.opp}. Ponto ganho ou dois pontos perdidos?`, a: [
    { tone: 'Ponto ganho', say: (c) => (c.home ? `Em casa a gente sempre quer vencer, mas o ponto conta lá no fim.` : `Fora de casa, contra um time bem montado, o ponto é importante.`), fx: { moral: 1, conf: 1 } },
    { tone: 'Insatisfeito', say: () => `Dois perdidos. O Cruzeiro tem que sair daqui com os três pontos.`, fx: { torcida: 2, moral: -1, conf: 1 } },
    { tone: 'Sem rodeios', say: () => `O placar foi justo. Os dois tiveram chance e ninguém foi melhor de verdade.`, fx: { conf: 1 } },
  ] },
  { slot: 1, w: 10, when: (c) => c.res === 'd' && c.diff <= -3, q: (c) => `${c.gc} a ${c.go}. A torcida saiu revoltada. O que você diz para ela?`, a: [
    { tone: 'Assumir a culpa', say: () => `A responsabilidade é minha. Eu escalei, eu montei a estratégia e não deu certo. Peço desculpas.`, fx: { torcida: 3, moral: 2, conf: -2 } },
    { tone: 'Cobrar o elenco', say: () => `Alguns jogadores não entregaram o que o Cruzeiro exige. Vai ter mudança.`, fx: { conf: 2, moral: -6, torcida: 2 } },
    { tone: 'Pedir paciência', say: () => `Um jogo ruim não apaga o trabalho. Peço paciência, a gente vai se levantar.`, fx: { moral: 1, torcida: -3 } },
  ] },
  { slot: 1, w: 6, when: (c) => c.res === 'd', q: (c) => `Derrota para o ${c.opp}. Onde o jogo foi perdido?`, a: [
    { tone: 'Detalhes', say: () => `Nos detalhes. Uma bola parada, um erro de saída. Contra time grande isso custa caro.`, fx: { moral: 1 } },
    { tone: 'Autocrítica', say: () => `Fomos mal no geral. Eu também. Agora é trabalhar e corrigir durante a semana.`, fx: { conf: 1, torcida: 1 } },
    { tone: 'Arbitragem', say: () => `Teve lance decisivo mal marcado. Vamos levar o vídeo à CBF.`, fx: { torcida: 2, conf: -2, moral: 1 } },
  ] },
  { slot: 1, w: 12, when: (c) => c.pens, q: (c) => (c.pensWin ? `Classificação nos pênaltis. Treinaram as cobranças?` : `Eliminação nos pênaltis. Dá para dizer que foi sorte?`), a: [
    { tone: 'Mérito', say: (c) => (c.pensWin ? `Treinamos a semana toda. Pênalti não é loteria, é preparo.` : `Não é sorte. É preparo, e eles foram melhores nas cobranças.`), fx: { conf: 2, moral: 1 } },
    { tone: 'Goleiro', say: (c) => `${c.gk} foi gigante. Quero que a torcida reconheça isso.`, fx: { moral: 2, torcida: 2 } },
    { tone: 'Emoção', say: (c) => (c.pensWin ? `É a magia do Cruzeiro. Esse clube nasceu para essas noites.` : `Dói muito. Mas esse grupo vai voltar mais forte.`), fx: { torcida: 4, moral: -1 } },
  ] },

  /* ---------- 2. um personagem do jogo ---------- */
  { slot: 2, w: 11, when: (c) => c.red, q: (c) => `A expulsão de ${c.red} mudou o jogo. Ele vai ser punido internamente?`, a: [
    { tone: 'Proteger', say: (c) => `Não. ${c.red} é um dos que mais se doam. Errou no lance, acontece, e a gente resolve aqui dentro.`, fx: { moral: 3, conf: -1 } },
    { tone: 'Punir', say: (c) => `O clube vai conversar e tomar a medida certa. Atitude assim prejudica o grupo.`, fx: { conf: 3, moral: -3 } },
    { tone: 'Culpar o árbitro', say: () => `Para mim não foi nem falta. O cartão foi exagerado.`, fx: { torcida: 2, conf: -2, moral: 2 } },
  ] },
  { slot: 2, w: 9, when: (c) => c.star && c.starNota >= 7.6, q: (c) => `${c.star} foi o melhor em campo. Ele está no nível de seleção?`, a: [
    { tone: 'Exaltar', say: (c) => `Está. ${c.star} vive grande fase e merece ser olhado pela seleção.`, fx: { moral: 3, torcida: 2 } },
    { tone: 'Segurar', say: (c) => `Ele tem que manter os pés no chão. Ainda pode render muito mais.`, fx: { conf: 2, moral: 1 } },
    { tone: 'Grupo', say: () => `Ninguém joga sozinho. Ele brilhou porque o time inteiro funcionou.`, fx: { moral: 3 } },
  ] },
  { slot: 2, w: 8, when: (c) => c.rival, q: (c) => `${c.rival}, do ${c.opp}, deu muito trabalho. Faltou marcação?`, a: [
    { tone: 'Reconhecer', say: (c) => `É um grande jogador, e a gente sabia disso. Méritos dele.`, fx: { conf: 1 } },
    { tone: 'Cobrar a defesa', say: () => `Faltou. A gente treinou a marcação e não executou como devia.`, fx: { conf: 2, moral: -2 } },
    { tone: 'Minimizar', say: () => `Ele teve uma ou duas boas jogadas. O jogo não foi decidido ali.`, fx: { moral: 1, torcida: -1 } },
  ] },
  { slot: 2, w: 9, when: (c) => c.inj, q: (c) => `${c.inj} saiu machucado. Qual é a situação?`, a: [
    { tone: 'Cautela', say: () => `Ainda não sei. O departamento médico vai avaliar e a gente não vai correr risco.`, fx: { conf: 1 } },
    { tone: 'Otimismo', say: (c) => `Acho que não foi nada grave. Espero ter ${c.inj} na próxima.`, fx: { torcida: 1, moral: 1 } },
    { tone: 'Calendário', say: () => `É o calendário. Jogo a cada três dias, não tem músculo que aguente.`, fx: { torcida: 2, conf: -1 } },
  ] },
  { slot: 2, w: 7, when: (c) => c.classico, q: (c) => `Clássico contra o ${c.opp}. O que esse jogo significa?`, a: [
    { tone: 'Rivalidade', say: (c) => (c.res === 'v' ? `Significa a cidade azul. Essa vitória é da torcida.` : `Clássico a gente não perde. Hoje doeu, e vamos dar a resposta.`), fx: { torcida: 4, conf: -1 } },
    { tone: 'Respeito', say: () => `É um jogo grande, mas vale três pontos como qualquer outro.`, fx: { conf: 2 } },
    { tone: 'Vestiário', say: () => `O grupo sabe o peso. A preparação foi diferente e eles entenderam.`, fx: { moral: 3 } },
  ] },
  { slot: 2, w: 6, when: (c) => c.weak, q: (c) => `${c.weak} teve uma tarde difícil. Ele perde a vaga?`, a: [
    { tone: 'Bancar', say: (c) => `Não. Confio no ${c.weak}. Todo mundo tem dia ruim.`, fx: { moral: 3, torcida: -1 } },
    { tone: 'Concorrência', say: () => `Ninguém tem vaga garantida. Quem treinar melhor joga.`, fx: { conf: 2, moral: -1 } },
    { tone: 'Desconversar', say: () => `Não vou falar de jogador individualmente. Analiso o coletivo.`, fx: {} },
  ] },
  { slot: 2, w: 3, when: () => true, q: () => `O time mostrou o que foi treinado durante a semana?`, a: [
    { tone: 'Satisfeito', say: () => `Mostrou boa parte. O caminho é esse.`, fx: { moral: 2 } },
    { tone: 'Exigente', say: () => `Ainda não. Tem muita coisa que a gente treina e não aparece no jogo.`, fx: { conf: 2, moral: -1 } },
    { tone: 'Tático', say: (c) => `A gente mudou a saída de bola e funcionou. A ideia do ${c.formation} está entrando.`, fx: { conf: 1, moral: 1 } },
  ] },

  /* ---------- 3. tabela e próximos compromissos ---------- */
  { slot: 3, w: 11, when: (c) => c.lostStreak, q: () => `São jogos seguidos sem vencer. Você teme pelo cargo?`, a: [
    { tone: 'Firme', say: () => `Não. Tenho contrato, tenho o grupo e tenho convicção no trabalho.`, fx: { conf: 1, moral: 2 } },
    { tone: 'Humilde', say: () => `Quem decide é a diretoria. Eu só penso em trabalhar e virar essa chave.`, fx: { conf: 2 } },
    { tone: 'Desabafar', say: () => `Futebol brasileiro é assim: três jogos e querem trocar tudo. Assim ninguém constrói nada.`, fx: { torcida: -2, conf: -3, moral: 2 } },
  ] },
  { slot: 3, w: 8, when: (c) => c.league && c.pos <= 2 && c.round >= 6, q: (c) => `O Cruzeiro está em ${c.pos}º. Dá para falar em título?`, a: [
    { tone: 'Sonhar', say: () => `Dá. O Cruzeiro tem que entrar em todo campeonato para ser campeão.`, fx: { torcida: 4, moral: 1, conf: -1 } },
    { tone: 'Jogo a jogo', say: () => `Ainda falta muito. O foco é o próximo jogo, só isso.`, fx: { conf: 2 } },
    { tone: 'Pressão nos rivais', say: () => `A pressão é de quem investiu muito mais que a gente.`, fx: { moral: 2, torcida: 1 } },
  ] },
  { slot: 3, w: 9, when: (c) => c.league && c.pos >= 15 && c.round >= 5, q: (c) => `${c.pos}º lugar. O Cruzeiro corre risco de rebaixamento?`, a: [
    { tone: 'Encarar', say: () => `Corre, e a gente tem que ter coragem de falar. Esse grupo vai tirar o Cruzeiro daí.`, fx: { conf: 2, torcida: 2, moral: -1 } },
    { tone: 'Negar', say: () => `Não vejo assim. A tabela está embolada e o time é bom.`, fx: { torcida: -2, moral: 1 } },
    { tone: 'Reforços', say: () => `Precisamos de reforços. Já conversei com a diretoria.`, fx: { torcida: 3, conf: -2 } },
  ] },
  { slot: 3, w: 6, when: (c) => c.next, q: (c) => `O próximo jogo é contra o ${c.next}. Como chega o Cruzeiro?`, a: [
    { tone: 'Confiante', say: () => `Chega bem. O grupo está confiante e vamos para cima.`, fx: { moral: 2, torcida: 1 } },
    { tone: 'Respeitar', say: (c) => `O ${c.next} é um adversário duro. Vamos estudar bem e respeitar.`, fx: { conf: 1 } },
    { tone: 'Poupar', say: () => `Vou avaliar o desgaste. Pode ter mudança para dar descanso a alguns.`, fx: { conf: 1, moral: -1, energia: 4 } },
  ] },
  { slot: 3, w: 5, when: (c) => c.window, q: () => `A janela está aberta. O Cruzeiro vai ao mercado?`, a: [
    { tone: 'Pedir reforço', say: () => `Preciso de pelo menos duas peças. A diretoria sabe quais.`, fx: { torcida: 3, conf: -2 } },
    { tone: 'Confiar no elenco', say: () => `Estou satisfeito com o grupo. Se vier alguém, que seja para somar.`, fx: { moral: 3, conf: 1 } },
    { tone: 'Base', say: () => `Quero olhar para a Toca II. Tem menino pronto para subir.`, fx: { torcida: 2, moral: 1 } },
  ] },
  { slot: 3, w: 2, when: () => true, q: () => `Qual é a mensagem para o torcedor?`, a: [
    { tone: 'Convocar', say: () => `Que continue com a gente. Com a torcida junto, o Cruzeiro é muito mais forte.`, fx: { torcida: 3 } },
    { tone: 'Promessa', say: () => `Que pode confiar. Esse grupo não vai faltar com entrega.`, fx: { torcida: 2, moral: 1 } },
    { tone: 'Curto', say: () => `Obrigado pelo apoio. Agora é descansar e pensar no próximo.`, fx: { conf: 1 } },
  ] },
];

/* ---------- prepara a coletiva quando o jogo é registrado ---------- */
function pressPrepare(sim) {
  const cru = sim.ratings.filter((r) => !r.sub).sort((a, b) => b.nota - a.nota);
  const red = sim.events.find((e) => e.type === 'red' && e.pid);
  const inj = sim.events.find((e) => e.type === 'inj' && e.pid && sim.perf[e.pid] && sim.perf[e.pid].inj);
  const cq = typeof matchCraque === 'function' ? matchCraque(sim) : null;
  const oppGoal = sim.events.find((e) => e.type === 'golO' && e.op);
  const rivalPid = cq && cq.club !== CRU ? cq.pid : oppGoal ? oppGoal.op : null;
  const gk = sim.ratings.find((r) => r.pos === 'GOL');
  const all = S.cru.concat(S.cupGames || []).slice(-3);
  const lostStreak = all.length >= 3 && all.every((g) => g.gc <= g.go) && all.filter((g) => g.gc < g.go).length >= 2;
  const nx = typeof nextFixture === 'function' ? nextFixture() : null;
  const weak = cru.length && cru[cru.length - 1].nota < 5.4 ? cru[cru.length - 1].pid : null;
  const pens = !!sim.pens;
  const c = {
    opp: club(sim.oppId).nome, home: sim.home, gc: sim.gc, go: sim.go, diff: sim.gc - sim.go,
    res: sim.gc > sim.go ? 'v' : sim.gc === sim.go ? 'e' : 'd',
    pens, pensWin: pens && !!sim.pens.win,
    xgC: sim.stats.xgC, xgO: sim.stats.xgO, classico: !!sim.classico, league: sim.comp === 'br',
    star: cru[0] ? PLAYER[cru[0].pid].nome : null, starNota: cru[0] ? cru[0].nota : 0,
    weak: weak && weak !== (cru[0] && cru[0].pid) ? PLAYER[weak].nome : null,
    red: red ? PLAYER[red.pid].nome : null, inj: inj ? PLAYER[inj.pid].nome : null,
    rival: rivalPid && PLAYER[rivalPid] ? PLAYER[rivalPid].nome : null,
    gk: gk ? PLAYER[gk.pid].nome : 'o goleiro', formation: sim.formation,
    pos: posOf(CRU), round: S.round, lostStreak,
    next: nx ? club(nx.oppId).nome : null, window: typeof windowOpen === 'function' && windowOpen(),
    label: `Cruzeiro ${sim.gc} x ${sim.go} ${club(sim.oppId).nome}`, comp: sim.comp,
  };
  // três perguntas, uma de cada bloco; dentro do bloco, a de maior peso que cabe no jogo pesa mais
  const qs = [1, 2, 3].map((slot) => {
    const fit = PRESS_Q.map((q, i) => ({ q, i })).filter((x) => x.q.slot === slot && x.q.when(c));
    return fit.length ? weightedPick(fit, (x) => x.q.w * x.q.w).i : null;
  }).filter((i) => i != null);
  S.press = { c, qs, step: 0, ans: [], at: S.round, yr: S.yr };
}

/* ---------- tela ---------- */
function pressDlg() {
  let d = document.getElementById('pressDlg');
  if (!d) {
    d = document.createElement('dialog'); d.className = 'dlg dlg--press'; d.id = 'pressDlg'; d.setAttribute('aria-labelledby', 'pressQ');
    d.innerHTML = '<div class="dlg__in"><button class="dlg__x" data-close="pressDlg" aria-label="Fechar">×</button><div id="pressBody" aria-live="polite"></div></div>';
    document.body.appendChild(d);
  }
  return d;
}
// quem fala é sempre o técnico; no modo Dono da SAF, você orienta o discurso dele
const coachLabel = () => { const c = typeof coachNow === 'function' ? coachNow() : null; return c && c.nome ? c.nome : 'o técnico'; };
const pressWho = () => (S.mgr && S.mgr.role === 'tecnico' ? 'o técnico' : `o técnico ${coachLabel()}`.replace('o técnico o técnico', 'o técnico'));
const resPhrase = (c) => (c.res === 'v' ? `vitória sobre o ${c.opp}` : c.res === 'e' ? `empate com o ${c.opp}` : `derrota para o ${c.opp}`);
const fxTxt = (fx) => (typeof mgrFxText === 'function' ? mgrFxText(Object.entries(fx).filter(([, v]) => v).map(([k, v]) => ({ k, v }))) : '');
function renderPress() {
  const P = S.press; const box = document.getElementById('pressBody'); if (!P || !box) return;
  const c = P.c; const n = P.qs.length;
  const head = `<p class="press__kicker">Coletiva · ${esc(c.label)}</p>`;
  if (P.step >= n) {
    const total = {}; P.ans.forEach((a) => Object.entries(a.fx).forEach(([k, v]) => { total[k] = (total[k] || 0) + v; }));
    const t = fxTxt(total);
    box.innerHTML = `${head}<h2 class="press__done">Coletiva encerrada</h2>
      <ol class="press__recap">${P.ans.map((a) => `<li><span>${esc(a.q)}</span><q>${esc(a.say)}</q></li>`).join('')}</ol>
      <p class="press__fx">${t ? `Repercussão: <b>${esc(t)}</b>.` : 'Sem repercussão nos termômetros.'}${S.mgr && S.mgr.role ? '' : ' Os termômetros contam no modo manager (seção Gestão).'}</p>
      <div class="dlg__acts"><button class="btn btn--primary" data-press="news" data-autofocus>Ler a matéria</button><button class="btn btn--ghost" data-close="pressDlg">Fechar</button></div>`;
    return;
  }
  const q = PRESS_Q[P.qs[P.step]];
  box.innerHTML = `${head}
    <div class="press__prog" aria-label="Pergunta ${P.step + 1} de ${n}">${P.qs.map((_, i) => `<i class="${i < P.step ? 'is-done' : i === P.step ? 'is-now' : ''}"></i>`).join('')}</div>
    ${S.mgr && S.mgr.role === 'dono' && P.step === 0 ? `<p class="press__role">Você orienta o discurso de ${esc(coachLabel())} na sala de imprensa.</p>` : ''}
    <p class="press__rep">${esc(PRESS_REP[(P.at + P.step * 2) % PRESS_REP.length])} pergunta:</p>
    <h2 class="press__q" id="pressQ">${esc(q.q(c))}</h2>
    <div class="press__ans">${q.a.map((a, i) => `<button type="button" class="press__a" data-press="${i}" ${i === 0 ? 'data-autofocus' : ''}><span class="press__tone"><kbd>${i + 1}</kbd>${esc(a.tone)}</span><span class="press__say">“${esc(a.say(c))}”</span></button>`).join('')}</div>
    <p class="press__skip">${P.step === 0 ? `<button type="button" class="linkbtn" data-press="skip">Faltar à coletiva (${esc(fxTxt(pressSkipFx()))})</button>` : `<button type="button" class="linkbtn" data-press="end">Encerrar a coletiva aqui</button>`}</p>`;
  const f = box.querySelector('[data-autofocus]'); if (f) f.focus();
}
// faltar à coletiva: a torcida e a diretoria cobram, o grupo sente, e cada falta seguida pesa mais
function pressSkipFx() { const n = Math.min(4, S.pressSkips || 0); return { torcida: -(3 + 2 * n), conf: -(3 + 2 * n), moral: -(2 + n) }; }
function pressSkip() {
  const P = S.press; if (!P || P.done) return;
  const fx = pressSkipFx(); if (typeof applyFx === 'function' && S.mgr) applyFx(fx, {});
  S.pressSkips = (S.pressSkips || 0) + 1; P.done = true; P.skipped = true;
  pushNews({ tag: 'alert', kicker: 'Coletiva', img: 'cru', title: `${pressWho().replace(/^o /, 'O ')} não fala após ${P.c.pens ? `a decisão nos pênaltis contra o ${P.c.opp}` : resPhrase(P.c)}`,
    dek: S.pressSkips > 1 ? `É a ${S.pressSkips}ª coletiva seguida sem entrevista. A cobrança da torcida e da diretoria aumenta.` : 'A sala de imprensa ficou vazia depois do jogo, e a ausência repercutiu mal entre torcedores e dirigentes.' });
  toast(`Você faltou à coletiva: ${fxTxt(fx)}.`);
}
const pressOpen = () => !!(S.press && !S.press.done && S.press.qs && S.press.qs.length);
function openPress() { if (!S.press) return; pressDlg(); renderPress(); openDlg('pressDlg'); }
function pressAnswer(i) {
  const P = S.press; if (!P || P.step >= P.qs.length) return;
  const q = PRESS_Q[P.qs[P.step]]; const a = q.a[i]; if (!a) return;
  // o efeito é pago na resposta: quem fecha a janela no meio não paga duas vezes
  if (typeof applyFx === 'function' && S.mgr) applyFx(a.fx, {});
  P.ans.push({ q: q.q(P.c), tone: a.tone, say: a.say(P.c), fx: a.fx });
  P.step++;
  if (P.step >= P.qs.length) pressFinish();
  save(); renderPress();
}
function pressFinish() {
  const P = S.press; if (!P || P.done) return; P.done = true; P.step = P.qs.length;
  if (P.ans.length) S.pressSkips = 0;
  if (P.ans.length) {
    const lead = P.ans.slice().sort((a, b) => Object.values(b.fx).reduce((s, v) => s + Math.abs(v), 0) - Object.values(a.fx).reduce((s, v) => s + Math.abs(v), 0))[0];
    const quote = lead.say.length > 90 ? lead.say.split('. ')[0] + '.' : lead.say;
    pushNews({ tag: 'info', kicker: 'Coletiva', img: 'cru', title: `“${quote.replace(/\.$/, '')}”, diz ${pressWho()} após ${P.c.pens ? `a decisão nos pênaltis contra o ${P.c.opp}` : resPhrase(P.c)}`,
      dek: `Na entrevista depois do jogo, ${pressWho()} respondeu a ${P.ans.length} pergunta${P.ans.length > 1 ? 's' : ''} da imprensa.`,
      body: P.ans.map((a) => `${a.q} “${a.say}”`) });
  }
  renderAll();
}
function renderPressPending() {
  const host = document.getElementById('playActions'); if (!host) return;
  let el = document.getElementById('pressPending'); const P = S.press;
  const on = P && !P.done && P.qs.length;
  if (!on) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('p'); el.id = 'pressPending'; el.className = 'mgr__pending press__pending'; host.prepend(el); }
  el.innerHTML = `<span>A imprensa espera ${pressWho()} depois de <b>${esc(P.c.label)}</b>. Para jogar de novo, é preciso ir à coletiva ou faltar.<small>Faltar custa ${esc(fxTxt(pressSkipFx()))}${(S.pressSkips || 0) ? ', e a cobrança cresce a cada falta seguida' : ''}.</small></span>
    <button class="btn btn--primary" data-press="open">Ir para a coletiva</button> <button class="btn btn--ghost" data-press="skip">Faltar</button>`;
  const btn = document.getElementById('mcPress'); if (btn) btn.hidden = false;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-press]'); if (!b) return;
  const v = b.dataset.press;
  if (v === 'open') return openPress();
  if (v === 'skip') { pressSkip(); closeDlg('pressDlg'); save(); renderAll(); return; }
  if (v === 'end') { pressFinish(); save(); renderPress(); return; }
  if (v === 'news') { closeDlg('pressDlg'); if (live) closeLive(); goTo('noticias'); return; }
  pressAnswer(+v);
});
document.addEventListener('keydown', (e) => {
  const d = document.getElementById('pressDlg'); if (!d || !d.open || e.altKey || e.metaKey || e.ctrlKey) return;
  if (['1', '2', '3'].includes(e.key) && S.press && S.press.step < S.press.qs.length) { e.preventDefault(); pressAnswer(+e.key - 1); }
});
