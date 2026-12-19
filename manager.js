/* Prancheta Celeste — modo manager.
   Você escolhe ser o dono da SAF ou o técnico. A cada rodada podem surgir decisões; cada escolha
   mexe em caixa, dívida, elenco e em três termômetros: vestiário, torcida e confiança.
   Os termômetros voltam para o jogo: o vestiário muda a força do time na simulação, a torcida
   muda a bilheteria e o sócio-torcedor, e a confiança decide se o técnico fica no cargo
   (ou, para o dono, quanto os bancos cobram). Eventos são dados; o custo é pago na escolha. */

const MGR_ROLES = {
  dono: { nome: 'Dono da SAF', conf: 'Confiança do mercado', confDek: 'Bancos, credores e patrocinadores. Abaixo de 40, os empréstimos ficam mais caros.' },
  tecnico: { nome: 'Técnico', conf: 'Confiança da diretoria', confDek: 'Se chegar a zero, você é demitido.' },
};
const MGR_TICKET = { popular: { nome: 'Popular', preco: 0.75, publico: 1.25, torcida: 2 }, normal: { nome: 'Normal', preco: 1, publico: 1, torcida: 0 }, premium: { nome: 'Premium', preco: 1.4, publico: 0.78, torcida: -2 } };
const MGR_TREINO = { leve: { nome: 'Leve', energia: 6, forma: 0.98 }, normal: { nome: 'Normal', energia: 0, forma: 1 }, intenso: { nome: 'Intenso', energia: -5, forma: 1.03 } };

function freshMgr() {
  return { role: null, moral: 62, torcida: 60, conf: 62, ev: null, seen: {}, log: [], fired: false, ticket: 'normal', treino: 'normal', patro: 0, socio: 0, boost: null, promessa: null, prev: null };
}
const mg = () => S.mgr;
const clamp100 = (v) => Math.max(0, Math.min(100, Math.round(v)));

/* ---------- Ganchos usados pelo motor e pelas finanças ---------- */
const mgrFormFactor = () => (mg() && mg().role ? (MGR_TREINO[mg().role === 'tecnico' ? mg().treino : 'normal'].forma) * (mg().boost ? 1 + mg().boost.v : 1) : 1);
const mgrRecovery = () => (mg() && mg().role === 'tecnico' ? MGR_TREINO[mg().treino].energia - (mg().foco === 'bolaparada' ? 1 : 0) : 0);
const mgrTicket = () => (mg() && mg().role ? MGR_TICKET[mg().ticket] : MGR_TICKET.normal);
const mgrTorcidaFactor = () => (mg() && mg().role ? 0.75 + mg().torcida / 240 : 1); // 0,75 a 1,17
const mgrBankFactor = () => (mg() && mg().role === 'dono' && mg().conf < 40 ? 1 + (40 - mg().conf) / 80 : 1);

/* ---------- Contexto das decisões ---------- */
function mgrCtx() {
  const r = S.round; const all = S.cru.concat(S.cupGames || []).sort((a, b) => (a.date || roundDate(a.round).getTime()) - (b.date || roundDate(b.round).getTime()));
  const last = all.slice(-3);
  const res = (c) => (c.gc > c.go ? 'v' : c.gc === c.go ? 'e' : 'd');
  const nf = typeof nextFixture === 'function' ? nextFixture() : null;
  const next = nf ? (nf.home ? { h: CRU, a: nf.oppId } : { h: nf.oppId, a: CRU }) : null;
  const injured = S.squad.filter((id) => S.ps[id].lesao >= 3 && ovr(PLAYER[id]) >= 76).sort((a, b) => ovr(PLAYER[b]) - ovr(PLAYER[a]));
  const benched = S.squad.filter((id) => !S.lineup.includes(id) && ovr(PLAYER[id]) >= 75 && !S.ps[id].lesao && r >= 4 && S.ps[id].jogos <= r / 4);
  return {
    r, pos: r ? posOf(CRU) : 3, last: last.map(res), lastGame: all[all.length - 1] || null,
    lost: last.length && res(last[last.length - 1]) === 'd', streakW: last.length === 3 && last.every((c) => res(c) === 'v'),
    streakL: last.length >= 2 && last.slice(-2).every((c) => res(c) === 'd'),
    next, nextHome: next && next.h === CRU, nextOpp: next ? (next.h === CRU ? next.a : next.h) : null,
    injured: injured[0] || null, benched: benched[0] || null, has: (id) => inSquad(id), win: windowOpen(),
  };
}

/* ---------- Eventos ----------
   role: dono | tecnico | ambos. when(c): quando pode aparecer. w: peso no sorteio.
   Cada escolha tem fx (efeitos) ou roll (efeitos com chance), e o texto do resultado. */
