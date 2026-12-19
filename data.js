/* Prancheta Celeste — dados da temporada 2027 (atualizado com o noticiário até 14/12/2026)
   Clubes: Série A 2026 sem os rebaixados (Botafogo, Internacional, Remo, Chapecoense)
   + promovidos da Série B 2026 (Novorizontino, Juventude, Fortaleza, Vila Nova).
   Forças e notas são estimativas editoriais do jogo, não dados oficiais. */

const CRU = 'CRU';

const TEAMS = {
  CRU: { nome: 'Cruzeiro', estadio: 'Mineirão', cidade: 'Belo Horizonte', cores: ['#1D3FC4', '#FFFFFF'], atk: 80, def: 80, mid: 80 },
  FLA: { nome: 'Flamengo', estadio: 'Maracanã', cidade: 'Rio de Janeiro', cores: ['#C8102E', '#111111'], atk: 87, def: 85, mid: 86 },
  PAL: { nome: 'Palmeiras', estadio: 'Allianz Parque', cidade: 'São Paulo', cores: ['#0B6B3A', '#FFFFFF'], atk: 84, def: 86, mid: 85 },
  FLU: { nome: 'Fluminense', estadio: 'Maracanã', cidade: 'Rio de Janeiro', cores: ['#7A1E3A', '#0B7A47'], atk: 79, def: 78, mid: 80 },
  CAM: { nome: 'Atlético-MG', estadio: 'Arena MRV', cidade: 'Belo Horizonte', cores: ['#161616', '#FFFFFF'], atk: 79, def: 77, mid: 78, classico: true },
  SAO: { nome: 'São Paulo', estadio: 'MorumBIS', cidade: 'São Paulo', cores: ['#D7192D', '#161616'], atk: 76, def: 78, mid: 77 },
  BAH: { nome: 'Bahia', estadio: 'Arena Fonte Nova', cidade: 'Salvador', cores: ['#1560B5', '#D7192D'], atk: 77, def: 76, mid: 78 },
  COR: { nome: 'Corinthians', estadio: 'Neo Química Arena', cidade: 'São Paulo', cores: ['#161616', '#FFFFFF'], atk: 75, def: 78, mid: 76 },
  GRE: { nome: 'Grêmio', estadio: 'Arena do Grêmio', cidade: 'Porto Alegre', cores: ['#0D80BF', '#161616'], atk: 76, def: 75, mid: 76 },
  MIR: { nome: 'Mirassol', estadio: 'Maião', cidade: 'Mirassol', cores: ['#E8C300', '#0B7A47'], atk: 75, def: 75, mid: 75 },
  RBB: { nome: 'Red Bull Bragantino', estadio: 'Nabi Abi Chedid', cidade: 'Bragança Paulista', cores: ['#D2002E', '#FFFFFF'], atk: 76, def: 73, mid: 75 },
  CAP: { nome: 'Athletico-PR', estadio: 'Ligga Arena', cidade: 'Curitiba', cores: ['#C8102E', '#161616'], atk: 73, def: 75, mid: 74 },
  VAS: { nome: 'Vasco', estadio: 'São Januário', cidade: 'Rio de Janeiro', cores: ['#161616', '#FFFFFF'], atk: 75, def: 72, mid: 74 },
  SAN: { nome: 'Santos', estadio: 'Vila Belmiro', cidade: 'Santos', cores: ['#F2F2F2', '#161616'], atk: 74, def: 71, mid: 73 },
  FOR: { nome: 'Fortaleza', estadio: 'Castelão', cidade: 'Fortaleza', cores: ['#0A3A8C', '#D7192D'], atk: 72, def: 72, mid: 72 },
  VIT: { nome: 'Vitória', estadio: 'Barradão', cidade: 'Salvador', cores: ['#D00000', '#161616'], atk: 71, def: 71, mid: 71 },
  CFC: { nome: 'Coritiba', estadio: 'Couto Pereira', cidade: 'Curitiba', cores: ['#00553A', '#FFFFFF'], atk: 70, def: 72, mid: 71 },
  JUV: { nome: 'Juventude', estadio: 'Alfredo Jaconi', cidade: 'Caxias do Sul', cores: ['#00833E', '#FFFFFF'], atk: 68, def: 70, mid: 69 },
  NOV: { nome: 'Novorizontino', estadio: 'Jorjão', cidade: 'Novo Horizonte', cores: ['#E8B800', '#161616'], atk: 69, def: 70, mid: 69 },
  VNO: { nome: 'Vila Nova', estadio: 'OBA', cidade: 'Goiânia', cores: ['#C8102E', '#FFFFFF'], atk: 67, def: 68, mid: 67 },
};

/* Campanhas de 2026 (38 jogos): [divisão, posição, pontos, gols pró, gols contra].
   Série A: classificação final (fonte CBF via Espaço do Povo, 03/12/2026).
   Série B: classificação final (Revista Oeste). Cruzeiro: 72 pts, 12V 4E 3D no Mineirão
   com 35 gols pró e 21 contra; 68 pontos em 30 rodadas com Artur Jorge (Central da Toca). */
