# Casamento Gabrielly & Gabriel

Site interativo de convite de casamento de **Gabrielly & Gabriel**, desenvolvido com foco em experiência **mobile-first**, tipografia acessível, identidade visual editorial (ivory, champanhe, dourado metálico e rosewater) e hospedagem gratuita no **GitHub Pages**.

- **Data do Evento:** Sábado, 17 de Abril de 2027, às 18h
- **Local:** Estr. do Gopiúva, 741 - Parque Jandaia, Carapicuíba - SP
- **Site Oficial (GitHub Pages):** https://gabrielsoaresevt.github.io/casamento-gabrielly-e-gabriel/

---

## Estrutura do Projeto

```text
casamento-gabrielly-e-gabriel/
├── index.html                  # Página principal (HTML semântico, Tailwind CSS, Google Fonts, Lucide Icons e Open Graph)
├── css/
│   └── style.css               # Variáveis da identidade visual, efeitos de aquarela, cards e animações suaves
├── js/
│   ├── app.js                  # Contagem regressiva, envelope 3D, RSVP em 3 etapas, modal Pix e envio ao Google Sheets
│   └── presentes.js            # Catálogo de presentes, modal de pagamento e slideshow horizontal
├── data/
│   └── convidados.json         # Base pré-cadastrada de convites (titular, acompanhantes e flag de criança)
├── assets/
│   ├── monograma-gg.png        # Monograma oficial G & G (envelope, hero e rodapé)
│   ├── gabrielly-e-gabriel.png # Tipografia oficial dos nomes dos noivos
│   ├── og-image.jpg            # Imagem de prévia Open Graph 1200×630 para WhatsApp e redes sociais
│   └── images/
│       ├── lirio-buque.png     # Buquê de lírios lineares (envelope, hero, seções e rodapé)
│       ├── lirio-canto.jpeg    # Cantoneira curva de lírios (cantos de seções e catálogo)
│       ├── lirio-divisor.jpeg  # Arranjo horizontal de lírios (divisores discretos)
│       └── lirio-ramo.jpeg     # Ramo vertical de lírio (laterais de RSVP e Dicas)
├── .githooks/
│   └── commit-msg              # Git Hook versionado que valida o padrão Conventional Commits
├── AGENTS.md                   # Regras obrigatórias de commits para assistentes de IA
├── .gitignore                  # Ignora arquivos de sistema operacional e temporários
└── README.md                   # Documentação do projeto
```

> **Caminhos relativos:** Todos os recursos internos (`./css/style.css`, `./js/app.js` e `./data/convidados.json`) utilizam caminhos relativos para funcionar tanto localmente quanto no subdiretório `/casamento-gabrielly-e-gabriel/` do GitHub Pages.

---

## Monograma (`assets/monograma-gg.png`) e Imagem de Capa (`assets/og-image.jpg`)

O arquivo `assets/monograma-gg.png` é utilizado como monograma oficial `G & G` no envelope 3D, no hero e no rodapé do site, enquanto `assets/og-image.jpg` (1200×630) é usado como imagem de prévia (Open Graph) ao compartilhar o link no WhatsApp.

As meta tags `og:image`, `og:url` e `twitter:image` já estão configuradas no `index.html` apontando para:
`https://gabrielsoaresevt.github.io/casamento-gabrielly-e-gabriel/assets/og-image.jpg`

> **Dica para WhatsApp:** Se o preview não atualizar imediatamente ou demorar para aparecer, mantenha o arquivo abaixo de **300 KB** e teste o link novamente.

---

## Como Testar Localmente

Como o `js/app.js` carrega a lista de convidados dinamicamente via `fetch('./data/convidados.json')`, abrir o `index.html` diretamente com duplo clique (`file://`) pode ser bloqueado pela política de CORS do navegador.

Para testar localmente, use um servidor estático simples na pasta do projeto:

- **VS Code:** extensão **Live Server** → clique em **Go Live**.
- **Python:**
  ```bash
  python -m http.server 8000
  ```
  Depois acesse `http://localhost:8000` no navegador.

---

## Como Editar a Lista de Convidados (`data/convidados.json`)

A lista de convites fica isolada em `data/convidados.json`, permitindo adicionar, corrigir ou remover convidados sem tocar no código JavaScript.

### Estrutura de cada convite

```json
[
  {
    "id": "CONV-01",
    "titular": "Rafael Silva",
    "membros": [
      {
        "nome": "Rafael Silva",
        "titular": true,
        "crianca": false
      },
      {
        "nome": "Camila Ferreira Silva",
        "titular": false,
        "crianca": false
      },
      {
        "nome": "Lucas Silva",
        "titular": false,
        "crianca": true
      }
    ]
  }
]
```

### Regras dos campos

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `id` | `string` | Código único do convite (ex.: `"CONV-01"`, `"CONV-02"`). |
| `titular` | `string` | Nome principal exibido no resultado da busca e no cabeçalho do convite. |
| `membros` | `array` | Lista de todas as pessoas vinculadas ao convite (incluindo o titular). |
| `membros[].nome` | `string` | Nome completo do convidado. A busca encontra por qualquer nome ou sobrenome (ignora acentos e maiúsculas). |
| `membros[].titular` | `boolean` | `true` para o titular do convite; `false` para acompanhantes. |
| `membros[].crianca` | `boolean` | `true` ativa o campo obrigatório de **idade na data do evento** caso a criança seja confirmada como *"Vai"*. |