const MGR_EVENTS = [
  {
    id: 'gabigol', role: 'ambos', w: 6, when: (c) => c.r <= 4 && !inSquad('gabigol') && !S.mk.gone.gabigol, pid: 'gabigol',
    kicker: 'Mercado', title: 'Santos insiste por Gabigol e quer resposta nesta semana',
    src: { t: 'Zeiro, 11/12/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/cruzeiro-pode-liberaigol/' },
    text: 'O atacante tem contrato até 2028 e custa cerca de R$ 3,45 milhões por mês somando salário, imagem e luvas. Em 2026, emprestado ao Santos, ele custou mais de R$ 25 milhões ao Cruzeiro. O Santos quer ficar com ele, e a diretoria celeste aceita até liberá-lo de graça se o salário sair da conta.',
    choices: [
      { label: 'Vender ao Santos', hint: () => `+${money(PLAYER.gabigol.venda ? PLAYER.gabigol.venda.valor : 15)}`, fx: () => ({ sell: { pid: 'gabigol', valor: PLAYER.gabigol.venda ? PLAYER.gabigol.venda.valor : 15, clube: 'Santos' }, torcida: -2, conf: 3 }), res: 'Gabigol é vendido ao Santos. A folha fica mais leve.' },
      { label: 'Reintegrar ao elenco', fx: () => ({ sign: 'gabigol', moral: -2, torcida: 3, conf: -2 }), res: 'Gabigol volta à Toca. O salário alto pesa, mas o elenco ganha um nome de peso.' },
      { label: 'Emprestar de novo, dividindo o salário', fx: () => ({ gone: 'gabigol', caixa: -3, conf: 1 }), res: 'Novo empréstimo ao Santos. O Cruzeiro paga parte do salário, como em 2026.' },
      { label: 'Liberar de graça, com o Santos pagando tudo', fx: () => ({ gone: 'gabigol', conf: 6, torcida: -1 }), res: 'Gabigol é liberado ao Santos sem custo. A folha fica R$ 3,45 milhões por mês mais leve.' },
    ],
  },
  {
    id: 'kaio-europa', role: 'ambos', w: 5, when: (c) => c.win && c.has('kaiojorge') && c.r >= 1, pid: 'kaiojorge',
    src: { t: 'Zeiro, 04/12/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/west-ham-avalia-saida/' },
    kicker: 'Mercado', title: 'West Ham volta à carga e oferece € 22 milhões por Kaio Jorge',
    text: 'Na Championship, o clube inglês quer um camisa 9 para voltar à Premier League e avalia até negociar Castellanos para abrir espaço na folha. O Cruzeiro já recusou uma oferta dele no fim de 2025. O valor de mercado de Kaio Jorge é de € 28 milhões, e o presidente só vende por uma proposta "fora do normal".',
    choices: [
      { label: 'Aceitar € 22 mi', hint: () => `+${money(132)}`, fx: () => ({ sell: { pid: 'kaiojorge', valor: 132, clube: 'West Ham' }, torcida: -9, moral: -4, conf: 4 }), res: 'Kaio Jorge é vendido. O caixa respira; a arquibancada, não.' },
      { label: 'Pedir € 30 mi', roll: [{ p: 0.45, fx: () => ({ sell: { pid: 'kaiojorge', valor: 180, clube: 'West Ham' }, torcida: -5, moral: -3, conf: 6 }), res: 'O West Ham aceita € 30 milhões. Venda recorde do clube.' }, { p: 1, fx: () => ({ torcida: 3, moral: 1 }), res: 'Os ingleses desistem. Kaio Jorge fica e agradece o voto de confiança.' }] },
      { label: 'Recusar', fx: () => ({ torcida: 5, moral: 3, conf: -3 }), res: 'Proposta recusada. O camisa 19 segue como referência do ataque.' },
    ],
  },
  {
    id: 'jonathan-europa', role: 'ambos', w: 4, when: (c) => c.win && c.has('jonathan') && c.r >= 2, pid: 'jonathan',
    kicker: 'Mercado', title: 'Proposta da Europa por Jonathan Jesus',
    src: { t: 'Zeiro, 27/11/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/cruzeiro-quanto-quer/' },
    text: () => `Um clube português oferece € 20 milhões, exatamente a pedida da diretoria pelo zagueiro convocado por Ancelotti. A zaga é o setor mais carente do elenco${inSquad('fabricio') ? '' : ', ainda mais sem Fabrício Bruno'}.`,
    choices: [
      { label: 'Vender por € 20 mi', hint: () => `+${money(120)}`, fx: () => ({ sell: { pid: 'jonathan', valor: 120, clube: 'Clube de Portugal' }, torcida: -6, moral: -3, conf: 3 }), res: 'Jonathan Jesus é vendido. A zaga precisa de reposição.' },
      { label: 'Renovar com aumento', hint: () => `−${money(4)}`, fx: () => ({ caixa: -4, moral: 4, torcida: 4 }), res: 'Contrato renovado com aumento. Ele fica e vira líder da defesa.' },
      { label: 'Recusar sem conversa', fx: () => ({ moral: -2, torcida: 2 }), res: 'Proposta recusada. O jogador ficou chateado com a forma.' },
    ],
  },
  {
    id: 'patrocinio-master', role: 'dono', w: 6, once: true, when: (c) => c.r <= 12,
    kicker: 'Finanças', title: 'Casa de apostas oferece o espaço master da camisa',
    text: 'Desde a saída da Betnacional, o peito da camisa busca um novo dono. A proposta é de R$ 60 milhões por ano, com bônus por título.',
    choices: [
      { label: 'Aceitar R$ 60 mi/ano', fx: () => ({ patro: 60, conf: 6 }), res: 'Contrato assinado. São cerca de R$ 1,6 mi a mais por rodada.' },
      { label: 'Negociar R$ 75 mi/ano', roll: [{ p: 0.55, fx: () => ({ patro: 75, conf: 8 }), res: 'A empresa aceita R$ 75 milhões por ano. Maior patrocínio da história do clube.' }, { p: 1, fx: () => ({ conf: -4 }), res: 'A empresa recua e fecha com outro clube.' }] },
      { label: 'Recusar', fx: () => ({ torcida: 2, conf: -2 }), res: 'O peito segue livre à espera de uma proposta melhor.' },
    ],
  },
  {
    id: 'naming-ct', role: 'dono', w: 3, once: true, when: (c) => c.r >= 6,
    kicker: 'Finanças', title: 'Empresa quer o nome da Toca da Raposa II',
    text: 'A proposta de naming rights do centro de treinamento é de R$ 8 milhões por ano, por cinco anos. Parte da torcida torce o nariz.',
    choices: [
      { label: 'Aceitar R$ 8 mi/ano', fx: () => ({ patro: 8, torcida: -4, conf: 3 }), res: 'A Toca ganha um sobrenome. O dinheiro entra a cada rodada.' },
      { label: 'Recusar', fx: () => ({ torcida: 3 }), res: 'A Toca segue só Toca.' },
    ],
  },
  {
    id: 'divida-alongar', role: 'dono', w: 4, once: true, when: (c) => c.r >= 3 && S.fin.divida.curto >= 100,
    kicker: 'Finanças', title: 'Bancos topam alongar R$ 100 milhões da dívida de curto prazo',
    text: () => `Hoje o curto prazo soma ${money(r1(S.fin.divida.curto))} e paga juros perto do CDI (${Math.round(RATES.cdi * 100)}% ao ano). No longo prazo, a taxa é de ${Math.round(RATES.longo * 100)}%. A operação custa R$ 3 milhões em taxas.`,
    choices: [
      { label: 'Alongar R$ 100 mi', hint: () => '+R$ 3 mi na dívida', fx: () => ({ divida: { curto: -100, longo: 103 }, conf: 5 }), res: 'Dívida alongada. Os juros por rodada caem.' },
      { label: 'Manter como está', fx: () => ({}), res: 'A diretoria prefere não pagar a taxa agora.' },
    ],
  },
  {
    id: 'rj-desconto', role: 'dono', w: 3, once: true, when: (c) => c.r >= 8 && S.fin.caixa >= 50,
    kicker: 'Finanças', title: 'Credores da recuperação judicial oferecem desconto para antecipar',
    text: 'Um grupo de credores aceita receber R$ 50 milhões agora para quitar R$ 80 milhões da dívida da associação.',
    choices: [
      { label: 'Pagar R$ 50 mi agora', hint: () => `−${money(50)}`, fx: () => ({ caixa: -50, divida: { rj: -80 }, conf: 8 }), res: 'R$ 80 milhões a menos na recuperação judicial.' },
      { label: 'Guardar o caixa', fx: () => ({}), res: 'O dinheiro fica no caixa para o mercado.' },
    ],
  },
  {
    id: 'socio-campanha', role: 'dono', w: 3, once: true, when: (c) => c.r >= 2,
    kicker: 'Sócio-torcedor', title: 'Marketing propõe campanha agressiva de sócio-torcedor',
    text: 'A ideia é baixar o plano de entrada em 30% para encher o Mineirão. A receita por sócio cai, mas o número de sócios pode subir.',
    choices: [
      { label: 'Lançar a campanha', hint: () => `−${money(2)} agora`, fx: () => ({ caixa: -2, socio: 9, torcida: 7 }), res: 'Campanha no ar. Mais sócios e mais gente no estádio.' },
      { label: 'Reajustar os planos', fx: () => ({ socio: 4, torcida: -6 }), res: 'Planos mais caros: entra mais dinheiro por sócio, e a torcida reclama.' },
      { label: 'Deixar como está', fx: () => ({}), res: 'Nada muda no programa de sócios.' },
    ],
  },
  {
    id: 'demitir-tecnico', role: 'dono', w: 7, when: (c) => c.r >= 6 && (c.pos >= 11 || c.streakL) && !mg().seen['demitir-tecnico-r'] && coachSwapsLeft() > 0,
    kicker: 'Bastidores', title: () => `Torcida pede a saída de ${coachName()}`,
    text: (c) => `O Cruzeiro é ${c.pos}º e a pressão cresce depois dos últimos resultados. A rescisão custa cerca de ${money(coachSeverance())}, e o regulamento só permite uma troca de técnico por temporada.`,
    choices: [
      { label: 'Abrir conversas no mercado de técnicos', fx: () => ({ torcida: 4, flag: 'demitir-tecnico-r', goto: 'tecnicos' }), res: 'A diretoria procura um substituto. Escolha o novo técnico na seção Técnicos: cada um traz os números reais do trabalho em 2025 e 2026.' },
      { label: 'Bancar o técnico', fx: () => ({ torcida: -6, moral: 4, conf: 2 }), res: 'A diretoria banca o trabalho. O elenco gosta; a arquibancada, nem tanto.' },
    ],
  },
  {
    id: 'organizada', role: 'ambos', w: 9, when: (c) => mg().torcida < 32,
    kicker: 'Torcida', title: 'Organizada protesta na porta da Toca da Raposa',
    text: 'Faixas cobram o elenco e a diretoria. Os líderes pedem uma reunião.',
    choices: [
      { label: 'Receber os líderes', fx: () => ({ torcida: 9, conf: -3, moral: -1 }), res: 'A conversa acalma os ânimos.' },
      { label: 'Prometer reforço em 3 rodadas', fx: () => ({ torcida: 12, promessa: 3 }), res: 'Promessa feita. Se nenhum reforço chegar em três rodadas, a cobrança volta dobrada.' },
      { label: 'Reforçar a segurança e seguir', hint: () => `−${money(0.5)}`, fx: () => ({ caixa: -0.5, torcida: -5, moral: 2 }), res: 'O protesto passa, a insatisfação fica.' },
    ],
  },
  {
    id: 'ingresso-classico', role: 'dono', w: 8, when: (c) => c.nextHome && club(c.nextOpp).classico,
    kicker: 'Clássico', title: 'Clássico no Mineirão: qual o preço do ingresso?',
    text: 'A procura é a maior do ano. Ingresso caro enche o caixa; ingresso popular enche o estádio de azul.',
    choices: [
      { label: 'Popular para todo o estádio', fx: () => ({ caixa: 1.5, torcida: 8, moral: 3 }), res: 'Mineirão lotado e barulhento. A renda fica em R$ 1,5 mi extra.' },
      { label: 'Preço de clássico', fx: () => ({ caixa: 4.5, torcida: -3 }), res: 'Renda de R$ 4,5 mi extra, com reclamação nas redes.' },
    ],
  },
  {
    id: 'base-pape', role: 'ambos', w: 4, once: true, when: (c) => c.r >= 2 && c.r <= 20 && !inSquad('pape') && !S.mk.gone.pape, pid: 'pape',
    kicker: 'Base', title: 'Eduardo Pape, 17 anos, brilha no sub-20 e pede passagem',
    src: { t: 'Zeiro, 07/12/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/joia-do-cruzeiro/' },
    text: 'Titular do Brasil na Copa do Mundo Sub-17, o volante é comparado a Busquets e foi observado por Liverpool e Bayern. O diretor Paulinho diz que o clube quer protegê-lo, mas ainda não houve proposta oficial.',
    choices: [
      { label: 'Promover ao profissional', fx: () => ({ sign: 'pape', torcida: 4, moral: 1 }), res: 'Pape sobe para o profissional.' },
      { label: 'Manter no sub-20', fx: () => ({}), res: 'Pape segue na base, sem pressa.' },
      { label: 'Vender 50% dos direitos', hint: () => `+${money(18)}`, fx: () => ({ caixa: 18, gone: 'pape', torcida: -5 }), res: 'Metade dos direitos vendida a um clube europeu por R$ 18 milhões.' },
    ],
  },
  {
    id: 'acelerar-retorno', role: 'tecnico', w: 5, when: (c) => !!c.injured, pid: (c) => c.injured,
    kicker: 'Departamento médico', title: (c) => `Acelerar a volta de ${PLAYER[c.injured].nome}?`,
    text: (c) => `${PLAYER[c.injured].nome} ainda precisa de ${S.ps[c.injured].lesao} rodadas de tratamento. A fisioterapia diz que dá para encurtar, com risco.`,
    choices: [
      { label: 'Acelerar', roll: [{ p: 0.65, fx: (c) => ({ lesao: { pid: c.injured, d: -2 }, conf: 2 }), res: 'Deu certo: ele volta duas rodadas antes.' }, { p: 1, fx: (c) => ({ lesao: { pid: c.injured, d: 4 }, moral: -3, conf: -2 }), res: 'Recaída. Mais quatro rodadas fora.' }] },
      { label: 'Respeitar o prazo', fx: () => ({ moral: 1 }), res: 'O departamento médico segue o protocolo.' },
    ],
  },
  {
    id: 'minutos', role: 'tecnico', w: 5, when: (c) => !!c.benched, pid: (c) => c.benched,
    kicker: 'Vestiário', title: (c) => `${PLAYER[c.benched].nome} reclama de poucos minutos`,
    text: (c) => `Com nota ${ovr(PLAYER[c.benched])}, ele jogou ${S.ps[c.benched].jogos} vezes em ${c.r} rodadas e pediu uma conversa.`,
    choices: [
      { label: 'Prometer chances', fx: () => ({ moral: 4 }), res: 'Ele sai da conversa motivado. Vale escalá-lo em breve.' },
      { label: 'Bancar a hierarquia', fx: () => ({ moral: -4, conf: 2 }), res: 'O recado foi dado. Parte do grupo não gostou.' },
      { label: 'Liberar para negociação', fx: (c) => ({ offerFor: c.benched, moral: 1 }), res: 'O empresário vai buscar clubes. Uma proposta deve chegar na próxima janela.' },
    ],
  },
  {
    id: 'coletiva-derrota', role: 'tecnico', w: 6, when: (c) => c.lost,
    kicker: 'Coletiva', title: 'Depois da derrota, a coletiva pega fogo',
    text: (c) => `A primeira pergunta é sobre o ${c.lastGame ? club(c.lastGame.oppId).nome : 'último jogo'}: o time fez o suficiente?`,
    choices: [
      { label: 'Reclamar da arbitragem', fx: () => ({ torcida: 4, conf: -3, caixa: -0.1 }), res: 'A fala vira manchete e rende multa de R$ 100 mil no STJD.' },
      { label: 'Assumir a culpa', fx: () => ({ conf: 3, moral: 3 }), res: 'O elenco valoriza o gesto.' },
      { label: 'Cobrar o elenco em público', fx: () => ({ moral: -6, torcida: 4, conf: 1 }), res: 'A torcida aplaude. O vestiário fecha a cara.' },
    ],
  },
  {
    id: 'folga', role: 'tecnico', w: 7, when: (c) => c.streakW,
    kicker: 'Vestiário', title: 'Depois de três vitórias, o elenco pede dois dias de folga',
    text: 'O grupo está confiante. A preparação física prefere manter a rotina.',
    choices: [
      { label: 'Dar a folga', fx: () => ({ moral: 6, energia: 8, conf: -1 }), res: 'Folga dada. Elenco descansado e feliz.' },
      { label: 'Manter os treinos', fx: () => ({ moral: -3, boost: { v: 0.02, n: 2 } }), res: 'Treino mantido. Ritmo alto, alguma reclamação.' },
    ],
  },
  {
    id: 'vazamento', role: 'tecnico', w: 3, once: true, when: (c) => c.r >= 5,
    kicker: 'Bastidores', title: 'Escalação vaza para a imprensa antes do jogo',
    text: 'O time titular apareceu nas redes dois dias antes da partida. Alguém do grupo falou demais.',
    choices: [
      { label: 'Investigar e punir', fx: () => ({ moral: -4, conf: 3 }), res: 'A investigação incomoda o grupo, mas a diretoria aprova.' },
      { label: 'Fechar os treinos e seguir', fx: () => ({ moral: 1 }), res: 'Treinos fechados até segunda ordem.' },
    ],
  },
  {
    id: 'ultimato', role: 'tecnico', w: 10, when: () => mg().conf < 25 && !mg().fired,
    kicker: 'Bastidores', title: 'Presidente dá ultimato: o cargo está em jogo',
    text: 'A diretoria quer reação imediata. Mais um tropeço e a demissão vira assunto.',
    choices: [
      { label: 'Aceitar a pressão', fx: () => ({ moral: 3, boost: { v: 0.02, n: 2 } }), res: 'O grupo fecha com o técnico.' },
      { label: 'Pedir reforços', roll: [{ p: 0.45, fx: () => ({ caixa: 25, conf: -2 }), res: 'A diretoria libera R$ 25 milhões para o mercado.' }, { p: 1, fx: () => ({ conf: -5 }), res: 'O pedido soou como desculpa.' }] },
      { label: 'Colocar o cargo à disposição', roll: [{ p: 0.6, fx: () => ({ conf: 12, moral: 4 }), res: 'A diretoria recusa e renova o apoio.' }, { p: 1, fx: () => ({ conf: -30 }), res: 'A diretoria aceita conversar sobre a saída.' }] },
    ],
  },
  {
    id: 'bicho', role: 'ambos', w: 4, when: (c) => c.next && (club(c.nextOpp).classico || c.pos <= 2) && c.r >= 3,
    kicker: 'Vestiário', title: (c) => `Elenco pede bicho dobrado contra o ${club(c.nextOpp).nome}`,
    text: 'Os líderes do grupo pedem premiação extra pela vitória no próximo jogo.',
    choices: [
      { label: 'Pagar o bicho', hint: () => `−${money(2)}`, fx: () => ({ caixa: -2, moral: 6 }), res: 'Bicho garantido. Elenco motivado.' },
      { label: 'Manter a premiação normal', fx: () => ({ moral: -2 }), res: 'A premiação segue a tabela.' },
    ],
  },
  {
    id: 'gramado', role: 'dono', w: 2, once: true, when: (c) => c.r >= 10,
    kicker: 'Estrutura', title: 'Gramado da Toca precisa de reforma',
    text: 'Os atletas reclamam do campo principal do CT. A reforma completa custa R$ 6 milhões; um remendo, R$ 1 milhão.',
    choices: [
      { label: 'Reforma completa', hint: () => `−${money(6)}`, fx: () => ({ caixa: -6, moral: 5, energia: 4 }), res: 'Gramado novo. Menos desgaste nos treinos.' },
      { label: 'Remendo', hint: () => `−${money(1)}`, fx: () => ({ caixa: -1, moral: -1 }), res: 'O remendo resolve por enquanto.' },
    ],
  },
  /* ---------- Do noticiário real (dezembro de 2026). Cada evento traz a fonte; os encadeados (chain) só surgem como consequência de outra decisão ---------- */
  {
    id: 'fabricio-vasco', role: 'ambos', w: 7, once: true, when: (c) => c.has('fabricio') && c.r <= 18, pid: 'fabricio',
    src: { t: 'Zeiro, 10/12/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/cruzeiro-recusa-vasco/' },
    kicker: 'Mercado', title: 'Vasco oferece Paulo Henrique e dinheiro por Fabrício Bruno',
    text: () => `O Vasco quer o zagueiro de 30 anos, com contrato até 2030, e propõe o lateral-direito Paulo Henrique mais uma quantia em dinheiro. O Cruzeiro pagou € 7 milhões ao Flamengo por ele e só quer ouvir propostas acima disso.${S.ps.fabricio && S.ps.fabricio.lesao ? ` Fabrício está no departamento médico por mais ${S.ps.fabricio.lesao} rodada${S.ps.fabricio.lesao > 1 ? 's' : ''}.` : ''}${!inSquad('jonathan') ? ' Sem Jonathan Jesus, já vendido, a zaga ficaria ainda mais curta.' : ''}`,
    choices: [
      { label: 'Exigir € 7 milhões em dinheiro', roll: [
        { p: 0.35, fx: () => ({ sell: { pid: 'fabricio', valor: 42, clube: 'Vasco' }, torcida: -4, conf: 4 }), res: 'O Vasco topa pagar € 7 milhões. Fabrício Bruno deixa a Toca.' },
        { p: 1, fx: () => ({ moral: 2, torcida: 2, follow: { ids: ['fabricio-vasco-volta'], in: 3 } }), res: 'O Vasco se assusta com o valor e com o salário. A conversa esfria, mas não acabou.' }] },
      { label: 'Aceitar a troca por Paulo Henrique', hint: () => `+${money(12)} e um lateral`, fx: () => ({ sell: { pid: 'fabricio', valor: 12, clube: 'Vasco' }, sign: 'tm412594', moral: -3, torcida: -5 }), res: 'Troca fechada: Fabrício Bruno vai para São Januário, Paulo Henrique chega para a lateral direita e entram R$ 12 milhões.' },
      { label: 'Fechar a porta', fx: () => ({ moral: 3, torcida: 4, conf: -1 }), res: 'A diretoria avisa que Fabrício Bruno não está à venda. O zagueiro gosta do recado.' },
    ],
  },
  {
    id: 'fabricio-vasco-volta', chain: true, role: 'ambos', w: 9, when: (c) => c.has('fabricio'), pid: 'fabricio',
    src: { t: 'Zeiro, 10/12/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/vasco-na-mira/' },
    kicker: 'Mercado', title: 'Vasco volta com € 8 milhões por Fabrício Bruno',
    text: 'Depois do não, o clube carioca melhora a oferta e paga tudo em dinheiro. Na TV, o comentarista Hugão alerta: vender um zagueiro de 30 anos no mercado brasileiro não compensa, ainda mais com Jonathan Jesus observado pela Europa.',
    choices: [
      { label: 'Vender por € 8 milhões', hint: () => `+${money(48)}`, fx: () => ({ sell: { pid: 'fabricio', valor: 48, clube: 'Vasco' }, torcida: -6, conf: 5 }), res: 'Fabrício Bruno é vendido ao Vasco. A zaga precisa de reposição.' },
      { label: 'Recusar de vez', fx: () => ({ moral: 3, torcida: 5, conf: -2 }), res: 'Fabrício Bruno fica. O Vasco vai atrás de outro nome.' },
    ],
  },
  {
    id: 'rhuan-base', role: 'ambos', w: 8, once: true, when: (c) => c.has('rhuan') && c.r >= 1 && S.ps.rhuan.jogos === 0, pid: 'rhuan',
    src: { t: 'Zeiro, 09/12/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/cruzeiro-planeja-dar-espaco-a-quatro/' },
    kicker: 'Base', title: 'Artilheiro do sub-20, Rhuan Gabriel ainda não estreou no profissional',
    text: () => `Rhuan Gabriel terminou 2026 como artilheiro do Brasileirão Sub-20, mas ainda não jogou pelo time de cima em 2027. A comissão técnica prometeu espaço aos crias da Toca, ao lado de Rhikman, Pape e Rayan Lelis, e a torcida cobra nas redes.`,
    choices: [
      { label: 'Garantir minutos a ele nas próximas rodadas', fx: () => ({ moral: 2, torcida: 5, follow: { ids: ['rhuan-brilha', 'rhuan-esquecido'], in: 4 } }), res: 'Promessa feita: Rhuan Gabriel vai jogar. Escale o camisa 40 nas próximas rodadas, porque a cobrança volta em quatro.' },
      { label: 'Emprestar para ganhar rodagem na Série B', fx: () => ({ loan: { pid: 'rhuan', clube: 'um clube da Série B' }, torcida: -3, conf: 1 }), res: 'Rhuan Gabriel é emprestado até o fim de 2027 para jogar com frequência.' },
      { label: 'Segurar no sub-20 para a Copinha', fx: () => ({ torcida: -4, moral: -1 }), res: 'Rhuan Gabriel volta para o sub-20. O empresário não gostou.' },
    ],
  },
  {
    id: 'rhuan-brilha', chain: true, role: 'ambos', w: 9, when: (c) => c.has('rhuan') && S.ps.rhuan.jogos >= 2, pid: 'rhuan',
    kicker: 'Base', title: 'Rhuan Gabriel aproveita a chance e vira assunto no mercado',
    text: () => { const ps = S.ps.rhuan; return `Em ${ps.jogos} jogos pelo profissional, ${ps.gols} gol${ps.gols === 1 ? '' : 's'} e ${ps.assist} assistência${ps.assist === 1 ? '' : 's'}. Um clube português pergunta por ele, e o empresário quer renovar com aumento e multa maior.`; },
    choices: [
      { label: 'Renovar até 2031 com multa alta', hint: () => `−${money(2)}`, fx: () => ({ caixa: -2, moral: 4, torcida: 6 }), res: 'Contrato renovado. A multa protege a joia.' },
      { label: 'Ouvir a proposta portuguesa', hint: () => `proposta de ${money(30)}`, fx: () => ({ offer: { pid: 'rhuan', clube: 'Clube de Portugal', valor: 30 }, torcida: -3 }), res: 'A proposta de R$ 30 milhões está no Mercado, em Propostas recebidas.' },
    ],
  },
  {
    id: 'rhuan-esquecido', chain: true, once: true, role: 'ambos', w: 9, when: (c) => c.has('rhuan') && S.ps.rhuan.jogos < 2, pid: 'rhuan',
    kicker: 'Base', title: 'Empresário de Rhuan Gabriel cobra a promessa de minutos',
    text: 'Quatro rodadas depois, o artilheiro do sub-20 seguiu quase sem jogar. O empresário fala em buscar outro clube e a torcida lembra a promessa.',
    choices: [
      { label: 'Escalar no próximo jogo', fx: () => ({ moral: 1, torcida: -2, follow: { ids: ['rhuan-brilha'], in: 3 } }), res: 'A comissão garante Rhuan Gabriel no próximo jogo.' },
      { label: 'Liberar para negociação', hint: () => `proposta de ${money(6)}`, fx: () => ({ offer: { pid: 'rhuan', clube: 'Clube da Série A', valor: 6 }, moral: -2, torcida: -5 }), res: 'Um clube da Série A oferece R$ 6 milhões. A proposta está no Mercado.' },
    ],
  },
  {
    id: 'fmorais-shakhtar', role: 'ambos', w: 5, once: true, when: (c) => c.win && c.has('fmorais') && c.r >= 1, pid: 'fmorais',
    src: { t: 'Zeiro, 15/12/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/cruzeiro-pode-dar-mais-espaco/' },
    kicker: 'Mercado', title: 'Shakhtar volta à carga por Felipe Morais, agora com € 15 milhões',
    text: 'Em agosto, o Cruzeiro recusou € 12 milhões do clube ucraniano pelo meia de 18 anos, revelação do segundo semestre com Artur Jorge e presença frequente nas seleções de base.',
    choices: [
      { label: 'Vender por € 15 milhões', hint: () => `+${money(90)}`, fx: () => ({ sell: { pid: 'fmorais', valor: 90, clube: 'Shakhtar Donetsk' }, torcida: -8, moral: -2, conf: 5 }), res: 'Felipe Morais é vendido. É a maior venda de um jovem da Toca no ano.' },
      { label: 'Recusar e blindar com multa', hint: () => `−${money(1.5)}`, fx: () => ({ caixa: -1.5, torcida: 5, moral: 2 }), res: 'Contrato renovado com multa alta. Felipe Morais fica.' },
      { label: 'Pedir € 20 milhões', roll: [
        { p: 0.3, fx: () => ({ sell: { pid: 'fmorais', valor: 120, clube: 'Shakhtar Donetsk' }, torcida: -5, conf: 7 }), res: 'O Shakhtar paga € 20 milhões, recorde para uma joia da Toca.' },
        { p: 1, fx: () => ({ torcida: 2 }), res: 'O Shakhtar desiste. Felipe Morais fica.' }] },
    ],
  },
  {
    id: 'pec-volta', role: 'tecnico', w: 5, once: true, when: (c) => c.has('pec') && c.r <= 12, pid: 'pec',
    src: { t: 'Zeiro, 14/12/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/pec-revela-artur-jorge/' },
    kicker: 'Departamento médico', title: 'Gabriel Pec abriu mão das férias e pede para jogar já',
    text: 'Recuperado da fratura na perna sofrida em julho de 2026, o atacante treinou na Toca enquanto o elenco descansava. A preparação física sugere minutos controlados.',
    choices: [
      { label: 'Minutos controlados', fx: () => ({ moral: 2, conf: 1 }), res: 'Pec volta aos poucos, saindo do banco.' },
      { label: 'Titular no próximo jogo', roll: [
        { p: 0.8, fx: () => ({ moral: 4, torcida: 3 }), res: 'Pec volta com tudo e o grupo vibra.' },
        { p: 1, fx: () => ({ lesao: { pid: 'pec', d: 3 }, moral: -2 }), res: 'O músculo não aguentou: mais três rodadas fora.' }] },
    ],
  },
  {
    id: 'salarios-renovacao', role: 'dono', w: 4, once: true, when: (c) => c.r >= 2,
    src: { t: 'Zeiro, 09/12/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/cruzeiro-reduz-salario/' },
    kicker: 'Finanças', title: 'Renovações: reduzir salários ou pagar para manter?',
    text: 'Pedro Lourenço renovou com William reduzindo bastante o salário e quer o mesmo padrão nas próximas conversas. O caso de Matías Viña preocupa: ele pode sair se a proposta cair demais.',
    choices: [
      { label: 'Renovar só com redução', hint: () => `+${money(4)} no ano`, fx: () => ({ caixa: 4, moral: -4, conf: 4 }), res: 'A folha fica R$ 4 milhões mais leve. Parte do elenco reclama nos bastidores.' },
      { label: 'Manter os valores atuais', hint: () => `−${money(2)}`, fx: () => ({ caixa: -2, moral: 3 }), res: 'Os salários seguem iguais. O vestiário agradece.' },
    ],
  },
  {
    id: 'planos-2027', role: 'dono', w: 5, once: true, when: (c) => c.r <= 6,
    src: { t: 'Zeiro, 13/12/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/cruzeiro-muda-planos/' },
    kicker: 'Bastidores', title: 'Depois de R$ 640 milhões em reforços, 2027 será de ajustes?',
    text: 'O dono da SAF e a comissão técnica concluíram que o elenco precisa só de peças pontuais, de preferência na defesa. Investimento grande só se Kaio Jorge, Arroyo, Jonathan Jesus ou Otávio saírem: juntos, valem € 114,8 milhões.',
    choices: [
      { label: 'Só reforços pontuais', fx: () => ({ conf: 6, torcida: -3 }), res: 'A diretoria segura o caixa. O mercado fica para oportunidades.' },
      { label: 'Prometer um zagueiro em três rodadas', fx: () => ({ torcida: 7, conf: -3, promessa: 3 }), res: 'Promessa feita à torcida. Contrate um reforço pelo Mercado em até três rodadas para cumpri-la.' },
    ],
  },
  /* ---------- Vínculos de mercado do noticiário (novembro e dezembro de 2026) ---------- */
  {
    id: 'ataque-enxugar', role: 'dono', w: 6, once: true, when: (c) => c.win && c.has('wanderson') && c.has('marquinhos'), pid: 'wanderson',
    src: { t: 'Zeiro, 08/12/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/cruzeiro-mira-saida-de-dois/' },
    kicker: 'Mercado', title: 'Diretoria põe Wanderson e Marquinhos no mercado para aliviar a folha',
    text: 'Os dois perderam espaço com Artur Jorge: Wanderson jogou 30 vezes em 2026, só cinco como titular, e Marquinhos entrou em sete jogos. A ideia é vender ou emprestar, mas os salários altos assustam os interessados.',
    choices: [
      { label: 'Negociar os dois', fx: () => ({ loan: { pid: 'marquinhos', clube: 'um clube da Série B' }, conf: 4, moral: -2, follow: { ids: ['wanderson-proposta'], in: 2 } }), res: 'Marquinhos é emprestado. Para Wanderson, a diretoria espera propostas.' },
      { label: 'Negociar só Wanderson', fx: () => ({ conf: 2, follow: { ids: ['wanderson-proposta'], in: 2 } }), res: 'Wanderson entra na lista de negociáveis. Marquinhos segue no elenco.' },
      { label: 'Manter os dois', fx: () => ({ conf: -3, moral: 1 }), res: 'Os dois ficam. A folha segue pesada no ataque.' },
    ],
  },
  {
    id: 'wanderson-proposta', chain: true, role: 'dono', w: 9, when: (c) => c.has('wanderson'), pid: 'wanderson',
    src: { t: 'Zeiro, 12/12/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/atacante-atrai-interesse/' },
    kicker: 'Mercado', title: 'Quatro clubes da Série A perguntam por Wanderson, mas o salário trava',
    text: 'O Vitória fez a única sondagem formal, e as condições do Cruzeiro inviabilizaram o negócio. Outros três clubes falaram só com o staff do atacante. Para fechar, o Cruzeiro teria de bancar parte do salário.',
    choices: [
      { label: 'Vender e pagar parte do salário', hint: () => `+${money(6)} e −${money(3)}`, fx: () => ({ sell: { pid: 'wanderson', valor: 6, clube: 'Clube da Série A' }, caixa: -3, conf: 3 }), res: 'Wanderson é vendido. O Cruzeiro ainda paga parte do salário por alguns meses.' },
      { label: 'Só sem custo para o Cruzeiro', roll: [
        { p: 0.3, fx: () => ({ sell: { pid: 'wanderson', valor: 4, clube: 'Vitória' }, conf: 4 }), res: 'O Vitória topa as condições celestes e leva Wanderson.' },
        { p: 1, fx: () => ({ moral: -2 }), res: 'Ninguém aceita assumir o salário inteiro. Wanderson fica, sem espaço.' }] },
    ],
  },
  {
    id: 'walace-volta', role: 'dono', w: 5, once: true, when: (c) => !inSquad('walace') && !S.mk.gone.walace, pid: 'walace',
    src: { t: 'Zeiro, 14/12/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/cruzeiro-define-condicao-para-negociar-walace/' },
    kicker: 'Mercado', title: 'Walace volta do Vitória, mas não está nos planos de Artur Jorge',
    text: 'O volante tem contrato até dezembro de 2028 e salário alto. Desta vez a diretoria não quer pagar nenhuma parte dos vencimentos enquanto ele joga em outro clube.',
    choices: [
      { label: 'Negociar sem pagar salário', roll: [
        { p: 0.45, fx: () => ({ gone: 'walace', caixa: 3, conf: 5 }), res: 'Um clube da Série A compra Walace por R$ 3 milhões e assume o salário.' },
        { p: 1, fx: () => ({ sign: 'walace', conf: -2, moral: -1 }), res: 'Ninguém assume o salário. Walace se reapresenta na Toca.' }] },
      { label: 'Emprestar dividindo o salário', hint: () => `−${money(4)}`, fx: () => ({ gone: 'walace', caixa: -4 }), res: 'Novo empréstimo, com o Cruzeiro pagando metade do salário, como em 2026.' },
      { label: 'Reintegrar ao elenco', fx: () => ({ sign: 'walace', moral: 1, conf: -2 }), res: 'Walace volta a treinar com o grupo e vira opção para o meio.' },
    ],
  },
  {
    id: 'teto-gastos', role: 'dono', w: 6, once: true, when: (c) => c.r >= 1,
    src: { t: 'Zeiro, 09/12/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/cruzeiro-pode-trio/' },
    kicker: 'Finanças', title: 'Teto de gastos: o futebol só pode gastar 80% do que arrecada',
    text: 'A regra vale a partir de 2027, e as punições começam em abril de 2028. Salários, imagem, luvas, comissões e a compra de jogadores entram na conta. Gabigol, Walace e Cássio aparecem como nomes que podem sair para aliviar a folha.',
    choices: [
      { label: 'Enxugar a folha desde já', fx: () => ({ conf: 6, moral: -3, caixa: 3 }), res: 'A diretoria corta gastos e avisa que salários altos sem uso serão negociados.' },
      { label: 'Deixar para o meio do ano', fx: () => ({ conf: -3, follow: { ids: ['teto-alerta'], in: 10 } }), res: 'O assunto fica para depois. O departamento financeiro promete um novo relatório.' },
    ],
  },
  {
    id: 'teto-alerta', chain: true, role: 'dono', w: 9, when: () => true,
    kicker: 'Finanças', title: 'Relatório interno: a folha está acima do teto de 2027',
    text: 'Sem cortes, o Cruzeiro fecharia o ano acima dos 80% da receita e correria risco de punição em 2028. O financeiro pede uma decisão agora.',
    choices: [
      { label: 'Cortar bônus e premiações', fx: () => ({ caixa: 5, moral: -5 }), res: 'Bichos e bônus cortados. O vestiário reclama.' },
      { label: 'Aceitar o risco', fx: () => ({ conf: -8 }), res: 'A diretoria aposta em vender alguém no fim do ano. O mercado e os bancos ficam desconfiados.' },
    ],
  },
  {
    id: 'cassio-futuro', role: 'ambos', w: 5, once: true, when: (c) => c.has('cassio') && c.r >= 3, pid: 'cassio',
    src: { t: 'Zeiro, 04/12/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/pedro-lourenco/' },
    kicker: 'Elenco', title: 'Reserva de Otávio, Cássio pode assinar pré-contrato com outro clube',
    text: 'O contrato vai até maio de 2027. Pedro Lourenço diz que a permanência depende do goleiro, que quer jogar com regularidade: "nos ajudou demais, tem um caráter fantástico".',
    choices: [
      { label: 'Renovar por um ano, com salário menor', hint: () => `−${money(1)}`, fx: () => ({ caixa: -1, moral: 3, torcida: 3 }), res: 'Cássio renova e segue como líder do vestiário e sombra de Otávio.' },
      { label: 'Liberar para jogar em outro clube', fx: () => ({ release: 'cassio', torcida: -4, conf: 3 }), res: 'Rescisão amigável. Cássio se despede com homenagem da torcida.' },
      { label: 'Deixar o contrato correr', fx: () => ({ follow: { ids: ['cassio-precontrato'], in: 8 } }), res: 'Nada muda por enquanto. O assunto volta perto do fim do contrato.' },
    ],
  },
  {
    id: 'cassio-precontrato', chain: true, role: 'ambos', w: 9, when: (c) => c.has('cassio'), pid: 'cassio',
    kicker: 'Elenco', title: 'Cássio recebe proposta e pode assinar pré-contrato',
    text: 'Um clube da Série A oferece ao goleiro a titularidade a partir de junho. Ele pede uma definição do Cruzeiro.',
    choices: [
      { label: 'Renovar e prometer rodízio nas copas', hint: () => `−${money(1.5)}`, fx: () => ({ caixa: -1.5, moral: 2, torcida: 4 }), res: 'Cássio fica e vai jogar mais nas copas.' },
      { label: 'Liberar já, sem custo', fx: () => ({ release: 'cassio', torcida: -5 }), res: 'Cássio deixa o Cruzeiro antes do fim do contrato.' },
    ],
  },
  {
    id: 'otavio-europa', role: 'ambos', w: 4, once: true, when: (c) => c.win && c.has('otavio') && c.r >= 2, pid: 'otavio',
    src: { t: 'Zeiro, 27/11/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/cruzeiro-quanto-quer/' },
    kicker: 'Mercado', title: 'Clube europeu oferece € 22 milhões por Otávio',
    text: () => `O goleiro de 20 anos foi convocado por Ancelotti e renovou até 2031. A diretoria só conversa a partir de € 25 milhões.${inSquad('cassio') ? ' Cássio seria o titular em caso de venda.' : ' Sem Cássio, o gol ficaria com Léo Aragão.'}`,
    choices: [
      { label: 'Vender por € 22 milhões', hint: () => `+${money(132)}`, fx: () => ({ sell: { pid: 'otavio', valor: 132, clube: 'Clube da Europa' }, torcida: -9, moral: -3, conf: 4 }), res: 'Otávio é vendido. O gol precisa de reposição.' },
      { label: 'Manter a pedida de € 25 milhões', roll: [
        { p: 0.4, fx: () => ({ sell: { pid: 'otavio', valor: 150, clube: 'Clube da Europa' }, torcida: -6, conf: 6 }), res: 'Os europeus pagam € 25 milhões. Venda de goleiro mais cara da história do clube.' },
        { p: 1, fx: () => ({ torcida: 3, moral: 1 }), res: 'A proposta não sobe. Otávio fica.' }] },
      { label: 'Recusar', fx: () => ({ torcida: 5, moral: 2, conf: -2 }), res: 'Otávio segue no gol celeste.' },
    ],
  },
  {
    id: 'rojas-racing', role: 'ambos', w: 5, once: true, when: (c) => c.has('rojas') && c.r >= 2, pid: 'rojas',
    src: { t: 'Zeiro, 26/11/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/defensor-reclama-e/' },
    kicker: 'Mercado', title: 'Racing quer Gabriel Rojas de volta',
    text: 'O lateral-esquerdo reclamou de poucos minutos e disse que a adaptação e o idioma estão sendo um desafio. Segundo o Olé, o Racing de Diego Milito acompanha o caso de perto.',
    choices: [
      { label: 'Conversar e prometer minutos', fx: () => ({ moral: 3, follow: { ids: ['rojas-racing-2'], in: 5 } }), res: 'Rojas sai da conversa mais tranquilo. A promessa será cobrada.' },
      { label: 'Abrir negociação com o Racing', fx: () => ({ offer: { pid: 'rojas', clube: 'Racing', valor: 18 }, moral: -1 }), res: 'O Racing oferece R$ 18 milhões. A proposta está no Mercado.' },
      { label: 'Ignorar', fx: () => ({ moral: -3, follow: { ids: ['rojas-racing-2'], in: 5 } }), res: 'O caso fica sem resposta, e o jogador não gostou.' },
    ],
  },
  {
    id: 'rojas-racing-2', chain: true, role: 'ambos', w: 9, when: (c) => c.has('rojas') && S.ps.rojas.jogos < Math.max(2, c.r / 2), pid: 'rojas',
    kicker: 'Mercado', title: 'Rojas segue no banco, e o Racing faz proposta formal',
    text: () => `Ele jogou ${S.ps.rojas.jogos} vez${S.ps.rojas.jogos === 1 ? '' : 'es'} em ${S.round} rodadas. O Racing oferece US$ 3,5 milhões e o lateral pede para voltar à Argentina.`,
    choices: [
      { label: 'Vender ao Racing', hint: () => `+${money(19)}`, fx: () => ({ sell: { pid: 'rojas', valor: 19, clube: 'Racing' }, moral: 1 }), res: 'Rojas volta ao Racing. A lateral esquerda precisa de reposição.' },
      { label: 'Segurar o jogador', fx: () => ({ moral: -5 }), res: 'Rojas fica, insatisfeito.' },
    ],
  },
  {
    id: 'rhikman-europa', role: 'dono', w: 4, once: true, when: (c) => !inSquad('rhikman') && !S.mk.gone.rhikman, pid: 'rhikman',
    src: { t: 'Zeiro, 30/11/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/jogar-no-sport/' },
    kicker: 'Base', title: 'Sem jogar no Sport, Murilo Rhikman recebe sondagens da Europa',
    text: 'O volante de 20 anos ficou oito jogos no banco do Sport e não entrou em campo. O Cruzeiro tem 65% dos direitos, porque 35% foram para o Sport na negociação de Zé Lucas.',
    choices: [
      { label: 'Reintegrar para o Mineiro', fx: () => ({ sign: 'rhikman', torcida: 2 }), res: 'Rhikman volta à Toca e ganha chance com os crias.' },
      { label: 'Vender a um clube europeu', hint: () => `+${money(8)}`, fx: () => ({ gone: 'rhikman', caixa: 8, torcida: -2 }), res: 'Rhikman é vendido à Europa. O Cruzeiro fica com 65% de R$ 12 milhões.' },
    ],
  },
  {
    id: 'alvos-defesa', role: 'dono', w: 6, once: true, when: (c) => c.win && !inSquad('vitinho') && !S.mk.gone.vitinho,
    pid: 'vitinho', src: { t: 'Zeiro, 24/11/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/cruzeiro-movimenta-2-jogadores-a/' },
    kicker: 'Mercado', title: 'Prioridade é a defesa: Cruzeiro sonda Vitinho, do Botafogo',
    text: 'Pedro Lourenço disse que do meio para frente o time está servido e que o reforço tem de ser atrás. Vitinho, lateral-direito e cria da Toca, é o nome que mais agrada, mas há concorrência na Série A.',
    choices: [
      { label: 'Oferecer R$ 28 milhões', hint: () => `−${money(28)}`, roll: [
        { p: 0.55, fx: () => ({ buy: { pid: 'vitinho', valor: 28 }, torcida: 5, conf: 2 }), res: 'O Botafogo aceita. Vitinho volta para casa.' },
        { p: 1, fx: () => ({ conf: -2 }), res: 'O Botafogo prefere outra proposta da Série A.' }] },
      { label: 'Esperar o fim das renovações', fx: () => ({ conf: 2 }), res: 'A diretoria fecha William e Villalba antes de buscar reforço.' },
    ],
  },
  {
    id: 'montoro-disputa', role: 'dono', w: 4, once: true, when: (c) => c.win && !inSquad('montoro') && !S.mk.gone.montoro && c.r >= 1, pid: 'montoro',
    src: { t: 'Zeiro, 18/11/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/cruzeiro-wqkv/' },
    kicker: 'Mercado', title: 'Cruzeiro disputa Álvaro Montoro com Roma e Brighton',
    text: 'O meia argentino do Botafogo é visto como aposta para valorizar. A concorrência europeia deixa o negócio caro e difícil.',
    choices: [
      { label: 'Oferecer R$ 55 milhões', hint: () => `−${money(55)}`, roll: [
        { p: 0.35, fx: () => ({ buy: { pid: 'montoro', valor: 55 }, torcida: 6, conf: -1 }), res: 'Montoro escolhe o Cruzeiro, de olho na Libertadores.' },
        { p: 1, fx: () => ({ conf: -2 }), res: 'Montoro prefere a Europa.' }] },
      { label: 'Sair da disputa', fx: () => ({ conf: 3 }), res: 'A diretoria mantém o foco na defesa.' },
    ],
  },
  {
    id: 'bruno-emprestimo', role: 'dono', w: 4, once: true, when: (c) => !inSquad('brunorodrigues') && !S.mk.gone.brunorodrigues, pid: 'brunorodrigues',
    src: { t: 'Zeiro, 08/12/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/cruzeiro-quer-manter/' },
    kicker: 'Mercado', title: 'Cruzeiro quer Bruno Rodrigues de novo, mas só pagando metade do salário',
    text: 'O atacante de 29 anos pertence ao Palmeiras. O Cruzeiro aceita renovar o empréstimo nas mesmas condições, e descarta comprar ou assumir o salário integral.',
    choices: [
      { label: 'Propor o mesmo empréstimo', roll: [
        { p: 0.6, fx: () => ({ sign: 'brunorodrigues', moral: 2 }), res: 'O Palmeiras topa. Bruno Rodrigues segue no Cruzeiro em 2027.' },
        { p: 1, fx: () => ({ gone: 'brunorodrigues' }), res: 'O Palmeiras quer vender. Bruno Rodrigues não volta.' }] },
      { label: 'Encerrar o ciclo', fx: () => ({ gone: 'brunorodrigues', conf: 2 }), res: 'O Cruzeiro agradece e libera a vaga no elenco.' },
    ],
  },
  {
    id: 'vina-flamengo', role: 'dono', w: 3, once: true, when: (c) => !inSquad('vina') && !S.mk.gone.vina, pid: 'vina',
    src: { t: 'Zeiro, 04/12/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/pedro-lourenco-explica/' },
    kicker: 'Mercado', title: 'Viña deve voltar ao Flamengo por causa do salário',
    text: 'Pedro Lourenço disse que não tem como pagar o salário do uruguaio no Brasil e que só renova com quem aceitar redução. Viña tem contrato com o Flamengo até 2028.',
    choices: [
      { label: 'Propor salário reduzido', roll: [
        { p: 0.3, fx: () => ({ sign: 'vina', conf: 3 }), res: 'Viña aceita ganhar menos e fica mais um ano emprestado.' },
        { p: 1, fx: () => ({ gone: 'vina' }), res: 'Viña recusa e volta ao Flamengo.' }] },
      { label: 'Deixar voltar ao Flamengo', fx: () => ({ gone: 'vina', conf: 2 }), res: 'Viña volta ao Rio. A lateral esquerda entra na lista de prioridades.' },
    ],
  },
  {
    id: 'japa-volta', role: 'tecnico', w: 3, once: true, when: (c) => !inSquad('japa') && !S.mk.gone.japa, pid: 'japa',
    src: { t: 'Zeiro, 14/12/2026', u: 'https://zeiro.com.br/noticias-do-cruzeiro/cruzeiro-deve-dar-nova-artur-jorge/' },
    kicker: 'Base', title: 'Japa volta do Mirassol e pede nova chance',
    text: 'O meia de 22 anos fez dez jogos no Mirassol, sem gols nem assistências. A ideia era avaliá-lo no Mineiro junto com os jovens da base.',
    choices: [
      { label: 'Reintegrar e avaliar', fx: () => ({ sign: 'japa', moral: 1 }), res: 'Japa volta ao grupo e briga por espaço.' },
      { label: 'Emprestar de novo', fx: () => ({ gone: 'japa' }), res: 'Japa é emprestado mais uma vez para ganhar minutos.' },
    ],
  },
  {
    id: 'promessa-cobrada', role: 'ambos', w: 50, when: () => mg().promessa === 0,
    kicker: 'Torcida', title: 'A promessa de reforço não foi cumprida',
    text: 'Três rodadas depois, nenhum jogador chegou. As organizadas voltam a cobrar.',
    choices: [{ label: 'Pedir desculpas publicamente', fx: () => ({ torcida: -12, conf: -4, promessa: null }), res: 'A cobrança fica.' }],
  },
];