const REAL_2026 = {
  FLA: ['A', 1, 82, 76, 33], PAL: ['A', 2, 75, 65, 30], CRU: ['A', 3, 72, 63, 52], FLU: ['A', 4, 63, 58, 45],
  BAH: ['A', 5, 60, 54, 48], CAP: ['A', 6, 58, 57, 51], SAN: ['A', 7, 56, 58, 53], RBB: ['A', 8, 53, 48, 43],
  VAS: ['A', 9, 53, 52, 52], CAM: ['A', 10, 52, 46, 45], SAO: ['A', 11, 49, 44, 43], COR: ['A', 12, 47, 47, 44],
  CFC: ['A', 13, 47, 44, 55], VIT: ['A', 14, 44, 44, 60], MIR: ['A', 15, 44, 42, 50], GRE: ['A', 16, 44, 42, 50],
  NOV: ['B', 1, 73, 67, 32], JUV: ['B', 2, 71, 51, 26], VNO: ['B', 3, 66, 53, 39], FOR: ['B', 4, 65, 45, 33],
};
/* Ajuste editorial de elenco para 2027 (multiplica ataque; divide gols sofridos).
   Clubes de maior investimento tendem a render acima da campanha passada; quem caiu de produção
   no fim de 2026, um pouco abaixo. Valores pequenos de propósito: o grosso vem dos números reais. */
const SQUAD_ADJ = { FLA: 1.03, PAL: 1.03, CAM: 1.05, SAO: 1.03, COR: 1.04, GRE: 1.04, FOR: 1.04, VAS: 1.02, SAN: 1.0 };
const SOURCES_2026 = [
  { label: 'Espaço do Povo: classificação final do Brasileirão 2026 (fonte CBF)', url: 'https://espacodopovo.com.br/brasileirao-2026-tabela-jogos-37-rodada/' },
  { label: 'Revista Oeste: classificação final da Série B 2026', url: 'https://revistaoeste.com/esporte/classificacao-final-serie-b-2026-tabela-38-rodada/' },
  { label: 'Central da Toca: os cinco feitos do Cruzeiro de Artur Jorge no Brasileirão 2026', url: 'https://www.centraldatoca.com.br/?s=cinco+feitos+Artur+Jorge' },
  { label: 'Central da Toca: Cruzeiro fecha 2026 com quase 70% de aproveitamento no Mineirão', url: 'https://www.centraldatoca.com.br/?s=aproveitamento+no+Mineir%C3%A3o' },
];

const POS_LABEL = {
  GOL: 'Goleiro', LD: 'Lateral-direito', ZAG: 'Zagueiro', LE: 'Lateral-esquerdo',
  VOL: 'Volante', MEI: 'Meia', PE: 'Ponta-esquerda', PD: 'Ponta-direita', ATA: 'Centroavante',
};
const POS_ORDER = ['GOL', 'LD', 'ZAG', 'LE', 'VOL', 'MEI', 'PE', 'PD', 'ATA'];

/* Coordenadas em % do campo (x: esquerda→direita, y: ataque no topo → defesa embaixo) */
const FORMATIONS = {
  '4-3-3': [
    ['GOL', 50, 91], ['LD', 85, 72], ['ZAG', 62, 77], ['ZAG', 38, 77], ['LE', 15, 72],
    ['VOL', 50, 60], ['MEI', 70, 46], ['MEI', 30, 46],
    ['PD', 82, 24], ['ATA', 50, 15], ['PE', 18, 24],
  ],
  '4-2-3-1': [
    ['GOL', 50, 91], ['LD', 85, 72], ['ZAG', 62, 77], ['ZAG', 38, 77], ['LE', 15, 72],
    ['VOL', 63, 59], ['VOL', 37, 59],
    ['PD', 83, 36], ['MEI', 50, 38], ['PE', 17, 36], ['ATA', 50, 15],
  ],
  '4-4-2': [
    ['GOL', 50, 91], ['LD', 85, 72], ['ZAG', 62, 77], ['ZAG', 38, 77], ['LE', 15, 72],
    ['VOL', 62, 55], ['VOL', 38, 55], ['PD', 86, 42], ['PE', 14, 42],
    ['ATA', 63, 18], ['ATA', 37, 18],
  ],
  '3-5-2': [
    ['GOL', 50, 91], ['ZAG', 74, 76], ['ZAG', 50, 79], ['ZAG', 26, 76],
    ['LD', 89, 50], ['VOL', 50, 60], ['MEI', 68, 43], ['MEI', 32, 43], ['LE', 11, 50],
    ['ATA', 63, 18], ['ATA', 37, 18],
  ],
};

/* ================= Sistema de atributos e funções =================
   Todo jogador tem 6 atributos e uma função. A nota (OVR) de cada posição
   sai dos atributos com os pesos abaixo, então a mesma regra vale para todos.
   As notas são estimativas editoriais do jogo, não dados oficiais. */
const ATTR = {
  linha: ['Velocidade', 'Finalização', 'Passe', 'Drible', 'Defesa', 'Físico'],
  gol: ['Reflexo', 'Posicionamento', 'Manejo', 'Jogo com os pés', 'Saída do gol', 'Físico'],
};
const ATTR_SHORT = { linha: ['VEL', 'FIN', 'PAS', 'DRI', 'DEF', 'FIS'], gol: ['REF', 'POS', 'MAN', 'PÉS', 'SAÍ', 'FIS'] };
const POS_W = {
  GOL: [0.30, 0.25, 0.20, 0.10, 0.10, 0.05],
  ZAG: [0.10, 0, 0.15, 0, 0.50, 0.25],
  LD: [0.25, 0, 0.25, 0.10, 0.30, 0.10],
  LE: [0.25, 0, 0.25, 0.10, 0.30, 0.10],
  VOL: [0.05, 0, 0.30, 0.10, 0.35, 0.20],
  MEI: [0.10, 0.20, 0.35, 0.25, 0.05, 0.05],
  PE: [0.30, 0.20, 0.15, 0.30, 0, 0.05],
  PD: [0.30, 0.20, 0.15, 0.30, 0, 0.05],
  ATA: [0.15, 0.45, 0.10, 0.10, 0, 0.20],
};

