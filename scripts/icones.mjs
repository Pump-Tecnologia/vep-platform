// Gera src/components/icones.ts só com os ícones usados (Phosphor, licença MIT).
// Pra trocar ou acrescentar um ícone: mude o mapa e rode `node scripts/icones.mjs`.
import { readFileSync, writeFileSync } from "node:fs";

const ICONES = {
  // espaços
  igreja: "church", evento: "tent", eventos: "calendar-star", celulas: "graph", escola: "book-open-text", ministerios: "hands-praying",
  loja: "bag", pessoas: "users-three", financeiro: "wallet", config: "sliders-horizontal", inicio: "house-simple", perfil: "user-circle", escala: "calendar-check",
  // ações
  mais: "plus", menos: "minus", salvar: "check", confirmar: "check-circle", fechar: "x", remover: "trash", retirar: "user-minus", editar: "pencil-simple", buscar: "magnifying-glass",
  filtrar: "funnel", voltar: "arrow-left", ir: "arrow-right", enviar: "paper-plane-tilt", publicar: "megaphone-simple", automatico: "magic-wand", atualizar: "arrows-clockwise",
  trocar: "arrows-left-right", baixar: "download-simple", abrir: "arrow-square-out", cancelar: "prohibit", reembolsar: "arrow-u-up-left", cobrar: "invoice", receber: "hand-coins",
  sair: "sign-out", compartilhar: "share-network", sino: "bell-ringing", login: "key", telefone: "phone-call", link: "link-simple", camera: "qr-code", entregar: "package", ligar: "eye", desligar: "eye-slash", todos: "checks", local: "map-pin", whatsapp: "whatsapp-logo", texto: "file-text", video: "play", boleto: "barcode", maquininha: "contactless-payment", carrinho: "shopping-cart", copiar: "copy", entrar: "arrow-right",
  // seções
  lista: "list-bullets", balcao: "storefront", quartos: "bed", importar: "file-arrow-up", redes: "tree-structure", lideres: "plant", consolidacao: "handshake", estudos: "book-bookmark",
  musicas: "music-notes", membros: "users", agenda: "calendar-blank", produtos: "t-shirt", caixa: "cash-register", acessos: "key", perfis: "identification-badge", igrejas: "church", lembretes: "bell",
  onibus: "bus", ingresso: "ticket", app: "device-mobile", painel: "squares-four", alerta: "warning", feito: "seal-check", senha: "password", seta: "caret-down", dinheiro: "money", cartao: "credit-card", pix: "qr-code", disponibilidade: "calendar-x",
  // app do membro
  mais_opcoes: "dots-nine", mural: "megaphone-simple", cuidado: "heart", oracao: "hands-praying", batismo: "drop", visita: "house-line", servir: "hand-heart", contribuir: "hand-coins", familia: "users-four",
  relogio: "clock", semsinal: "wifi-slash", assistir: "youtube-logo", instagram: "instagram-logo", livro: "book", acessorio: "coffee", sacola: "bag", crianca: "baby", conferir: "user-check",
  central: "gauge", programacao: "clock", comunicados: "megaphone", logistica: "bus", refeicao: "fork-knife", tarefas: "list-checks", equipe: "users-four", arquivo: "paperclip", imprimir: "printer",
  subir: "arrow-up-right", repetir: "repeat", lider: "crown-simple", auxiliar: "star-half", caixaVazia: "square", caixaFeita: "check-square", informacoes: "info", equipeSo: "lock-simple", mochila: "backpack", regra: "scroll", conversa: "chat-circle", barraca: "tent", agora: "broadcast", violao: "guitar", ramo: "git-branch", bolo: "cake", prova: "exam", roupa: "t-shirt", pessoaMais: "user-plus", mapa: "map-trifold", teclado: "piano-keys", som: "speaker-high", projecao: "projector-screen", carro: "car", aceno: "hand-waving", filmar: "video-camera", imagem: "image",
  documento: "identification-card", lanterna: "flashlight", agua: "drop", remedio: "pill", sol: "sun", toalha: "towel",
  // desenhos dos eventos (src/lib/evento-visual.ts)
  fogo: "flame", pomba: "bird", montanha: "mountains", microfone: "microphone-stage", coracao: "heart", flor: "flower-lotus", criancas: "balloon", cruz: "cross", estrela: "star",
};

const caminho = (nome, peso) => {
  const svg = readFileSync(new URL(`../node_modules/@phosphor-icons/core/assets/${peso}/${nome}${peso === "regular" ? "" : `-${peso}`}.svg`, import.meta.url), "utf8");
  return [...svg.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]).join("");
};
const linhas = Object.entries(ICONES).map(([k, n]) => `  ${k}: [${JSON.stringify(caminho(n, "regular"))}, ${JSON.stringify(caminho(n, "fill"))}],`);
writeFileSync(new URL("../src/components/icones.ts", import.meta.url), `// Gerado por scripts/icones.mjs. Não editar à mão.\n// Ícones Phosphor (MIT). [traço, cheio]\nexport const ICONES = {\n${linhas.join("\n")}\n} as const;\n`);