/* ---------- Efeitos ---------- */
const FX_LABEL = { caixa: 'Caixa', moral: 'Vestiário', torcida: 'Torcida', conf: 'Confiança', energia: 'Energia', patro: 'Patrocínio', socio: 'Sócio-torcedor' };
function applyFx(fx, c) {
  const out = [];
  const add = (k, v) => { if (v) out.push({ k, v }); };
  ['moral', 'torcida', 'conf'].forEach((k) => { if (fx[k]) { const b = mg()[k]; mg()[k] = clamp100(b + fx[k]); add(k, mg()[k] - b); } });
  if (fx.caixa) { finExtra('gestao', fx.caixa); add('caixa', fx.caixa); }
  if (fx.patro) { mg().patro += fx.patro; add('patro', fx.patro); }
  if (fx.socio) { mg().socio += fx.socio; add('socio', fx.socio); }
  if (fx.energia) { S.squad.forEach((id) => { S.ps[id].energia = clamp(S.ps[id].energia + fx.energia, 0, 100); }); add('energia', fx.energia); }
  if (fx.divida) Object.entries(fx.divida).forEach(([k, v]) => { S.fin.divida[k] = r1(Math.max(0, S.fin.divida[k] + v)); });
  if (fx.boost) mg().boost = { ...fx.boost };
  if ('promessa' in fx) mg().promessa = fx.promessa;
  if (fx.flag) mg().seen[fx.flag] = S.round;
  if (fx.goto) setTimeout(() => goTo(fx.goto), 350);
  if (fx.lesao) { const ps = S.ps[fx.lesao.pid]; if (ps) ps.lesao = Math.max(0, ps.lesao + fx.lesao.d); }
  // numa troca, a venda abre a vaga antes da chegada
  if (fx.sell) { sell(fx.sell.pid, fx.sell.valor, fx.sell.clube); add('caixa', fx.sell.valor); }
  if (fx.sign && !inSquad(fx.sign) && canAdd()) sign(fx.sign, 0);
  if (fx.gone) S.mk.gone[fx.gone] = true;
  if (fx.buy && !inSquad(fx.buy.pid) && canAdd()) { sign(fx.buy.pid, fx.buy.valor); add('caixa', -fx.buy.valor); }
  if (fx.release && inSquad(fx.release)) { removeFromSquad(fx.release); S.mk.gone[fx.release] = true; pushNews({ tag: 'info', kicker: 'Mercado', pid: fx.release, title: `${PLAYER[fx.release].nome} deixa o Cruzeiro em acordo amigável`, dek: 'Contrato rescindido sem custo para nenhum dos lados. A vaga no elenco fica livre.' }); }
  if (fx.follow) { mg().queue = (mg().queue || []).concat([{ ids: fx.follow.ids, at: S.round + fx.follow.in }]); }
  if (fx.offer) S.mk.offers.push({ id: `${fx.offer.pid}-o${S.round}`, pid: fx.offer.pid, clube: fx.offer.clube, valor: fx.offer.valor, status: 'aberta', pediu: false });
  if (fx.loan && inSquad(fx.loan.pid)) { removeFromSquad(fx.loan.pid); S.mk.gone[fx.loan.pid] = true; pushNews({ tag: 'info', kicker: 'Mercado', pid: fx.loan.pid, title: `${PLAYER[fx.loan.pid].nome} é emprestado a ${fx.loan.clube}`, dek: 'Empréstimo até o fim de 2027, sem custo e com salário pago pelo outro clube.' }); }
  if (fx.offerFor) S.mk.offers.push({ id: `${fx.offerFor}-m${S.round}`, pid: fx.offerFor, clube: 'Clube da Série A', valor: Math.max(2, Math.round((PLAYER[fx.offerFor].valor || 1) * FX_EUR * 0.8)), status: 'aberta', pediu: false });
  return out;
}
const mgrFxText = (d) => d.map(({ k, v }) => (k === 'caixa' ? `${v > 0 ? '+' : '−'}${money(Math.abs(r1(v)))}` : k === 'patro' ? `+${money(v)}/ano em patrocínio` : k === 'socio' ? `+${v}% no sócio-torcedor` : `${FX_LABEL[k]} ${v > 0 ? '+' : ''}${v}`)).join(' · ');