/* Funções: perfil de atributos (desvio em relação à base), efeito em cada setor,
   peso em gols e assistências, e com qual estilo ou pressão a função combina. */
const ROLES = {
  'gk-classico': { nome: 'Goleiro de reflexo', grupo: 'GOL', desc: 'Fica no gol e decide com defesas difíceis.', shape: [3, 2, 1, -8, 0, -2], mod: { def: 2 }, af: 'defensivo' },
  'gk-libero': { nome: 'Goleiro líbero', grupo: 'GOL', desc: 'Joga adiantado e participa da saída de bola.', shape: [0, 0, -1, 6, 4, -2], mod: { def: 0.5, mid: 1 }, af: 'alta' },
  'zag-combate': { nome: 'Zagueiro de combate', grupo: 'ZAG', desc: 'Ganha duelos, cabeceia e protege a área.', shape: [-12, -35, -14, -20, 8, 8], mod: { def: 2, mid: -1 }, af: 'defensivo' },
  'zag-construtor': { nome: 'Zagueiro construtor', grupo: 'ZAG', desc: 'Sai jogando e quebra linhas com passes.', shape: [-10, -35, -4, -14, 6, 2], mod: { def: 0.5, mid: 1.5 }, af: 'equilibrado' },
  'lat-defensivo': { nome: 'Lateral defensivo', grupo: 'LAT', desc: 'Prioriza a marcação e apoia com cautela.', shape: [2, -30, -6, -8, 4, 2], mod: { def: 2, atk: -1 }, af: 'defensivo', ast: 0.9 },
  'lat-apoiador': { nome: 'Lateral apoiador', grupo: 'LAT', desc: 'Sobe pelo corredor e cruza para a área.', shape: [5, -24, 0, -2, -2, 0], mod: { def: -1, mid: 0.5, atk: 1.5 }, af: 'ofensivo', ast: 1.3 },
  ala: { nome: 'Ala', grupo: 'LAT', desc: 'Faz o corredor inteiro, quase um ponta. Rende mais no 3-5-2.', shape: [8, -18, 0, 2, -6, 0], mod: { def: -2, atk: 2.5 }, af: 'ofensivo', ast: 1.35 },
  'vol-contencao': { nome: 'Volante de contenção', grupo: 'VOL', desc: 'Protege a zaga e corta as linhas de passe.', shape: [-8, -28, -4, -10, 6, 6], mod: { def: 2.5, mid: -0.5, atk: -1 }, af: 'defensivo', gol: 0.6 },
  'vol-construtor': { nome: 'Primeiro volante construtor', grupo: 'VOL', desc: 'Organiza o jogo desde trás.', shape: [-8, -20, 6, -4, 2, 0], mod: { mid: 2 }, af: 'equilibrado', ast: 1.2 },
  'vol-box': { nome: 'Volante box-to-box', grupo: 'VOL', desc: 'Marca e chega à área adversária.', shape: [-2, -14, 2, -2, 2, 4], mod: { def: -0.5, mid: 1, atk: 1 }, af: 'alta', gol: 1.3 },
  'mei-armador': { nome: 'Meia armador', grupo: 'MEI', desc: 'Dita o ritmo e dá o último passe.', shape: [-4, -4, 8, 4, -30, -10], mod: { mid: 2, atk: 0.5 }, af: 'equilibrado', ast: 1.5, gol: 0.85 },
  'mei-atacante': { nome: 'Meia-atacante', grupo: 'MEI', desc: 'Joga perto do gol e finaliza muito.', shape: [0, 4, 2, 4, -34, -8], mod: { mid: -0.5, atk: 2 }, af: 'ofensivo', gol: 1.3 },
  'mei-coringa': { nome: 'Meia coringa', grupo: 'MEI', desc: 'Cobre o campo todo, ajuda a marcar e a criar.', shape: [-2, -6, 5, 2, -12, 0], mod: { def: 1, mid: 1 }, af: 'alta', ast: 1.2 },
  'pon-driblador': { nome: 'Ponta driblador', grupo: 'PON', desc: 'Parte para cima no um contra um.', shape: [4, -4, -4, 6, -40, -14], mod: { mid: 0.5, atk: 1.5 }, af: 'ofensivo', ast: 1.2 },
  'pon-invertido': { nome: 'Ponta invertido', grupo: 'PON', desc: 'Corta para dentro e chuta com a perna boa.', shape: [2, 4, -4, 3, -40, -10], mod: { atk: 2 }, af: 'ofensivo', gol: 1.25 },
  'pon-velocista': { nome: 'Ponta velocista', grupo: 'PON', desc: 'Ataca o espaço nas costas da defesa. Ótimo no contra-ataque.', shape: [8, -4, -6, 2, -40, -12], mod: { atk: 1.5 }, af: 'baixa', ast: 1.1 },
  'ata-finalizador': { nome: 'Centroavante finalizador', grupo: 'ATA', desc: 'Vive na área e transforma chance em gol.', shape: [0, 6, -10, -4, -45, 2], mod: { atk: 2 }, af: 'equilibrado', gol: 1.35 },
  'ata-pivo': { nome: 'Pivô', grupo: 'ATA', desc: 'Segura a bola de costas e faz o time subir.', shape: [-8, 4, -8, -8, -40, 10], mod: { mid: 1, atk: 1 }, af: 'defensivo', ast: 1.3, gol: 1.05 },
  'ata-movel': { nome: 'Atacante móvel', grupo: 'ATA', desc: 'Sai da área, pressiona a saída e abre espaço.', shape: [4, 2, -4, 2, -42, -4], mod: { def: 0.5, mid: 0.5, atk: 1 }, af: 'alta', ast: 1.2, gol: 0.95 },
};
const OPPOSITE = { ofensivo: 'defensivo', defensivo: 'ofensivo', alta: 'baixa', baixa: 'alta' };
const AF_LABEL = { ofensivo: 'estilo ofensivo', defensivo: 'estilo defensivo', equilibrado: 'estilo equilibrado', alta: 'pressão alta', baixa: 'pressão baixa' };