> **Dica:** Após cadastrar sua lista real, você pode remover ou atualizar a frase *"Dica de teste: experimente buscar por..."* na seção `#rsvp` do `index.html`.

---

## Como Conectar ao Google Sheets (Google Apps Script)

As confirmações de presença (RSVP) podem ser gravadas automaticamente em uma planilha do Google Sheets, sem precisar de servidor pago.

### Passo 1 — Criar a planilha no Google Sheets

1. Crie uma nova planilha no [Google Sheets](https://sheets.google.com).
2. Na primeira linha (cabeçalho), adicione exatamente estas 10 colunas (`A1` até `J1`):
   - `A1`: `Data de Envio`
   - `B1`: `Código do Convite`
   - `C1`: `Titular`
   - `D1`: `Total Confirmados`
   - `E1`: `Total Adultos`
   - `F1`: `Total Crianças`
   - `G1`: `Confirmados (Detalhes)`
   - `H1`: `Não Vão`
   - `I1`: `WhatsApp`
   - `J1`: `Mensagem`

### Passo 2 — Criar o Web App no Google Apps Script

1. Na planilha, clique no menu **Extensões → Apps Script**.
2. Apague o código padrão e cole o script abaixo:

```javascript
function doPost(e) {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    const data = JSON.parse(e.postData.contents);

    sheet.appendRow([
      data.dataEnvio || new Date().toLocaleString("pt-BR"),
      data.codigoConvite || "",
      data.titular || "",
      data.totalConfirmados ?? 0,
      data.totalAdultos ?? 0,
      data.totalCriancas ?? 0,
      data.confirmadosDetalhes || "",
      data.naoVaoDetalhes || "",
      data.telefone || "",
      data.mensagem || ""
    ]);

    return ContentService
      .createTextOutput(JSON.stringify({ status: "ok" }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: "error", message: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
```

3. Salve o projeto (`Ctrl + S`).

### Passo 3 — Implantar como App da Web

1. Clique em **Implantar → Nova implantação**.
2. Clique no ícone de engrenagem e selecione **App da Web**.
3. Configure:
   - **Executar como:** `Eu` (sua conta Google)
   - **Quem pode acessar:** `Qualquer pessoa`
4. Clique em **Implantar**, autorize o acesso à planilha quando solicitado e copie a **URL do App da Web** (termina em `/exec`).

### Passo 4 — Colar a URL no `js/app.js`

Abra o arquivo `js/app.js` e cole a URL copiada na constante `GOOGLE_SCRIPT_URL`:

```javascript
const GOOGLE_SCRIPT_URL = "https://script.google.com/macros/s/SUA_URL_AQUI/exec";
```

> Enquanto `GOOGLE_SCRIPT_URL` estiver vazia (`""`), o site funciona em modo de demonstração simulando o envio para testes visuais.

---

## Ajustes Pendentes Antes de Publicar

Antes de divulgar o link aos convidados, revise estes pontos:
1. **Lista real de convidados:** preencher `data/convidados.json` (e, se quiser, sincronizar `FALLBACK_GUESTS` no `js/app.js`).
2. **Google Apps Script:** colar a URL publicada em `GOOGLE_SCRIPT_URL` no `js/app.js`.
3. **Chave Pix:** atualizar o valor em `#pix-key-text` no `index.html`.
4. **Arquivo protótipo:** remover `index - novo.html` antes do commit final para manter o repositório limpo.

---

## Padrão Obrigatório de Commits (Conventional Commits)

Este repositório utiliza um **Git Hook versionado** em `.githooks/commit-msg` para validar automaticamente todas as mensagens de commit (sem dependências externas, compatível com Windows, Linux e macOS).

### Ativação após clonar o repositório

```bash
git config core.hooksPath .githooks
```

### Formato obrigatório

```text
[emoji] <tipo>(<escopo opcional>): <descrição>
```

- O `[emoji]` (formato `:shortcode:`) é opcional.
- O `<escopo>` é opcional, mas deve ser **único** (sem vírgulas; apenas letras, números, `-` e `_`).
- Use `!` antes dos dois-pontos (`:`) para indicar *breaking changes* quando aplicável.
- **Tipos válidos:** `feat`, `fix`, `docs`, `test`, `build`, `perf`, `style`, `refactor`, `chore`, `ci`, `raw`, `cleanup`, `remove`, `init`, `revert`, `security`.

**Exemplos válidos:**
```text
:sparkles: feat(rsvp): adicionar filtro instantâneo de convidados
:bug: fix(maps)!: corrigir carregamento do iframe no mobile
:books: docs(readme): atualizar passo a passo do Google Apps Script
chore(git): configurar hook de validação de commits
```

---

## Publicação no GitHub Pages

1. Faça commit e push dos arquivos para a branch `main` do repositório `casamento-gabrielly-e-gabriel`.
2. No GitHub, acesse **Settings → Pages**.
3. Em **Build and deployment**, selecione **Deploy from a branch**, escolha a branch `main` e a pasta `/ (root)` e clique em **Save**.
4. Em alguns minutos, o site estará disponível em:
   **https://gabrielsoaresevt.github.io/casamento-gabrielly-e-gabriel/**