/* ---------- Fluxo ---------- */
const evFor = (id) => MGR_EVENTS.find((e) => e.id === id);
const val = (x, c) => (typeof x === 'function' ? x(c) : x);
function pickEvent(force) {
  const m = mg(); if (!m.role || m.ev || m.fired) return;
  const c = mgrCtx();
  // consequências marcadas por decisões anteriores chegam primeiro, quando vencem
  const due = (m.queue || []).find((q) => q.at <= S.round);
  if (due) {
    m.queue = m.queue.filter((q) => q !== due);
    const e = due.ids.map(evFor).find((x) => x && (x.role === 'ambos' || x.role === m.role) && !(x.once && m.seen[x.id] != null) && x.when(c));
    if (e) { const pid = e.pid ? val(e.pid, c) : null; m.ev = { id: e.id, round: S.round, title: val(e.title, c), text: val(e.text, c), kicker: e.kicker, pid, c: { injured: c.injured, benched: c.benched, nextOpp: c.nextOpp } }; m.seen[e.id] = S.round; return; }
  }
  const pool = MGR_EVENTS.filter((e) => !e.chain && (e.role === 'ambos' || e.role === m.role) && !(e.once && m.seen[e.id] != null)
    && !(m.seen[e.id] != null && S.round - m.seen[e.id] < 6) && e.when(c));
  if (!pool.length) return;
  const urgent = pool.filter((e) => e.w >= 9);
  if (!force && !urgent.length && rand() > 0.45) return;
  const list = urgent.length ? urgent : pool;
  const e = weightedPick(list, (x) => x.w);
  const pid = e.pid ? val(e.pid, c) : null;
  m.ev = { id: e.id, round: S.round, title: val(e.title, c), text: val(e.text, c), kicker: e.kicker, pid, c: { injured: c.injured, benched: c.benched, nextOpp: c.nextOpp } };
  m.seen[e.id] = S.round;
}
function decide(i) {
  const m = mg(); const ev = m.ev; if (!ev) return;
  const def = evFor(ev.id); const ch = def.choices[i]; if (!ch) return;
  const c = { ...mgrCtx(), ...ev.c };
  let out = ch; if (ch.roll) { const x = rand(); out = ch.roll.find((o) => x < o.p) || ch.roll[ch.roll.length - 1]; }
  const deltas = applyFx(out.fx(c), c);
  m.log.unshift({ r: S.round, title: ev.title, choice: ch.label, res: out.res, fx: mgrFxText(deltas) });
  m.log = m.log.slice(0, 30);
  m.ev = null;
  pushNews({ tag: 'info', kicker: `Gestão · ${ev.kicker}`, title: ev.title, dek: `Decisão: ${ch.label.toLowerCase()}. ${out.res}`, pid: ev.pid || undefined, img: ev.pid ? undefined : 'cru' });
  save(); closeDlg('mgrDlg'); renderAll();
  toast(`${out.res}${deltas.length ? ` (${mgrFxText(deltas)})` : ''}`);
}