/* Fotos: Central da Toca (Cruzeiro Manager e matérias). Escudos: ESPN. Uso pessoal. */
const FOTO_CT = 'https://cdn.centraldatoca.com.br/media/cadastro/atletas/';

/* Elenco em 14/12/2026, segundo o Central da Toca. Campos:
   id, nome, num, pos, alt, função, nota-alvo, foto, nota de notícia, extras */
const SQUAD_DEF = [
  ['otavio', 'Otávio', 81, 'GOL', [], 'gk-libero', 79, '35-7d1654b5.png', 'Revelação do Brasileirão 2026 na Bola de Prata e convocado para a Seleção.'],
  ['cassio', 'Cássio', 1, 'GOL', [], 'gk-classico', 76, '24-2ca65057.png', 'Contrato até maio de 2027. Voltou em dezembro após oito meses fora por cirurgia no joelho.', { contrato: 'maio/2027', saiNaRodada: 15 }],
  ['leoaragao', 'Léo Aragão', 41, 'GOL', [], 'gk-classico', 67, '216-c7a9585a.png', ''],
  ['lamounier', 'Vitor Lamounier', 51, 'GOL', [], 'gk-classico', 64, '76-e8a873d3.png', 'Terceiro goleiro nos jogos finais de 2026.'],
  ['eraclito', 'Marcelo Eráclito', 24, 'GOL', [], 'gk-libero', 61, '124-fa3abdfb.png', ''],
  ['william', 'William', 12, 'LD', ['LE'], 'lat-apoiador', 77, '36-322c7b4c.png', 'Renovou por mais um ano, até dezembro de 2027, com redução salarial. Está à disposição para 2027.'],
  ['kaua', 'Kauã Moraes', 2, 'LD', [], 'lat-apoiador', 71, '47-e0d76335.png', 'Quer se firmar em 2027 depois da saída de Fagner.', { tw: [6, 0, 0, 2, -2, 0] }],
  ['rojas', 'Gabriel Rojas', 27, 'LE', [], 'lat-apoiador', 75, '72-b3417b05.png', 'Comprado do Racing em junho de 2026. Terminou o ano em alta, com gol sobre o Inter.'],
  ['jonathan', 'Jonathan Jesus', 34, 'ZAG', [], 'zag-combate', 80, '27-7eee2a38.png', 'Titular absoluto em 2026 e convocado para a Seleção. Pode atrair clubes europeus.'],
  ['fabricio', 'Fabrício Bruno', 15, 'ZAG', [], 'zag-combate', 77, '26-a1176887.png', 'Ele mesmo admitiu temporada abaixo do esperado em 2026.'],
  ['villalba', 'Lucas Villalba', 25, 'ZAG', ['LE'], 'zag-construtor', 76, '48-576bd0ba.png', 'Renovação até o fim de 2028 acertada. Joga na zaga e na lateral esquerda.'],
  ['joaomarcelo', 'João Marcelo', 43, 'ZAG', [], 'zag-construtor', 74, '38-ec9ba0bf.png', 'Operou o joelho em novembro e começa 2027 em recuperação.', { lesao: 12 }],
  ['romero', 'Lucas Romero', 29, 'VOL', ['LD'], 'vol-box', 79, '29-c06025d1.png', 'Volante que também joga na lateral direita. Contrato até dezembro de 2027.'],
  ['zelucas', 'Zé Lucas', 5, 'VOL', [], 'vol-construtor', 76, '77-83a37b42.png', 'Chegou do Sport em julho e virou titular com Artur Jorge.'],
  ['mhenrique', 'Matheus Henrique', 7, 'VOL', ['MEI'], 'vol-construtor', 76, '40-a60077e1.png', ''],
  ['lucassilva', 'Lucas Silva', 16, 'VOL', ['MEI'], 'vol-construtor', 74, '30-ad623409.png', 'Capitão do elenco. Futuro em aberto depois de uma "conversa franca" com Artur Jorge.'],
  ['peralta', 'Fabrizio Peralta', 0, 'VOL', ['MEI'], 'vol-construtor', 70, 'https://img.a.transfermarkt.technology/portrait/header/661270-1772565179.PNG', 'Voltou do Cerro Porteño em julho e trata lesão no ligamento cruzado. Contrato até junho de 2029.', { lesao: 18, valor: 0.8 }],
  ['mpereira', 'Matheus Pereira', 10, 'MEI', ['PD'], 'mei-armador', 84, '32-7fe707fa.png', 'Camisa 10 e principal criador do time.'],
  ['gerson', 'Gerson', 8, 'MEI', ['VOL'], 'mei-coringa', 82, '31-14f2fa9a.png', 'Reforço mais caro da história do clube: 27 milhões de euros pagos ao Zenit.'],
  ['fmorais', 'Felipe Morais', 38, 'MEI', ['PD', 'PE'], 'mei-atacante', 72, '78-13bc9a65.png', 'Joia da base. O clube quer dar mais minutos a ele em 2027.'],
  ['rhuan', 'Rhuan Gabriel', 40, 'MEI', [], 'mei-armador', 65, '79-a5b2a708.png', ''],
  ['arroyo', 'Keny Arroyo', 99, 'PD', ['PE', 'MEI'], 'pon-driblador', 77, '46-039bdccf.png', 'Está nos planos, mas o clube ouve proposta alta. Recuperado, está liberado para jogar.', { tw: [4, 0, 0, 3, 0, -2] }],
  ['pec', 'Gabriel Pec', 77, 'PD', ['PE'], 'pon-velocista', 78, '479-bf251c3c.png', 'Recuperado da fratura na tíbia sofrida em julho, está liberado e à disposição para 2027.'],
  ['sinisterra', 'Luis Sinisterra', 17, 'PE', ['PD'], 'pon-invertido', 77, '74-df0d20f0.png', 'Em recuperação de cirurgia, fazendo trabalhos com bola na Europa.', { lesao: 6 }],
  ['wesley', 'Wesley', 20, 'PE', ['PD'], 'pon-driblador', 74, '125-2e714383.png', 'Emprestado pelo Al-Nassr até junho de 2027. Fez gols nos dois últimos jogos fora e em casa.', { emprestimo: 'junho/2027', saiNaRodada: 18, compra: 30 }],
  ['wanderson', 'Wanderson', 94, 'PE', ['PD'], 'pon-velocista', 72, '34-4d87fa3e.png', 'Negociável: o clube quer enxugar o ataque e reduzir a folha.'],
  ['marquinhos', 'Marquinhos', 11, 'PD', ['PE'], 'pon-driblador', 71, '75-bfd6c46d.png', 'Negociável. Entrou em campo só sete vezes em 2026.'],
  ['joaocosta', 'João Costa', 67, 'PD', ['PE'], 'pon-velocista', 69, '126-bd2438a2.png', 'Emprestado pelo Al-Ettifaq até junho de 2027.', { emprestimo: 'junho/2027', saiNaRodada: 18, compra: 12 }],
  ['kenji', 'Kaique Kenji', 70, 'PD', ['PE'], 'pon-driblador', 66, '44-7effeaa7.png', 'Jovem da base.'],
  ['kaiojorge', 'Kaio Jorge', 19, 'ATA', [], 'ata-finalizador', 84, '33-a776a992.png', 'Artilheiro com 26 gols em 2026. O presidente só vende com proposta "fora do normal".'],
  ['neiser', 'Néiser Villarreal', 22, 'ATA', [], 'ata-movel', 71, '43-43e58cdf.png', 'Quatro gols em 28 jogos na primeira temporada. Rápido e jovem.', { tw: [6, -2, 0, 0, 0, 0] }],
  ['lucho', 'Lucho Rodríguez', 97, 'ATA', ['PE'], 'ata-movel', 70, '127-6cf8f908.png', 'Emprestado pelo Neom até junho de 2027.', { emprestimo: 'junho/2027', saiNaRodada: 18, compra: 15 }],
  ['rayan', 'Rayan Lelis', 57, 'ATA', [], 'ata-finalizador', 63, '80-98002db5.png', 'Jovem da base.'],
];

