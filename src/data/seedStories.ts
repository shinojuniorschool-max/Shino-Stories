import type { Story } from '../types/story';

export const SEED_STORIES: Story[] = [
  {
    id: 'seed-sabado-papelaria',
    title: 'Um Sábado na Papelaria',
    subtitle: 'Luísa descobre cores, cadernos mágicos e amizade',
    category: 'Gibis da Luísa',
    ageRange: '5-7 anos',
    accessType: 'gratis',
    sourceType: 'demo',
    coverSceneKey: 'papelaria',
    pageCount: 3,
    isFeatured: true,
    createdAt: '2026-01-10T10:00:00.000Z',
    demoPages: [
      {
        pageNumber: 1,
        sceneKey: 'papelaria-1',
        caption: 'Sábado de sol! Luísa entra na Papelaria Arco-Íris com seu cofrinho amarelo.',
        dialogue: [
          { speaker: 'Luísa', text: 'Uau, mamãe! Olha quantos lápis coloridos e cadernos de estrelinhas!' },
          { speaker: 'Mamãe', text: 'Você pode escolher um caderno especial para desenhar suas novas histórias!' },
        ],
        highlightTip: 'Dica da Shino: Contar os lápis em voz alta deixa a brincadeira ainda mais divertida!',
      },
      {
        pageNumber: 2,
        sceneKey: 'papelaria-2',
        caption: 'No corredor dos adesivos, Luísa encontra seu amigo Pedro procurando uma borracha de foguete.',
        dialogue: [
          { speaker: 'Pedro', text: 'Oi, Luísa! Eu não acho a borracha azul...' },
          { speaker: 'Luísa', text: 'Achei! Ela estava bem aqui do lado das canetinhas brilhantes!' },
        ],
        highlightTip: 'Ajudar um amigo transforma um sábado comum em uma grande aventura.',
      },
      {
        pageNumber: 3,
        sceneKey: 'papelaria-3',
        caption: 'Em casa, Luísa abre o caderno novo e desenha o primeiro gibi para mostrar na Shino School!',
        dialogue: [
          { speaker: 'Luísa', text: 'Esse caderno vai guardar todas as histórias mais legais do mundo!' },
          { speaker: 'Narrador', text: 'Fim desta história — continue explorando a estante Shino Stories!' },
        ],
        highlightTip: 'Que tal desenhar a capa do seu próprio gibi hoje?',
      },
    ],
  },
  {
    id: 'seed-japao-abraco',
    title: 'Do Japão para o Nosso Abraço!',
    subtitle: 'Uma carta dobrada em origami atravessa o oceano',
    category: 'Gibis da Luísa',
    ageRange: '5-7 anos',
    accessType: 'exclusivo',
    sourceType: 'demo',
    coverSceneKey: 'japao',
    pageCount: 3,
    createdAt: '2026-01-12T10:00:00.000Z',
    demoPages: [
      {
        pageNumber: 1,
        sceneKey: 'japao-1',
        caption: 'Sob as flores de cerejeira perto do Monte Fuji, a vovó dobra um passarinho tsuru com muito carinho.',
        dialogue: [
          { speaker: 'Vovó Yumi', text: 'Cada dobrinha deste origami leva um abraço gigante até o Brasil!' },
          { speaker: 'Narrador', text: 'O envelope azul ganhou selos brilhantes e voou de avião pelas nuvens.' },
        ],
        highlightTip: 'Você sabia? Tsuru é o pássaro de papel japonês que simboliza saúde e felicidade!',
      },
      {
        pageNumber: 2,
        sceneKey: 'japao-2',
        caption: 'O avião cruza oceanos estrelados enquanto Luísa olha o mapa-múndi no quarto.',
        dialogue: [
          { speaker: 'Luísa', text: 'Papai, o Japão fica do outro lado do planeta! Como o abraço chega tão rápido?' },
          { speaker: 'Papai', text: 'Porque o amor da família não tem distância, filha!' },
        ],
        highlightTip: 'No Japão dizemos "Arigatô!" para dizer "Muito obrigado!"',
      },
      {
        pageNumber: 3,
        sceneKey: 'japao-3',
        caption: 'A campainha toca! Luísa abre a caixinha com o origami dourado e sorri de orelha a orelha.',
        dialogue: [
          { speaker: 'Luísa', text: 'Chegou! Eu senti o abraço da vovó bem aqui no coração!' },
          { speaker: 'Narrador', text: 'E assim o tsuru virou o guardião da estante da Luísa. Fim!' },
        ],
        highlightTip: 'Tente dobrar um barquinho ou aviãozinho de papel para alguém especial!',
      },
    ],
  },
  {
    id: 'seed-proximo-encontro',
    title: 'Até o Próximo Encontro!',
    subtitle: 'Uma despedida cheia de luz e novas promessas de amizade',
    category: 'Gibis da Luísa',
    ageRange: '8-10 anos',
    accessType: 'exclusivo',
    sourceType: 'demo',
    coverSceneKey: 'encontro',
    pageCount: 3,
    createdAt: '2026-01-15T10:00:00.000Z',
    demoPages: [
      {
        pageNumber: 1,
        sceneKey: 'encontro-1',
        caption: 'Fim das férias no parque das lanternas. A turma da Luísa se reúne no banco preferido.',
        dialogue: [
          { speaker: 'Bia', text: 'Vou sentir tanta saudade das nossas tardes lendo gibis!' },
          { speaker: 'Luísa', text: 'A gente não está dizendo adeus... só "até o próximo encontro"!' },
        ],
        highlightTip: 'Amigos verdadeiros continuam perto mesmo quando moram em cidades diferentes.',
      },
      {
        pageNumber: 2,
        sceneKey: 'encontro-2',
        caption: 'Cada criança amarra uma pulseirinha amarela e azul para lembrar dos momentos felizes.',
        dialogue: [
          { speaker: 'Lucas', text: 'Quando eu olhar para o céu estrelado, vou lembrar do nosso piquenique!' },
          { speaker: 'Luísa', text: 'E vamos trocar cartinhas toda semana!' },
        ],
        highlightTip: 'Escrever um bilhete de gratidão aquece o coração de quem recebe.',
      },
      {
        pageNumber: 3,
        sceneKey: 'encontro-3',
        caption: 'As lanterninhas sobem suaves na noite azul-marinho iluminando o sorriso de toda a turma.',
        dialogue: [
          { speaker: 'Todos', text: 'Até o próximo encontro, amigos!' },
          { speaker: 'Narrador', text: 'Novas aventuras sempre começam quando o coração guarda boas lembranças. Fim!' },
        ],
        highlightTip: 'Compartilhe esta história com seu melhor amigo!',
      },
    ],
  },
  {
    id: 'seed-professora-legal',
    title: 'A Professora Mais Legal do Mundo!',
    subtitle: 'Aprendendo inglês brincando com músicas e mágica',
    category: 'Inglês',
    ageRange: '5-7 anos',
    accessType: 'exclusivo',
    sourceType: 'demo',
    coverSceneKey: 'professora',
    pageCount: 3,
    createdAt: '2026-01-18T10:00:00.000Z',
    demoPages: [
      {
        pageNumber: 1,
        sceneKey: 'professora-1',
        caption: 'Na sala colorida da Shino School, a Teacher Ana abre uma maleta cheia de cartões brilhantes.',
        dialogue: [
          { speaker: 'Teacher Ana', text: 'Good morning, explorers! Hoje vamos aprender palavras mágicas em inglês!' },
          { speaker: 'Turma', text: 'Good morning, Teacher! Yellow, Blue, Red!' },
        ],
        highlightTip: 'Vocabulário: "Good morning" = Bom dia! "Yellow" = Amarelo!',
      },
      {
        pageNumber: 2,
        sceneKey: 'professora-2',
        caption: 'A cada palavra acertada, uma estrelinha dourada acende no quadro-negro!',
        dialogue: [
          { speaker: 'Luísa', text: 'Apple! Book! Happy! Olha, Teacher, já temos cinco estrelas!' },
          { speaker: 'Teacher Ana', text: 'Amazing job! Aprender inglês é como ganhar superpoderes!' },
        ],
        highlightTip: 'Vocabulário: "Book" = Livro • "Happy" = Feliz • "Amazing" = Incrível!',
      },
      {
        pageNumber: 3,
        sceneKey: 'professora-3',
        caption: 'No final da aula, todos cantam juntos e dão um abraço coletivo na professora mais legal do mundo.',
        dialogue: [
          { speaker: 'Turma', text: 'Thank you, Teacher Ana! See you next class!' },
          { speaker: 'Teacher Ana', text: 'You are superstars! Improve your life every day!' },
        ],
        highlightTip: 'Pratique em casa dizendo "Thank you!" quando alguém ajudar você!',
      },
    ],
  },
];