// Depois de cada rodada: resultado mexe nos termômetros, a promessa corre, e uma nova decisão pode surgir
function mgrAfterRound(sim) {
  const m = mg(); if (!m || !m.role || m.fired) return;
  m.prev = { moral: m.moral, torcida: m.torcida, conf: m.conf };
  const diff = sim.gc - sim.go; const big = Math.abs(diff) >= 3 ? 2 : 0; const k = sim.classico ? 1.6 : 1;
  const d = diff > 0 ? { moral: 4 + big, torcida: 3 + big, conf: 3 + big } : diff === 0 ? { moral: 0, torcida: sim.home ? -2 : 0, conf: -1 } : { moral: -4 - big, torcida: -4 - big, conf: -4 - big };
  const pos = posOf(CRU);
  if (S.round >= 5) { if (pos <= 4) { d.conf += 1; d.torcida += 1; } else if (pos >= 15) { d.conf -= 3; d.torcida -= 2; } }
  ['moral', 'torcida', 'conf'].forEach((key) => { m[key] = clamp100(m[key] + d[key] * k + (60 - m[key]) * 0.04); });
  if (m.role === 'dono') m.torcida = clamp100(m.torcida + MGR_TICKET[m.ticket].torcida * 0.5);
  if (m.boost && --m.boost.n <= 0) m.boost = null;
  if (m.promessa != null && m.promessa > 0) m.promessa--;
  if (m.role === 'tecnico' && m.conf <= 4) {
    m.fired = true; m.ev = null;
    pushNews({ tag: 'loss', kicker: 'Bastidores', title: 'Cruzeiro demite o técnico', dek: `A diretoria perdeu a confiança depois da ${S.round}ª rodada, com o time em ${pos}º.`, img: 'cru' });
    return;
  }
  pickEvent(false);
}
// Contratar alguém cumpre a promessa feita à torcida
function mgrOnSign() { const m = mg(); if (m && m.promessa != null) { m.promessa = null; m.torcida = clamp100(m.torcida + 4); } }