/* Mercado: alvos do noticiário, fim de empréstimos, base e atletas emprestados.
   tipo: alvo | renovar | base | retorno. Preços em R$ milhões, estimativas do jogo. */
const MARKET_DEF = [
  ['vitinho', 'Vitinho', 0, 'LD', [], 'lat-apoiador', 79, '5-a447568d.png', 'Cria da Toca e campeão com Artur Jorge em 2024. O Cruzeiro tem interesse; o Botafogo caiu e o salário é alto.', { tipo: 'alvo', clube: 'Botafogo', preco: 28, interesse: 0.85 }],
  ['lorenzo', 'Lorenzo', 0, 'LE', [], 'lat-apoiador', 72, '', 'Lateral de 19 anos da Seleção Sub-20. O Cuiabá recusou US$ 2 milhões.', { tipo: 'alvo', clube: 'Cuiabá', preco: 20, interesse: 0.75, tw: [6, 0, 0, 0, -2, 2] }],
  ['capixaba', 'Juninho Capixaba', 0, 'LE', [], 'lat-apoiador', 76, '145-04dd97db.png', 'Um dos reforços mais pedidos pela torcida no Cruzeiro Manager.', { tipo: 'alvo', clube: 'Red Bull Bragantino', preco: 14, interesse: 0.8 }],
  ['bidu', 'Matheus Bidu', 0, 'LE', [], 'lat-defensivo', 74, '', 'Pedido por 19% da torcida no Cruzeiro Manager.', { tipo: 'alvo', clube: 'Corinthians', preco: 11, interesse: 0.75 }],
  ['palacios', 'Tomás Palacios', 0, 'ZAG', [], 'zag-construtor', 76, '', 'Pedido da torcida para a zaga, o setor prioritário do clube para 2027.', { tipo: 'alvo', clube: 'Clube não informado', preco: 22, interesse: 0.65 }],
  ['igorjulio', 'Igor Júlio', 0, 'ZAG', [], 'zag-combate', 77, '', 'Pedido da torcida para a zaga, o setor prioritário do clube para 2027.', { tipo: 'alvo', clube: 'Clube não informado', preco: 25, interesse: 0.6 }],
  ['montoro', 'Álvaro Montoro', 0, 'MEI', ['PD'], 'mei-armador', 79, '9-0798441f.png', 'Segundo reforço mais pedido pela torcida. O clube diz que o meio não é prioridade.', { tipo: 'alvo', clube: 'Botafogo', preco: 55, interesse: 0.6 }],
  ['lucasbarbosa', 'Lucas Barbosa', 0, 'PD', ['ATA', 'PE'], 'pon-invertido', 77, '', 'Disse que fica feliz com o interesse do Cruzeiro. Já foi elogiado por Artur Jorge.', { tipo: 'alvo', clube: 'Red Bull Bragantino', preco: 30, interesse: 0.7 }],
  ['brian', 'Brian Rodríguez', 0, 'PE', ['PD'], 'pon-driblador', 79, '', 'O mais pedido pela torcida no Cruzeiro Manager (25%).', { tipo: 'alvo', clube: 'América-MEX', preco: 42, interesse: 0.55 }],
  ['brunorodrigues', 'Bruno Rodrigues', 9, 'ATA', ['PE'], 'ata-pivo', 75, '73-7fbfc333.png', 'O empréstimo acabou. Artur Jorge aprova a permanência, que depende de acordo salarial com o Palmeiras.', { tipo: 'renovar', clube: 'Palmeiras', preco: 4, interesse: 0.9 }],
  ['vina', 'Matías Viña', 6, 'LE', [], 'lat-defensivo', 74, '503-78188a8c.png', 'Fim do empréstimo. Tendência de voltar ao Flamengo, porque o Cruzeiro teria de pagar todo o salário.', { tipo: 'renovar', clube: 'Flamengo', preco: 9, interesse: 0.7 }],
  ['pape', 'Eduardo Pape', 0, 'MEI', ['VOL'], 'mei-coringa', 66, 'https://static.centraldatoca.com/2026/10/EduardoPapeVolanteCruzeiroTocaI-324x400.jpg', 'Joia de 17 anos, jogou a Copa do Mundo Sub-17. Se apresenta ao elenco principal no dia 27.', { tipo: 'base', clube: 'Base do Cruzeiro', preco: 0 }],
  ['gabigol', 'Gabigol', 9, 'ATA', [], 'ata-finalizador', 78, '1990-bdf103b3.png', 'Emprestado ao Santos até dezembro, com contrato com o Cruzeiro até 2028. O Santos quer ficar com ele e o Cruzeiro pede compensação.', { tipo: 'retorno', clube: 'Santos', preco: 0, venda: { clube: 'Santos', valor: 12 } }],
  ['rodriguinho', 'Rodriguinho', 0, 'MEI', [], 'mei-atacante', 70, '2326-7e60f2a3.png', 'Volta do Fortaleza depois de 44 jogos e do acesso. Contrato até o fim de 2027.', { tipo: 'retorno', clube: 'Fortaleza', preco: 0 }],
  ['walace', 'Walace', 0, 'VOL', [], 'vol-contencao', 74, '187-39afa408.png', 'Emprestado ao Vitória em 2026.', { tipo: 'retorno', clube: 'Vitória', preco: 0 }],
  ['rhikman', 'Murilo Rhikman', 0, 'VOL', ['MEI'], 'vol-construtor', 67, '268-1200d4f3.png', 'Foi para o Sport no negócio de Zé Lucas.', { tipo: 'retorno', clube: 'Sport', preco: 0 }],
  ['japa', 'Japa', 0, 'VOL', [], 'vol-contencao', 69, '42-325929a0.png', 'Emprestado ao Mirassol.', { tipo: 'retorno', clube: 'Mirassol', preco: 0 }],
  ['mcunha', 'Matheus Cunha', 0, 'GOL', [], 'gk-classico', 72, '140-9a5c5c0f.png', 'Perdeu a vaga para Otávio e foi emprestado ao Inter até junho de 2027. Passou por artroscopia.', { tipo: 'cedido', volta: 18, ate: 'junho/2027', clube: 'Internacional', preco: 0 }],
  ['lautaro', 'Lautaro Díaz', 0, 'ATA', [], 'ata-movel', 72, '3626-96b48f9f.png', 'Emprestado ao Racing até junho de 2027.', { tipo: 'cedido', volta: 18, ate: 'junho/2027', clube: 'Racing', preco: 0 }],
  ['chico', 'Chico da Costa', 0, 'ATA', [], 'ata-pivo', 68, '45-c40a6a30.png', 'Volta do Fortaleza, mas não deve ser aproveitado pela comissão técnica.', { tipo: 'retorno', clube: 'Fortaleza', preco: 0 }],
  ['kaiki', 'Kaiki', 0, 'LE', [], 'lat-apoiador', 77, 'https://img.a.transfermarkt.technology/portrait/header/879217-1678847563.jpg', 'Emprestado ao Como, da Itália, até junho de 2027. Tem 15 jogos e uma assistência na Serie A. Valor de mercado de € 14 mi.', { tipo: 'cedido', volta: 18, ate: 'junho/2027', clube: 'Como', preco: 0, valor: 14 }],
  ['tevis', 'Tevis', 0, 'PE', ['PD'], 'pon-driblador', 66, 'https://img.a.transfermarkt.technology/portrait/header/1220061-1774737189.JPG', 'Emprestado ao Yokohama F. Marinos, do Japão, até junho de 2027.', { tipo: 'cedido', volta: 18, ate: 'junho/2027', clube: 'Yokohama F. Marinos', preco: 0, valor: 0.8 }],
  ['brunoalves', 'Bruno Alves', 0, 'ZAG', [], 'zag-combate', 64, 'https://img.a.transfermarkt.technology/portrait/header/1083247-1758974895.png', 'Zagueiro de 21 anos emprestado ao Norwich, da Inglaterra, até junho de 2027.', { tipo: 'cedido', volta: 18, ate: 'junho/2027', clube: 'Norwich City', preco: 0, valor: 0.25 }],
  ['guimeira', 'Gui Meira', 0, 'MEI', [], 'mei-atacante', 63, 'https://img.a.transfermarkt.technology/portrait/header/1083238-1766503609.jpg', 'Meia de 21 anos emprestado ao Feirense, de Portugal, até junho de 2027.', { tipo: 'cedido', volta: 18, ate: 'junho/2027', clube: 'Feirense', preco: 0, valor: 0.225 }],
];

