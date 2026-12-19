/* Prancheta Celeste — aba Novidades: o que entrou no jogo, em linguagem simples, do mais novo para o mais antigo.
   Ao subir NOV_V, o botão da aba ganha um ponto até a pessoa abrir. */

const NOV_V = 4;
const NOV_KEY = 'prancheta-celeste-novidades-visto';
const NOV = [
  { dia: '18 de dezembro', itens: [
    { t: 'Jogue a partida de verdade', d: 'O amistoso online agora é jogado na hora, como num videogame: você corre com o jogador, toca, enfia, lança e chuta, e o seu amigo controla o time dele do outro lado. Setas para correr, S passe, W enfiada, A lançamento, D chute (segure para dar força). Sem a bola, S dá o bote, D o carrinho e Q troca de jogador. Funciona com controle de videogame e no celular deitado.', go: 'online', novo: true },
    { t: 'Os atributos contam em campo', d: 'Quem tem mais velocidade corre mais, mais passe erra menos o toque, mais finalização acerta o canto, mais drible segura a bola na dividida e mais defesa ganha o bote. O fôlego cai quando você arranca demais. O goleiro defende pelo reflexo e pelo posicionamento.', go: 'online', novo: true },
    { t: 'Treine contra a máquina', d: 'Na mesma aba Online dá para jogar sozinho contra o computador, em três dificuldades, para pegar o jeito dos controles antes de enfrentar o amigo.', go: 'online', novo: true },
    { t: 'Sala online com um amigo', d: 'Crie uma sala, mande o código pelo WhatsApp e o amigo entra com o rival que quiser. A conexão é direta entre os navegadores, e o amistoso não conta na temporada.', go: 'online' },
    { t: 'Conversa no vestiário', d: 'No intervalo o jogo para e mostra os números do primeiro tempo, quem está pendurado e quem está cansado. Você escolhe o que falar ao elenco: cobrar, elogiar ou pedir calma. Isso muda o segundo tempo.', go: 'jogo', novo: true },
    { t: 'Melhores momentos', d: 'No fim da partida, reveja cada gol no campo 2D ou na TV 3D, um por um ou todos em sequência.', go: 'jogo', novo: true },
    { t: 'Treino individual', d: 'Escolha até 4 jogadores e o que cada um treina: um atributo ou uma posição nova. Quem é jovem e joga evolui mais rápido. Treinar gasta um pouco de energia por jogo.', go: 'treino', novo: true },
    { t: 'Rede de olheiros', d: 'Mande até 2 olheiros para regiões do Brasil ou do exterior. Eles voltam com relatórios de jogadores e revelam o potencial de verdade de quem você ainda não conhece.', go: 'mercado', novo: true },
    { t: 'Notícias só reais', d: 'A aba Notícias agora mostra apenas o noticiário real do Cruzeiro. O que acontece na sua campanha fica na capa do Jogo.', novo: true },
    { t: 'Jogo mais leve', d: 'As contas da Libertadores rodam em segundo plano e a tela não trava mais. Os saves ficam guardados de um jeito mais seguro no navegador.', novo: true },
    { t: 'Escanteio em 3 toques', d: 'Nos escanteios perigosos do Cruzeiro, você escolhe quem cabeceia, o tipo de cobrança e acerta o tempo. A habilidade de quem bate e de quem cabeceia pesa.', go: 'jogo', novo: true },
    { t: 'Carreira com metas', d: 'Desafio do dia, metas da temporada, histórias que acontecem durante a campanha e uma estante de troféus.', go: 'carreira', novo: true },
  ] },
  { dia: '17 de dezembro', itens: [
    { t: 'Dinheiro do dono e fair play', d: 'O dono pode colocar dinheiro no clube, mas há um limite de gastos. Passar dele traz punição.', go: 'financas' },
    { t: 'Campeonato Mineiro', d: 'O ano começa com o Mineiro, com os rivais do estado e o clássico.', go: 'jogo' },
    { t: 'Coletiva depois do jogo', d: 'Depois de cada partida você responde à imprensa, e as respostas mexem com a torcida e o elenco.' },
    { t: 'Você decide nas lesões', d: 'Quando um jogador se machuca, escolha entre arriscar e apressar a volta ou respeitar o tempo de recuperação.' },
  ] },
  { dia: '16 de dezembro', itens: [
    { t: 'Várias temporadas e categorias de base', d: 'A campanha continua depois da 38ª rodada, e garotos da base sobem para o elenco.' },
    { t: 'Bola parada e comemoração', d: 'Pênaltis, faltas e escanteios têm lance próprio, e cada gol ganha comemoração.' },
    { t: 'Som separado', d: 'Ajuste o volume da torcida, do hino, da narração e do chute, cada um no seu controle.' },
    { t: 'Saves com espaços e cópias', d: 'Guarde campanhas em espaços diferentes. O jogo faz cópias automáticas para você não perder nada.' },
    { t: 'Adversários de verdade', d: 'Os rivais entram com o elenco real e trocam jogadores durante a partida. A Série B também tem elencos reais.' },
    { t: 'Mercado mais completo', d: 'Propostas chegam sozinhas, dá para fazer contraproposta, renovar contratos e pagar multa.', go: 'mercado' },
    { t: 'Portal de notícias', d: 'Cada matéria tem página própria com comentários, há enquete da semana, palpite do próximo jogo, arquivo com busca e um card com o resultado para compartilhar.' },
    { t: 'Capa com manchete', d: 'A capa do Jogo mostra a manchete da campanha e o plantão com o que acabou de acontecer.' },
    { t: 'Funciona como app', d: 'Instale o jogo no celular ou no computador e jogue mesmo sem internet.' },
    { t: 'Arquivo das temporadas', d: 'Veja como terminou cada ano: posição, artilheiros e campanha.' },
  ] },
];
function renderNovidades() {
  const box = document.getElementById('novBody'); if (!box) return;
  box.innerHTML = NOV.map((g) => `<section class="nov__dia" aria-labelledby="nov-${g.dia.replace(/\D/g, '')}">
    <h3 class="nov__data" id="nov-${g.dia.replace(/\D/g, '')}">${esc(g.dia)}</h3>
    <ul class="nov__lista">${g.itens.map((i) => `<li class="nov__item">
      <h4>${esc(i.t)}${i.novo ? ' <span class="nov__tag">Novo</span>' : ''}</h4>
      <p>${esc(i.d)}</p>
      ${i.go ? `<button class="btn btn--ghost nov__go" type="button" data-novgo="${i.go}">Ver no jogo</button>` : ''}
    </li>`).join('')}</ul></section>`).join('');
}
let novSeen = false;
function novBadge() {
  let seen = novSeen ? NOV_V : 0; try { seen = Math.max(seen, Number(localStorage.getItem(NOV_KEY)) || 0); } catch (e) { /* sem armazenamento */ }
  const b = document.querySelector('.areas [data-area="novidades"]'); if (b) b.classList.toggle('has-dot', seen < NOV_V);
}
const _novSetArea = setArea;
setArea = function (a) {
  const r = _novSetArea.apply(this, arguments);
  if (document.body.dataset.area === 'novidades') { renderNovidades(); novSeen = true; try { localStorage.setItem(NOV_KEY, String(NOV_V)); } catch (e) { /* sem armazenamento */ } novBadge(); }
  return r;
};
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-novgo]'); if (b) goTo(b.dataset.novgo); });
renderNovidades(); novBadge();
