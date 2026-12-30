# Diretrizes do Repositório para Assistentes de IA

## Padrão Obrigatório de Commits (Conventional Commits)

Todo commit sugerido ou executado neste repositório **deve** seguir estritamente o padrão validado pelo hook `.githooks/commit-msg`:

```text
[emoji] <tipo>(<escopo opcional>): <descrição>
```

### Regras obrigatórias

1. **Emoji (opcional):** shortcode no formato `:shortcode:` seguido de espaço (ex.: `:sparkles:`, `:bug:`, `:books:`).
2. **Tipo (obrigatório):** deve ser exatamente um dos tipos permitidos:
   - `feat` — Nova funcionalidade
   - `fix` — Correção de bug
   - `docs` — Alterações na documentação
   - `test` — Adição ou atualização de testes
   - `build` — Sistema de build ou dependências externas
   - `perf` — Melhorias de desempenho
   - `style` — Formatação / estilo de código
   - `refactor` — Refatoração sem alterar comportamento
   - `chore` — Tarefas rotineiras e configurações
   - `ci` — Arquivos ou scripts de CI
   - `raw` — Arquivos de configuração, dados ou parâmetros (ex.: `data/convidados.json`)
   - `cleanup` — Limpeza de código morto ou comentado
   - `remove` — Exclusão de arquivos, diretórios ou funcionalidades obsoletas
   - `init` — Commit inicial
   - `revert` — Reversão de commit anterior
   - `security` — Alterações relacionadas à segurança
3. **Escopo (opcional):** quando presente, deve ser **único** e **sem vírgulas**, contendo apenas `[a-zA-Z0-9_-]` (ex.: `(rsvp)`, `(css)`, `(git)`). Nunca use múltiplos escopos separados por vírgula como `(html,css)`.
4. **Breaking change (opcional):** `!` imediatamente antes de `:`.
5. **Descrição (obrigatória):** texto não vazio logo após `: `.

### Exemplos válidos

- `:sparkles: feat(rsvp): adicionar busca instantânea de convidados`
- `:bug: fix(maps)!: ajustar altura do iframe em telas menores`
- `:books: docs(readme): documentar integração com Google Apps Script`
- `chore(git): configurar hook de validação de commits`

### Convenções do Projeto (GitHub Pages)

- Utilizar sempre caminhos relativos (`./css/style.css`, `./js/app.js`, `./data/convidados.json`, `./assets/monograma-gg.png`) para compatibilidade com o subdiretório `/casamento-gabrielly-e-gabriel/` no GitHub Pages.
- Manter a separação modular entre `index.html`, `css/style.css`, `js/app.js` e `data/convidados.json`.