/* Propostas que podem chegar por jogadores do elenco (simuladas, inspiradas no noticiário) */
const OFFER_DEF = [
  { pid: 'wanderson', clube: 'Clube da Série A', min: 6, max: 9, p: 0.85 },
  { pid: 'marquinhos', clube: 'Clube da Série A', min: 4, max: 6, p: 0.75 },
  { pid: 'kaiojorge', clube: 'Clube da Europa', min: 110, max: 150, p: 0.45 },
  { pid: 'otavio', clube: 'Clube da Europa', min: 55, max: 75, p: 0.35 },
  { pid: 'jonathan', clube: 'Clube da Europa', min: 60, max: 80, p: 0.35 },
  { pid: 'arroyo', clube: 'Clube da Europa', min: 50, max: 70, p: 0.3 },
  { pid: 'lucassilva', clube: 'Clube da Série A', min: 3, max: 5, p: 0.35 },
];
const BUDGET0 = 45; // R$ milhões para reforços (valor do jogo)
const SQUAD_MAX = 36;
const FREE_NUMS = [3, 4, 13, 14, 18, 21, 23, 26, 28, 30, 31, 32, 33, 35, 36, 37, 39, 44, 45, 66, 88];

const CLUB_CREST = {
  Botafogo: 6086, Corinthians: 874, 'Red Bull Bragantino': 6079, 'Cuiabá': 17313, Palmeiras: 2029, Flamengo: 819,
  Santos: 2674, Internacional: 1936, Fortaleza: 6272, 'Vitória': 3457, Mirassol: 9169, Sport: 7635,
};