/* ---------- Interface ---------- */
function openMgrEvent() { renderMgr(); renderMgrDlg(); openDlg('mgrDlg'); }
// Aviso junto aos botões de jogar quando há decisão pendente
function renderMgrPending() {
  const host = $('#playActions'); if (!host) return;
  let el = $('#mgrPending'); const m = mg();
  const on = m && m.role && (m.ev || m.fired);
  if (!on) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('p'); el.id = 'mgrPending'; el.className = 'mgr__pending'; host.prepend(el); }
  el.innerHTML = m.fired ? 'Você foi demitido. <a href="#gestao">Decida o seu futuro na Gestão</a>.' : `Decisão pendente: <b>${esc(m.ev.title)}</b>. <button class="linkbtn" data-act="mgr-open">Decidir agora</button>`;
}
function evCard(ev, inDialog) {
  const def = evFor(ev.id); const c = { ...mgrCtx(), ...ev.c };
  const p = ev.pid ? PLAYER[ev.pid] : null;
  return `<div class="evcard">
    <div class="evcard__media">${p ? avatar(p, 'xl') : crest(CRU, 'lg')}</div>
    <div class="evcard__body">
      <p class="evcard__kicker">${esc(ev.kicker)} · antes da ${S.round + 1}ª rodada</p>
      <h3 class="evcard__title" ${inDialog ? 'id="mgrTitle"' : ''}>${esc(ev.title)}</h3>
      <p class="evcard__text">${esc(ev.text)}</p>
      ${def.src ? `<p class="evcard__src">Baseado em notícia real: <a href="${def.src.u}" target="_blank" rel="noopener">${esc(def.src.t)} ↗</a></p>` : ''}
      <div class="evcard__choices">${def.choices.map((ch, i) => `<button class="choice" data-decide="${i}" ${i === 0 && inDialog ? 'data-autofocus' : ''}><span>${esc(ch.label)}</span>${ch.hint ? `<small>${esc(val(ch.hint, c))}</small>` : ch.roll ? '<small>Resultado incerto</small>' : ''}</button>`).join('')}</div>
    </div></div>`;
}
function renderMgrDlg() { const ev = mg().ev; $('#mgrBody').innerHTML = ev ? evCard(ev, true) : ''; }
function gauge(key, label, dek) {
  const m = mg(); const v = m[key]; const pv = m.prev ? m[key] - m.prev[key] : 0;
  const tone = v < 30 ? 'bad' : v < 50 ? 'mid' : 'good';
  return `<div class="gauge gauge--${tone}">
    <div class="gauge__top"><span>${label}</span><b>${v}</b>${pv ? `<i class="${pv > 0 ? 'up' : 'down'}">${pv > 0 ? '▲' : '▼'} ${Math.abs(pv)}</i>` : ''}</div>
    <div class="gauge__bar" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${v}" aria-label="${esc(label)}"><span style="width:${v}%"></span></div>
    <p>${dek}</p></div>`;
}
function renderMgr() {
  const m = mg(); const box = $('#mgrBody2'); if (!box) return;
  $('#mgrRoleTag').textContent = m.role ? (m.fired ? 'Demitido' : MGR_ROLES[m.role].nome) : 'Escolha seu cargo';
  if (!m.role) {
    box.innerHTML = `<div class="cargos">
      <button class="cargo" data-role="dono"><b>Dono da SAF</b><span>Você manda no dinheiro: aportes, patrocínios, preço do ingresso, dívida e o futuro do técnico. A torcida e o mercado cobram.</span><em>Assumir a SAF</em></button>
      <button class="cargo" data-role="tecnico"><b>Técnico</b><span>Você manda no campo: escalação, carga de treino, vestiário e coletivas. Se a confiança da diretoria zerar, você cai.</span><em>Assumir a prancheta</em></button>
    </div>
    <p class="mgr__note">Sem escolher um cargo, o jogo segue normal, sem decisões de gestão.</p>`;
    return;
  }
  if (m.fired) {
    box.innerHTML = `<div class="fired"><h3>Você foi demitido</h3><p>A diretoria perdeu a confiança. Você pode assumir a SAF e escolher o próximo técnico, ou recomeçar a temporada.</p>
      <div class="evcard__choices"><button class="choice" data-role="dono"><span>Assumir como dono da SAF</span></button><button class="choice" data-act="reset"><span>Recomeçar a temporada</span></button></div></div>`;
    return;
  }
  const effAtk = Math.round((moraleFactor(S) - 1) * 100);
  const tk = mgrTicket(); const tor = Math.round((mgrTorcidaFactor() - 1) * 100);
  const controls = m.role === 'dono'
    ? `<div class="mgr__ctl"><span>Preço do ingresso</span><div class="seg" role="radiogroup" aria-label="Preço do ingresso">${Object.entries(MGR_TICKET).map(([k, t]) => `<button role="radio" data-ticket="${k}" aria-pressed="${m.ticket === k}" aria-checked="${m.ticket === k}">${t.nome}</button>`).join('')}</div><small>Popular enche o Mineirão e agrada a torcida; premium rende mais por ingresso e público menor.</small></div>
      ${Object.entries(MGR_DEPT).map(([k, d]) => `<div class="mgr__ctl"><span>${d.nome}</span><div class="seg" role="radiogroup" aria-label="${d.nome}">${d.niveis.map((n, i) => `<button role="radio" data-dept="${k}:${i}" aria-pressed="${deptLevel(k) === i}" aria-checked="${deptLevel(k) === i}">${n}${d.custo[i] ? ` · ${money(d.custo[i])}` : ''}</button>`).join('')}</div><small>${d.desc[deptLevel(k)]} Custo por rodada do Brasileirão.</small></div>`).join('')}`
    : `<div class="mgr__ctl"><span>Carga de treino</span><div class="seg" role="radiogroup" aria-label="Carga de treino">${Object.entries(MGR_TREINO).map(([k, t]) => `<button role="radio" data-treino="${k}" aria-pressed="${m.treino === k}" aria-checked="${m.treino === k}">${t.nome}</button>`).join('')}</div><small>Intenso: time rende 3% a mais e recupera 5 pontos de energia a menos por rodada. Leve: rende 2% a menos e recupera 6 a mais.</small></div>
      <div class="mgr__ctl"><span>Foco do treino</span><div class="seg" role="radiogroup" aria-label="Foco do treino">${Object.entries(MGR_FOCO).map(([k, t]) => `<button role="radio" data-foco="${k}" aria-pressed="${(m.foco || 'equilibrado') === k}" aria-checked="${(m.foco || 'equilibrado') === k}">${t.nome}</button>`).join('')}</div><small>${MGR_FOCO[m.foco || 'equilibrado'].desc} Vale para todos os jogos, inclusive os de copa.</small></div>`;
  box.innerHTML = `
    <div class="gauges">
      ${gauge('moral', 'Vestiário', `Muda a força do time em campo: hoje <b>${effAtk >= 0 ? '+' : ''}${effAtk}%</b> no ataque e o inverso na defesa.`)}
      ${gauge('torcida', 'Torcida', `Público e sócio-torcedor: <b>${tor >= 0 ? '+' : ''}${tor}%</b> na receita.`)}
      ${gauge('conf', MGR_ROLES[m.role].conf, MGR_ROLES[m.role].confDek)}
    </div>
    ${controls}
    <div class="mgr__desk">
      <h3>Mesa de decisões</h3>
      ${m.ev ? evCard(m.ev, false) : `<p class="mgr__empty">Nenhuma decisão pendente. Novas questões surgem depois das rodadas, conforme os resultados, o mercado e o clima do clube.</p>`}
    </div>
    ${m.log.length ? `<div class="mgr__log"><h3>Decisões tomadas</h3><ol>${m.log.slice(0, 8).map((l) => `<li><span class="mgr__r">${l.r ? `${l.r}ª rod.` : 'Pré'}</span><div><b>${esc(l.title)}</b><p>${esc(l.choice)}: ${esc(l.res)}</p>${l.fx ? `<small>${esc(l.fx)}</small>` : ''}</div></li>`).join('')}</ol></div>` : ''}
    ${m.patro || m.socio ? `<p class="mgr__note">Receitas extras conquistadas: ${m.patro ? `patrocínios de ${money(m.patro)} por ano` : ''}${m.patro && m.socio ? ' e ' : ''}${m.socio ? `sócio-torcedor ${m.socio}% maior` : ''}.</p>` : ''}
    <p class="mgr__note"><button class="linkbtn" data-role="">Deixar o cargo</button> · o modo manager pode ser desligado a qualquer momento.</p>`;
}
function setRole(role) {
  const m = mg();
  if (!role) { S.mgr = freshMgr(); save(); renderAll(); return toast('Modo manager desligado.'); }
  const was = m.role; m.role = role; m.fired = false; m.ev = null;
  if (role === 'dono' && was === 'tecnico') m.conf = 55;
  pushNews({ tag: 'info', kicker: 'Gestão', title: role === 'dono' ? 'Novo comando: você assume a SAF do Cruzeiro' : 'Novo comando: você é o técnico do Cruzeiro', dek: role === 'dono' ? 'Caixa, dívida, patrocínios e o futuro da comissão técnica passam pela sua mesa.' : 'Escalação, treino e vestiário são com você. A diretoria cobra resultados.', img: 'cru' });
  pickEvent(true);
  save(); renderAll();
  goTo('gestao');
}