/* Monta atributos a partir da função e da nota-alvo */
function buildPlayer(row) {
  const [id, nome, num, pos, alt, funcao, alvo, foto, nota, extra = {}] = row;
  const role = ROLES[funcao]; const w = POS_W[pos]; const tw = extra.tw || [0, 0, 0, 0, 0, 0];
  const off = role.shape.map((v, i) => v + tw[i]);
  const base = alvo - off.reduce((s, v, i) => s + v * w[i], 0);
  const attrs = off.map((v) => Math.round(Math.max(22, Math.min(96, base + v))));
  return {
    id, nome, num, pos, alt, funcao, attrs, nota,
    foto: !foto ? '' : foto.startsWith('http') ? foto : FOTO_CT + foto,
    ...extra,
  };
}
const SQUAD0 = SQUAD_DEF.map(buildPlayer);
const MARKET = MARKET_DEF.map(buildPlayer);
const ALL_PLAYERS = SQUAD0.concat(MARKET);
const SQUAD0_IDS = SQUAD0.map((p) => p.id);

const SOURCES = [
  { label: 'Central da Toca: Cruzeiro busca "esvaziar ataque" para reduzir a folha (08/12)', url: 'https://www.centraldatoca.com.br/mercado/2026/12/08/cruzeiro-busca-esvaziar-ataque-para-reduzir-folha-salarial-do-elenco-entenda/' },
  { label: 'Central da Toca: por que o Cruzeiro prioriza o setor defensivo (08/12)', url: 'https://www.centraldatoca.com.br/mercado/2026/12/08/por-que-o-cruzeiro-prioriza-setor-defensivo-no-mercado-de-olho-na-temporada-2027/' },
  { label: 'Central da Toca: Cruzeiro confirma saída de Fagner (10/12)', url: 'https://www.centraldatoca.com.br/mercado/2026/12/10/cruzeiro-confirma-saida-de-lateral-e-se-despede-nas-redes/' },
  { label: 'Central da Toca: Cruzeiro anuncia renovação com William (10/12)', url: 'https://www.centraldatoca.com.br/mercado/2026/12/10/cruzeiro-anuncia-renovacao-com-lateral-direito-william/' },
  { label: 'Central da Toca: renovação de Villalba até 2028 (14/12)', url: 'https://www.centraldatoca.com.br/samuca-tv/quentes-do-dia/2026/12/14/quentes-do-dia-samuel-venancio-atualiza-informacoes-sobre-renovacao-de-villalba-com-o-cruzeiro/' },
  { label: 'Central da Toca: Santos em BH por Gabigol? (14/12)', url: 'https://www.centraldatoca.com.br/mercado/2026/12/14/santos-em-bh-por-gabigol-samuel-venancio-diz-o-que-apurou-sobre-negociacoes/' },
  { label: 'Central da Toca: os números dos reforços do Cruzeiro em 2026 (08/12)', url: 'https://www.centraldatoca.com.br/estatisticas/2026/12/08/os-numeros-dos-reforcos-do-cruzeiro-em-2026/' },
  { label: 'Central da Toca: Cuiabá recusa oferta do Cruzeiro por Lorenzo (20/11)', url: 'https://www.centraldatoca.com.br/mercado/2026/11/20/cuiaba-recusa-primeira-oferta-do-cruzeiro-pelo-lateral-esquerdo-lorenzo-veja-valores/' },
  { label: 'Central da Toca: Pedro Lourenço impõe condição para vender (03/12)', url: 'https://www.centraldatoca.com.br/mercado/2026/12/03/cruzeiro-vai-vender-jogadores-pedro-lourenco-impoe-condicao-e-revela-decisao/' },
  { label: 'Central da Toca: reforço favorito da torcida no Cruzeiro Manager (09/11)', url: 'https://www.centraldatoca.com.br/torcida/2026/11/09/jogador-de-adversario-da-serie-a-desponta-como-reforco-favorito-da-torcida-do-cruzeiro-escolha-o-seu/' },
  { label: 'Flashscore: Série A 2027 tem os 20 clubes definidos', url: 'https://www.flashscore.com.br/noticias/futebol-brasileirao-serie-a-serie-b-de-2027-tem-todos-os-20-clubes-definidos-veja-lista/KnWahiZa/' },
];

/* Escudos (ESPN) */
const CREST_IMG = {
"CRU": "https://a.espncdn.com/i/teamlogos/soccer/500/2022.png",
"FLA": "https://a.espncdn.com/i/teamlogos/soccer/500/819.png",
"PAL": "https://a.espncdn.com/i/teamlogos/soccer/500/2029.png",
"FLU": "https://a.espncdn.com/i/teamlogos/soccer/500/3445.png",
"CAM": "https://a.espncdn.com/i/teamlogos/soccer/500/7632.png",
"SAO": "https://a.espncdn.com/i/teamlogos/soccer/500/2026.png",
"BAH": "https://a.espncdn.com/i/teamlogos/soccer/500/9967.png",
"COR": "https://a.espncdn.com/i/teamlogos/soccer/500/874.png",
"GRE": "https://a.espncdn.com/i/teamlogos/soccer/500/6273.png",
"MIR": "https://a.espncdn.com/i/teamlogos/soccer/500/9169.png",
"RBB": "https://a.espncdn.com/i/teamlogos/soccer/500/6079.png",
"CAP": "https://a.espncdn.com/i/teamlogos/soccer/500/3458.png",
"VAS": "https://a.espncdn.com/i/teamlogos/soccer/500/3454.png",
"SAN": "https://a.espncdn.com/i/teamlogos/soccer/500/2674.png",
"FOR": "https://a.espncdn.com/i/teamlogos/soccer/500/6272.png",
"VIT": "https://a.espncdn.com/i/teamlogos/soccer/500/3457.png",
"CFC": "https://a.espncdn.com/i/teamlogos/soccer/500/3456.png",
"JUV": "https://a.espncdn.com/i/teamlogos/soccer/500/6270.png",
"NOV": "https://a.espncdn.com/i/teamlogos/soccer/500/18127.png",
"VNO": "https://a.espncdn.com/i/teamlogos/soccer/500/9973.png",
"AME": "https://a.espncdn.com/i/teamlogos/soccer/500/6154.png",
"ATH": "https://a.espncdn.com/i/teamlogos/soccer/500/20851.png",
"ACG": "https://a.espncdn.com/i/teamlogos/soccer/500/10357.png",
"AVA": "https://a.espncdn.com/i/teamlogos/soccer/500/9966.png",
"BOT": "https://a.espncdn.com/i/teamlogos/soccer/500/6086.png",
"BFS": "https://a.espncdn.com/i/teamlogos/soccer/500/10281.png",
"CRB": "https://a.espncdn.com/i/teamlogos/soccer/500/9970.png",
"CEA": "https://a.espncdn.com/i/teamlogos/soccer/500/9969.png",
"CHA": "https://a.espncdn.com/i/teamlogos/soccer/500/9318.png",
"CRI": "https://a.espncdn.com/i/teamlogos/soccer/500/9971.png",
"CUI": "https://a.espncdn.com/i/teamlogos/soccer/500/17313.png",
"GOI": "https://a.espncdn.com/i/teamlogos/soccer/500/3395.png",
"INT": "https://a.espncdn.com/i/teamlogos/soccer/500/1936.png",
"LON": "https://a.espncdn.com/i/teamlogos/soccer/500/17333.png",
"NAU": "https://a.espncdn.com/i/teamlogos/soccer/500/7633.png",
"OPE": "https://a.espncdn.com/i/teamlogos/soccer/500/18187.png",
"PON": "https://a.espncdn.com/i/teamlogos/soccer/500/3459.png",
"REM": "https://a.espncdn.com/i/teamlogos/soccer/500/4936.png",
"SPT": "https://a.espncdn.com/i/teamlogos/soccer/500/7635.png",
"SBE": "https://a.espncdn.com/i/teamlogos/soccer/500/11268.png"
};
