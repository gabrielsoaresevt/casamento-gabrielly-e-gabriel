/* ==========================================================================
   Casamento Gabrielly & Gabriel — 17 de Abril de 2027
   Lógica de interatividade, contagem regressiva, RSVP (3 etapas) e modal Pix
   ========================================================================== */

// ==========================================================================
// CONFIGURAÇÕES PRINCIPAIS
// ==========================================================================

// Cole aqui a URL do seu Web App do Google Apps Script quando publicar:
const GOOGLE_SCRIPT_URL = "";

// Caminho relativo para a base pré-cadastrada de convidados
const GUESTS_DATA_URL = "./data/convidados.json";

// Data e hora oficial da cerimônia (Horário de Brasília: -03:00)
const WEDDING_DATE_MS = new Date("2027-04-17T18:00:00-03:00").getTime();

// ==========================================================================
// CONTROLE DE BLOQUEIO DO RSVP (MODO TESTE VS. PRODUÇÃO)
// --------------------------------------------------------------------------
// Enquanto o site estiver em fase de testes, mantenha como `false` para que
// ao recarregar a página o RSVP sempre comece limpo na Etapa 1 e permita
// voltar para a busca após enviar.
//
// PARA REATIVAR O BLOQUEIO DEFINITIVO ANTES DE ENVIAR AOS CONVIDADOS:
// 1. Altere ENABLE_PERMANENT_RSVP_LOCK abaixo para `true`.
// 2. Opcionalmente, remova o bloco #rsvp-test-reset-wrapper no index.html.
// ==========================================================================
const ENABLE_PERMANENT_RSVP_LOCK = false;

// Chaves de persistência local usadas quando ENABLE_PERMANENT_RSVP_LOCK === true
const RSVP_CONFIRMED_STORAGE_KEY = "rsvp_confirmed";
const RSVP_SUMMARY_STORAGE_KEY = "rsvp_confirmed_summary";
const RSVP_TITLE_STORAGE_KEY = "rsvp_confirmed_title";
const RSVP_DESC_STORAGE_KEY = "rsvp_confirmed_desc";

// ==========================================================================
// ESTADO GLOBAL DA APLICAÇÃO
// ==========================================================================

let preRegisteredGuests = [];
let guestsLoaded = false;
let selectedInvite = null;
let memberSelections = []; // { nome, titular, crianca, attending: true/false, age: "" }
let lastSubmittedSummaryText = "";
let toastTimeout = null;

// Fallback seguro caso o fetch('./data/convidados.json') falhe (ex.: abertura local via file://)
const FALLBACK_GUESTS = [
  {
    id: "CONV-01",
    titular: "Elaine Cristina Antunes Rodriguez",
    membros: [
      { nome: "Elaine Cristina Antunes Rodriguez", titular: true, crianca: false },
      { nome: "Israel Andrade de Sá Miranda", titular: false, crianca: false }
    ]
  },
  {
    id: "CONV-02",
    titular: "Zuleide Soares Silva",
    membros: [
      { nome: "Zuleide Soares Silva", titular: true, crianca: false },
      { nome: "Clodomildo Evangelista Silva", titular: false, crianca: false }
    ]
  },
  {
    id: "CONV-03",
    titular: "Rafael Silva",
    membros: [
      { nome: "Rafael Silva", titular: true, crianca: false },
      { nome: "Camila Ferreira Silva", titular: false, crianca: false },
      { nome: "Lucas Silva", titular: false, crianca: true }
    ]
  },
  {
    id: "CONV-04",
    titular: "Mariana Oliveira",
    membros: [
      { nome: "Mariana Oliveira", titular: true, crianca: false },
      { nome: "Pedro Henrique Oliveira", titular: false, crianca: false },
      { nome: "Sofia Oliveira", titular: false, crianca: true },
      { nome: "Bento Oliveira", titular: false, crianca: true }
    ]
  },
  {
    id: "CONV-05",
    titular: "Carlos Eduardo Mendes",
    membros: [
      { nome: "Carlos Eduardo Mendes", titular: true, crianca: false },
      { nome: "Juliana Rocha Mendes", titular: false, crianca: false }
    ]
  },
  {
    id: "CONV-06",
    titular: "Fernanda Santos",
    membros: [
      { nome: "Fernanda Santos", titular: true, crianca: false }
    ]
  }
];

// ==========================================================================
// UTILITÁRIOS
// ==========================================================================

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons();
  }
}

// Escapa caracteres HTML para evitar injeção ao renderizar texto dinâmico
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Normaliza strings para busca tolerante a acentos e maiúsculas/minúsculas
function normalizeText(str) {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

// Retorna o código do convite aceitando tanto `id` quanto `codigo`
function getInviteCode(invite) {
  return (invite && (invite.id || invite.codigo)) || "";
}

// Cópia para área de transferência com API moderna + fallback seguro
async function copyText(text, customMessage) {
  const cleanText = String(text || "").trim();
  const successMsg = customMessage || "Copiado para a área de transferência!";

  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(cleanText);
      showToast(successMsg);
      return;
    } catch (err) {
      // Continua para o fallback abaixo
    }
  }

  const tempInput = document.createElement("textarea");
  tempInput.value = cleanText;
  tempInput.setAttribute("readonly", "");
  tempInput.style.position = "fixed";
  tempInput.style.opacity = "0";
  document.body.appendChild(tempInput);
  tempInput.select();

  try {
    document.execCommand("copy");
    showToast(successMsg);
  } catch (err) {
    showToast("Não foi possível copiar automaticamente.");
  } finally {
    document.body.removeChild(tempInput);
  }
}

function showToast(message) {
  const toast = document.getElementById("toast");
  const toastMsg = document.getElementById("toast-message");
  if (!toast || !toastMsg) return;

  toastMsg.textContent = message;
  toast.classList.remove("opacity-0", "translate-y-2");
  toast.classList.add("opacity-100", "translate-y-0");

  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    toast.classList.remove("opacity-100", "translate-y-0");
    toast.classList.add("opacity-0", "translate-y-2");
  }, 3400);
}

// ==========================================================================
// 1. CONTAGEM REGRESSIVA
// ==========================================================================

function updateCountdown() {
  const daysEl = document.getElementById("cd-days");
  const hoursEl = document.getElementById("cd-hours");
  const minutesEl = document.getElementById("cd-minutes");
  const secondsEl = document.getElementById("cd-seconds");

  if (!daysEl || !hoursEl || !minutesEl || !secondsEl) return;

  const diff = Math.max(0, WEDDING_DATE_MS - Date.now());

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);

  daysEl.textContent = String(days).padStart(days >= 100 ? 3 : 2, "0");
  hoursEl.textContent = String(hours).padStart(2, "0");
  minutesEl.textContent = String(minutes).padStart(2, "0");
  secondsEl.textContent = String(seconds).padStart(2, "0");
}

// ==========================================================================
// 2. CARREGAMENTO DINÂMICO DA LISTA DE CONVIDADOS (data/convidados.json)
// ==========================================================================

async function loadGuestsData() {
  try {
    const response = await fetch(GUESTS_DATA_URL, { cache: "no-cache" });
    if (!response.ok) {
      throw new Error(`Erro HTTP ${response.status} ao carregar lista de convidados.`);
    }

    const data = await response.json();
    if (!Array.isArray(data) || data.length === 0) {
      throw new Error("Formato inválido ou vazio em data/convidados.json.");
    }

    preRegisteredGuests = data;
    guestsLoaded = true;
  } catch (error) {
    console.warn(
      "Não foi possível carregar ./data/convidados.json via fetch; utilizando lista de fallback local.",
      error
    );
    preRegisteredGuests = FALLBACK_GUESTS;
    guestsLoaded = true;
  }

  // Se o usuário já começou a digitar enquanto o JSON carregava, refaz a busca
  const searchInput = document.getElementById("guest-search");
  if (searchInput && searchInput.value.trim().length > 0) {
    handleGuestSearch(searchInput.value);
  }
}

// ==========================================================================
// 3. SISTEMA DE CONFIRMAÇÃO DE PRESENÇA (RSVP) EM 3 ETAPAS
// ==========================================================================

function isRsvpLocked() {
  if (!ENABLE_PERMANENT_RSVP_LOCK) return false;
  try {
    return window.localStorage.getItem(RSVP_CONFIRMED_STORAGE_KEY) === "true";
  } catch (error) {
    return false;
  }
}

function clearRsvpLockStorage() {
  try {
    window.localStorage.removeItem(RSVP_CONFIRMED_STORAGE_KEY);
    window.localStorage.removeItem(RSVP_TITLE_STORAGE_KEY);
    window.localStorage.removeItem(RSVP_DESC_STORAGE_KEY);
    window.localStorage.removeItem(RSVP_SUMMARY_STORAGE_KEY);
  } catch (error) {
    // Ignora falhas de acesso ao localStorage
  }
}

function saveRsvpLockState(title, desc, summaryText) {
  if (!ENABLE_PERMANENT_RSVP_LOCK) return;
  try {
    window.localStorage.setItem(RSVP_CONFIRMED_STORAGE_KEY, "true");
    if (title) window.localStorage.setItem(RSVP_TITLE_STORAGE_KEY, title);
    if (desc) window.localStorage.setItem(RSVP_DESC_STORAGE_KEY, desc);
    if (summaryText) window.localStorage.setItem(RSVP_SUMMARY_STORAGE_KEY, summaryText);
  } catch (error) {
    console.warn("Não foi possível salvar estado do RSVP no localStorage:", error);
  }
}

function showRsvpSuccessState(options = {}) {
  const titleEl = document.getElementById("rsvp-success-title");
  const descEl = document.getElementById("rsvp-success-desc");
  const copyBtn = document.getElementById("btn-copy-summary");
  const testResetWrapper = document.getElementById("rsvp-test-reset-wrapper");
  const stepper = document.getElementById("rsvp-stepper");

  if (options.title && titleEl) {
    titleEl.textContent = options.title;
  }
  if (options.desc && descEl) {
    descEl.textContent = options.desc;
  }
  if (typeof options.summaryText === "string") {
    lastSubmittedSummaryText = options.summaryText;
  }
  if (copyBtn) {
    copyBtn.classList.toggle("hidden", !lastSubmittedSummaryText);
  }
  if (testResetWrapper) {
    testResetWrapper.classList.toggle("hidden", ENABLE_PERMANENT_RSVP_LOCK);
  }

  if (stepper) stepper.classList.add("hidden");
  [1, 2, 3].forEach((s) => document.getElementById(`rsvp-step-${s}`)?.classList.add("hidden"));
  document.getElementById("rsvp-success")?.classList.remove("hidden");
  refreshIcons();
}

function restoreLockedRsvpStateIfConfirmed() {
  // Em modo teste, garante que resquícios anteriores do localStorage não travem a Etapa 1
  if (!ENABLE_PERMANENT_RSVP_LOCK) {
    clearRsvpLockStorage();
    return false;
  }

  if (!isRsvpLocked()) return false;

  let savedTitle = "";
  let savedDesc = "";
  let savedSummary = "";

  try {
    savedTitle = window.localStorage.getItem(RSVP_TITLE_STORAGE_KEY) || "";
    savedDesc = window.localStorage.getItem(RSVP_DESC_STORAGE_KEY) || "";
    savedSummary = window.localStorage.getItem(RSVP_SUMMARY_STORAGE_KEY) || "";
  } catch (error) {
    // Mantém os textos padrão do HTML
  }

  showRsvpSuccessState({
    title: savedTitle || "Confirmação enviada com sucesso!",
    desc:
      savedDesc ||
      "Sua confirmação já foi registrada neste dispositivo e está tudo certo com a sua presença. Será uma alegria celebrar este dia com você!",
    summaryText: savedSummary
  });

  return true;
}

// Permite múltiplos testes seguidos voltando à Etapa 1 (ativo enquanto ENABLE_PERMANENT_RSVP_LOCK === false)
function returnToRsvpSearchForTest() {
  if (ENABLE_PERMANENT_RSVP_LOCK) return;

  selectedInvite = null;
  memberSelections = [];
  lastSubmittedSummaryText = "";
  clearRsvpLockStorage();

  const phoneEl = document.getElementById("guest-phone");
  const msgEl = document.getElementById("guest-message");
  if (phoneEl) phoneEl.value = "";
  if (msgEl) msgEl.value = "";

  goToStep(1);
  clearGuestSearch();
}

function goToStep(stepNumber) {
  if (isRsvpLocked()) {
    restoreLockedRsvpStateIfConfirmed();
    return;
  }

  const stepper = document.getElementById("rsvp-stepper");
  if (stepper) stepper.classList.remove("hidden");

  [1, 2, 3].forEach((num) => {
    const stepEl = document.getElementById(`rsvp-step-${num}`);
    if (stepEl) stepEl.classList.toggle("hidden", num !== stepNumber);

    const badge = document.getElementById(`step-badge-${num}`);
    if (!badge) return;

    if (num === stepNumber) {
      badge.className = "flex items-center gap-2 px-3.5 py-2 rounded-full bg-gold text-white shadow-sm transition-colors";
    } else if (num < stepNumber) {
      badge.className = "flex items-center gap-2 px-3.5 py-2 rounded-full bg-champagne text-gold-dark border border-gold/40 transition-colors";
    } else {
      badge.className = "flex items-center gap-2 px-3.5 py-2 rounded-full bg-white text-ink/60 border border-gold/25 transition-colors";
    }
  });

  const successEl = document.getElementById("rsvp-success");
  if (successEl) successEl.classList.add("hidden");

  const errorBox = document.getElementById("step-2-error");
  if (errorBox) errorBox.classList.add("hidden");

  refreshIcons();
}

// Alias compatível com versões anteriores
const goToRsvpStep = goToStep;

// Etapa 1: Busca instantânea de titular ou dependente
function handleGuestSearch(query) {
  const container = document.getElementById("search-results");
  const clearBtn = document.getElementById("clear-search-btn");
  if (!container) return;

  const normalizedQuery = normalizeText(query);

  if (clearBtn) {
    clearBtn.classList.toggle("hidden", normalizedQuery.length === 0);
  }

  if (normalizedQuery.length < 2) {
    container.innerHTML = "";
    return;
  }

  if (!guestsLoaded) {
    container.innerHTML = `
      <div class="p-4 rounded-2xl bg-ivory border border-gold/25 text-center text-sm sm:text-base text-ink/70">
        Carregando lista de convidados...
      </div>
    `;
    return;
  }

  const matches = preRegisteredGuests.filter((invite) => {
    const titularMatch = normalizeText(invite.titular).includes(normalizedQuery);
    const memberMatch =
      Array.isArray(invite.membros) &&
      invite.membros.some((m) => normalizeText(m.nome).includes(normalizedQuery));
    return titularMatch || memberMatch;
  });

  if (matches.length === 0) {
    container.innerHTML = `
      <div class="p-4 rounded-2xl bg-ivory border border-gold/25 text-ink/75 text-base">
        Nenhum convite encontrado para "<strong>${escapeHtml(query.trim())}</strong>". Tente buscar pelo sobrenome ou entre em contato com os noivos.
      </div>
    `;
    return;
  }

  container.innerHTML = matches
    .map((invite) => {
      const code = getInviteCode(invite);
      const dependentes = (invite.membros || []).filter((m, index) => {
        if (typeof m.titular === "boolean") return !m.titular;
        return index > 0;
      });
      const subtitle =
        dependentes.length > 0
          ? `Acompanhantes: ${dependentes
              .map((d) => (d.crianca ? `${escapeHtml(d.nome)} (criança)` : escapeHtml(d.nome)))
              .join(", ")}`
          : "Convite individual";

      return `
        <button
          type="button"
          onclick="selectInvite('${escapeHtml(code)}')"
          class="w-full text-left p-4 rounded-2xl bg-ivory hover:bg-champagne border border-gold/30 flex items-center justify-between gap-3 transition-colors group"
        >
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <p class="font-semibold text-ink text-base sm:text-lg group-hover:text-gold-dark transition-colors">${escapeHtml(invite.titular)}</p>
              <span class="text-xs font-mono px-2 py-0.5 rounded-md bg-white text-gold-dark border border-gold/25">${escapeHtml(code)}</span>
            </div>
            <p class="text-sm text-ink/70 mt-0.5">${subtitle}</p>
          </div>
          <span class="px-3.5 py-1.5 rounded-full bg-gold group-hover:bg-gold-dark text-white text-sm font-semibold shrink-0 transition-colors">
            Selecionar
          </span>
        </button>
      `;
    })
    .join("");

  refreshIcons();
}

function clearGuestSearch() {
  const input = document.getElementById("guest-search");
  if (!input) return;
  input.value = "";
  handleGuestSearch("");
  input.focus();
}

// Seleciona o convite e monta a Etapa 2
function selectInvite(inviteCode) {
  selectedInvite = preRegisteredGuests.find((inv) => getInviteCode(inv) === inviteCode);
  if (!selectedInvite) return;

  const code = getInviteCode(selectedInvite);
  const titleEl = document.getElementById("selected-invite-title");
  const codeEl = document.getElementById("selected-invite-code");

  if (titleEl) titleEl.textContent = selectedInvite.titular;
  if (codeEl) codeEl.textContent = `Código do convite: #${code}`;

  // Inicializa todos como "Vai" por padrão
  memberSelections = (selectedInvite.membros || []).map((m, idx) => ({
    nome: m.nome,
    titular: typeof m.titular === "boolean" ? m.titular : idx === 0,
    crianca: Boolean(m.crianca),
    attending: true,
    age: ""
  }));

  renderMembersChecklist();
  updateLiveTotals();
  goToStep(2);
}

// Renderiza os cards individuais de Titular + Dependentes na Etapa 2
function renderMembersChecklist() {
  const listEl = document.getElementById("members-list");
  if (!listEl) return;

  listEl.innerHTML = memberSelections
    .map((member, idx) => {
      const roleBadge = member.titular
        ? `<span class="text-xs uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-champagne border border-gold/30 text-gold-dark font-semibold">Titular</span>`
        : member.crianca
          ? `<span class="text-xs uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-rosewater-soft text-ink font-semibold">Criança</span>`
          : `<span class="text-xs uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white border border-gold/20 text-ink/70 font-medium">Acompanhante</span>`;

      const firstName = escapeHtml(member.nome.split(" ")[0]);

      const ageOptions = [
        `<option value="">Selecione a idade</option>`,
        `<option value="0" ${member.age === "0" ? "selected" : ""}>Menos de 1 ano</option>`,
        ...Array.from({ length: 17 }, (_, i) => {
          const val = String(i + 1);
          const label = i === 0 ? "1 ano" : `${val} anos`;
          return `<option value="${val}" ${member.age === val ? "selected" : ""}>${label}</option>`;
        })
      ].join("");

      const childAgeField =
        member.crianca && member.attending
          ? `
            <div class="mt-3 pt-3 border-t border-gold/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-rosewater-soft/45 p-3.5 rounded-xl">
              <label for="child-age-${idx}" class="text-sm font-semibold text-ink flex items-center gap-2">
                <i data-lucide="baby" class="w-4 h-4 text-gold-dark shrink-0"></i>
                <span>Idade de <strong>${firstName}</strong> na data do evento (obrigatório):</span>
              </label>
              <select
                id="child-age-${idx}"
                onchange="updateChildAge(${idx}, this.value)"
                class="w-full sm:w-48 px-3.5 py-2.5 rounded-xl border ${member.age === "" ? "border-rosewater-blush ring-1 ring-rosewater-blush/50" : "border-gold/40"} bg-white text-sm font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-gold"
              >
                ${ageOptions}
              </select>
            </div>
          `
          : "";

      return `
        <div class="p-4 rounded-2xl border ${member.attending ? "border-gold/35 bg-ivory" : "border-gold/15 bg-white/60 opacity-80"} transition-colors">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-semibold text-base sm:text-lg text-ink">${escapeHtml(member.nome)}</span>
              ${roleBadge}
            </div>

            <!-- Toggles Individuais: Vai / Não vai -->
            <div class="grid grid-cols-2 gap-2 w-full sm:w-52 shrink-0">
              <button
                type="button"
                onclick="setMemberAttendance(${idx}, true)"
                class="py-2.5 px-3 rounded-xl text-sm font-semibold border transition-colors flex items-center justify-center gap-1.5 ${member.attending ? "bg-gold text-white border-gold shadow-sm" : "bg-white text-ink/70 border-gold/25 hover:bg-champagne"}"
              >
                <i data-lucide="check" class="w-4 h-4"></i>
                <span>Vai</span>
              </button>
              <button
                type="button"
                onclick="setMemberAttendance(${idx}, false)"
                class="py-2.5 px-3 rounded-xl text-sm font-semibold border transition-colors flex items-center justify-center gap-1.5 ${!member.attending ? "bg-ink text-white border-ink shadow-sm" : "bg-white text-ink/70 border-gold/25 hover:bg-champagne"}"
              >
                <i data-lucide="x" class="w-4 h-4"></i>
                <span>Não vai</span>
              </button>
            </div>
          </div>
          ${childAgeField}
        </div>
      `;
    })
    .join("");

  refreshIcons();
}

function setMemberAttendance(index, isAttending) {
  memberSelections[index].attending = isAttending;
  if (!isAttending) {
    memberSelections[index].age = "";
  }
  const errorBox = document.getElementById("step-2-error");
  if (errorBox) errorBox.classList.add("hidden");

  renderMembersChecklist();
  updateLiveTotals();
}

function updateChildAge(index, ageValue) {
  memberSelections[index].age = ageValue;
  const errorBox = document.getElementById("step-2-error");
  if (errorBox) errorBox.classList.add("hidden");

  renderMembersChecklist();
}

function getTotals() {
  const going = memberSelections.filter((m) => m.attending);
  const notGoing = memberSelections.filter((m) => !m.attending);
  const kids = going.filter((m) => m.crianca);
  const adults = going.filter((m) => !m.crianca);

  return {
    going,
    notGoing,
    totalCount: going.length,
    adultsCount: adults.length,
    kidsCount: kids.length
  };
}

function updateLiveTotals() {
  const { totalCount, adultsCount, kidsCount } = getTotals();
  const totalEl = document.getElementById("live-total-summary");
  const breakdownEl = document.getElementById("live-breakdown-summary");

  if (totalEl) {
    totalEl.textContent = totalCount === 1 ? "1 pessoa" : `${totalCount} pessoas`;
  }
  if (breakdownEl) {
    const adultsLabel = adultsCount === 1 ? "1 adulto" : `${adultsCount} adultos`;
    const kidsLabel = kidsCount === 1 ? "1 criança" : `${kidsCount} crianças`;
    breakdownEl.textContent = `${adultsLabel} • ${kidsLabel}`;
  }
}

// Valida idade das crianças confirmadas e monta a Etapa 3 (Revisão)
function validateAndGoToStep3() {
  if (!selectedInvite) return;

  const errorBox = document.getElementById("step-2-error");
  if (errorBox) errorBox.classList.add("hidden");

  const missingAgeChild = memberSelections.find((m) => m.attending && m.crianca && m.age === "");
  if (missingAgeChild) {
    const msg = `Por favor, informe a idade de ${missingAgeChild.nome} na data do evento para continuarmos.`;
    if (errorBox) {
      errorBox.textContent = msg;
      errorBox.classList.remove("hidden");
    }
    showToast(msg);

    const idx = memberSelections.indexOf(missingAgeChild);
    const selectEl = document.getElementById(`child-age-${idx}`);
    if (selectEl) selectEl.focus();
    return;
  }

  const { going, notGoing, totalCount, adultsCount, kidsCount } = getTotals();
  const code = getInviteCode(selectedInvite);
  const phone = (document.getElementById("guest-phone")?.value || "").trim();
  const message = (document.getElementById("guest-message")?.value || "").trim();

  const totalLabel = totalCount === 1 ? "1 pessoa" : `${totalCount} pessoas`;
  const adultsLabel = adultsCount === 1 ? "1 adulto" : `${adultsCount} adultos`;
  const kidsLabel = kidsCount === 1 ? "1 criança" : `${kidsCount} crianças`;

  const goingHtml =
    going.length > 0
      ? going
          .map((m) => {
            let detail = m.titular ? " (titular)" : "";
            if (m.crianca) {
              const ageText = m.age === "0" ? "menor de 1 ano" : `${m.age} ${m.age === "1" ? "ano" : "anos"}`;
              detail = ` — <span class="text-gold-dark font-semibold">criança (${ageText})</span>`;
            }
            return `<li class="flex items-center gap-2"><span class="w-2 h-2 rounded-full bg-emerald-600 shrink-0"></span><span><strong>${escapeHtml(m.nome)}</strong>${detail}</span></li>`;
          })
          .join("")
      : `<li class="text-ink/70 italic">Nenhuma pessoa marcada como confirmada (ausência justificada).</li>`;

  const notGoingHtml =
    notGoing.length > 0
      ? `
        <div class="pt-3 border-t border-gold/20">
          <span class="text-xs uppercase tracking-wider font-bold text-ink/65 block mb-1.5">
            Não poderão comparecer (${notGoing.length})
          </span>
          <ul class="space-y-1 text-ink/75">
            ${notGoing
              .map(
                (m) =>
                  `<li class="flex items-center gap-2"><span class="w-2 h-2 rounded-full bg-rosewater-blush shrink-0"></span><span>${escapeHtml(m.nome)}</span></li>`
              )
              .join("")}
          </ul>
        </div>
      `
      : "";

  const reviewBox = document.getElementById("review-summary");
  if (reviewBox) {
    reviewBox.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gold/20">
        <div>
          <span class="text-xs uppercase tracking-wider text-ink/60 block">Titular do Convite</span>
          <strong class="font-serif text-xl text-ink">${escapeHtml(selectedInvite.titular)}</strong>
        </div>
        <span class="text-xs font-mono px-2.5 py-1 rounded-lg bg-white border border-gold/30 text-gold-dark">#${escapeHtml(code)}</span>
      </div>

      <div>
        <span class="text-xs uppercase tracking-wider font-bold text-emerald-700 block mb-1.5">
          Presença confirmada (${going.length})
        </span>
        <ul class="space-y-1.5">${goingHtml}</ul>
      </div>

      ${notGoingHtml}

      <div class="pt-3 border-t border-gold/20 flex items-center justify-between bg-white rounded-xl p-3.5 border border-gold/20">
        <span class="text-xs uppercase tracking-wider font-semibold text-ink/65">Contagem Final</span>
        <div class="text-right">
          <strong class="font-serif text-xl text-gold-dark block">${totalLabel}</strong>
          <span class="text-xs text-ink/70">${adultsLabel} e ${kidsLabel}</span>
        </div>
      </div>

      ${phone ? `<p class="pt-2 border-t border-gold/15"><span class="text-ink/65 font-medium">WhatsApp:</span> <strong>${escapeHtml(phone)}</strong></p>` : ""}
      ${message ? `<p class="pt-2 border-t border-gold/15"><span class="text-ink/65 font-medium">Recado aos noivos:</span> <span class="italic font-serif">“${escapeHtml(message)}”</span></p>` : ""}
    `;
  }

  goToStep(3);
}

// Envio Final (integrado via POST no-cors ao Google Apps Script)
async function submitRSVP() {
  if (!selectedInvite || isRsvpLocked()) return;

  const submitBtn = document.getElementById("btn-submit-rsvp");
  const backBtn = document.getElementById("btn-back-edit");
  const originalBtnHtml = submitBtn ? submitBtn.innerHTML : "";

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span>Enviando...</span>`;
  }
  if (backBtn) backBtn.disabled = true;

  const { going, notGoing, totalCount, adultsCount, kidsCount } = getTotals();
  const code = getInviteCode(selectedInvite);
  const phone = (document.getElementById("guest-phone")?.value || "").trim();
  const message = (document.getElementById("guest-message")?.value || "").trim();

  // Payload estruturado compatível com a planilha do Google Sheets documentada no README
  const payload = {
    dataEnvio: new Date().toLocaleString("pt-BR"),
    codigoConvite: code,
    titular: selectedInvite.titular,
    totalConfirmados: totalCount,
    totalAdultos: adultsCount,
    totalCriancas: kidsCount,
    confirmadosDetalhes: going
      .map((m) => {
        if (m.crianca) {
          const ageText = m.age === "0" ? "< 1 ano" : `${m.age} ${m.age === "1" ? "ano" : "anos"}`;
          return `${m.nome} (Criança - ${ageText})`;
        }
        return m.nome;
      })
      .join("; "),
    naoVaoDetalhes: notGoing.map((m) => m.nome).join("; "),
    telefone: phone,
    mensagem: message
  };

  try {
    if (GOOGLE_SCRIPT_URL) {
      await fetch(GOOGLE_SCRIPT_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
    } else {
      // Simulação de latência de rede enquanto GOOGLE_SCRIPT_URL estiver vazia
      await new Promise((resolve) => setTimeout(resolve, 650));
    }

    // Monta texto do comprovante para cópia rápida
    lastSubmittedSummaryText = [
      "Confirmação de presença — Casamento Gabrielly & Gabriel",
      "Data: Sábado, 17 de Abril de 2027 às 18h00",
      `Convite: #${payload.codigoConvite} (${payload.titular})`,
      `Confirmados (${payload.totalConfirmados}): ${payload.confirmadosDetalhes || "Nenhum"}`,
      payload.naoVaoDetalhes ? `Não poderão ir: ${payload.naoVaoDetalhes}` : null
    ]
      .filter(Boolean)
      .join("\n");

    // Atualiza tela de sucesso personalizada
    const firstName = selectedInvite.titular.split(" ")[0];
    let successTitle = "";
    let successDesc = "";

    if (totalCount > 0) {
      successTitle = `Presença confirmada, ${firstName}!`;
      successDesc = `Sua confirmação foi enviada com sucesso! Registramos ${totalCount} ${totalCount === 1 ? "pessoa" : "pessoas"} no convite #${code} e está tudo certo com a sua presença. Será uma alegria imensa celebrar este dia com vocês!`;
    } else {
      successTitle = `Agradecemos pelo aviso, ${firstName}!`;
      successDesc =
        "Sua resposta foi enviada com sucesso e registrada corretamente. Sentiremos sua falta, mas agradecemos muito pelo carinho!";
    }

    // Só grava trava permanente no localStorage quando ENABLE_PERMANENT_RSVP_LOCK === true
    saveRsvpLockState(successTitle, successDesc, lastSubmittedSummaryText);
    showRsvpSuccessState({
      title: successTitle,
      desc: successDesc,
      summaryText: lastSubmittedSummaryText
    });
    showToast("Confirmação enviada com sucesso!");
  } catch (error) {
    console.error("Erro ao enviar RSVP:", error);
    showToast("Ocorreu um erro ao enviar. Tente novamente.");
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnHtml;
    }
    if (backBtn) backBtn.disabled = false;
    refreshIcons();
  }
}

function copyConfirmationSummary() {
  if (lastSubmittedSummaryText) {
    copyText(lastSubmittedSummaryText, "Comprovante copiado!");
  }
}

// ==========================================================================
// 4. MODAL PIX
// ==========================================================================

function openPixModal(title, value) {
  const titleEl = document.getElementById("pix-gift-title");
  const valueEl = document.getElementById("pix-gift-value");
  const modal = document.getElementById("pix-modal");
  if (!modal) return;

  if (titleEl) titleEl.textContent = title || "Presente especial";
  if (valueEl) valueEl.textContent = value || "";
  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function closePixModal() {
  const modal = document.getElementById("pix-modal");
  if (!modal) return;

  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

// ==========================================================================
// 5. ROLAGEM SUAVE (rAF easeInOutCubic) E BARRA DOURADA CONTÍNUA NO SCROLL
// ==========================================================================

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function lerp(start, end, t) {
  return start + (end - start) * t;
}

function initNavigationAndScrollSpy() {
  const header = document.getElementById("site-header");
  const nav = document.getElementById("main-nav");
  const indicator = document.getElementById("nav-indicator");
  const navLinks = Array.from(document.querySelectorAll(".nav-link[data-nav-section]"));

  const getHeaderHeight = () => (header ? header.offsetHeight : 80);

  const sectionEntries = navLinks
    .map((link) => {
      const id = link.getAttribute("data-nav-section");
      const section = id ? document.getElementById(id) : null;
      return section ? { id, link, section } : null;
    })
    .filter(Boolean);

  let currentHighlightedId = null;
  let scrollAnimationId = null;

  function cancelScrollAnimation() {
    if (scrollAnimationId !== null) {
      window.cancelAnimationFrame(scrollAnimationId);
      scrollAnimationId = null;
    }
  }

  function getLinkMetrics(link) {
    const headerRect = header ? header.getBoundingClientRect() : { left: 0 };
    const linkRect = link.getBoundingClientRect();
    const styles = window.getComputedStyle(link);
    const padLeft = parseFloat(styles.paddingLeft) || 0;
    const padRight = parseFloat(styles.paddingRight) || 0;
    return {
      left: linkRect.left - headerRect.left + padLeft,
      width: Math.max(24, linkRect.width - padLeft - padRight)
    };
  }

  function highlightNavLink(activeId) {
    if (activeId === currentHighlightedId) return;
    currentHighlightedId = activeId;

    let activeLink = null;
    sectionEntries.forEach(({ id, link }) => {
      const isActive = id === activeId;
      link.classList.toggle("is-active", isActive);
      if (isActive) {
        link.setAttribute("aria-current", "location");
        activeLink = link;
      } else {
        link.removeAttribute("aria-current");
      }
    });

    // Mantém o item ativo visível se a barra tiver rolagem horizontal em telas muito estreitas
    if (activeLink && nav) {
      const scrollWrapper = nav.parentElement;
      if (scrollWrapper && scrollWrapper.scrollWidth > scrollWrapper.clientWidth) {
        const linkStart = activeLink.offsetLeft;
        const linkEnd = linkStart + activeLink.offsetWidth;
        const viewStart = scrollWrapper.scrollLeft;
        const viewEnd = viewStart + scrollWrapper.clientWidth;

        if (linkStart < viewStart || linkEnd > viewEnd) {
          const centeredLeft = linkStart - (scrollWrapper.clientWidth - activeLink.offsetWidth) / 2;
          scrollWrapper.scrollLeft = Math.max(0, centeredLeft);
          scheduleIndicatorUpdate();
        }
      }
    }
  }

  function updateContinuousIndicator() {
    if (!indicator || !nav || sectionEntries.length === 0) return;

    const scrollY = window.scrollY || window.pageYOffset;
    const headerHeight = getHeaderHeight();
    const maxScrollY = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

    // Pontos de ancoragem alinhados ao destino de rolagem de cada seção
    const sectionTops = sectionEntries.map(({ section }) =>
      Math.max(0, section.getBoundingClientRect().top + scrollY - headerHeight - 12)
    );

    // Garante que a última seção alcance 100% mesmo quando o fim da página chega antes do topo dela
    const lastIdx = sectionTops.length - 1;
    sectionTops[lastIdx] = Math.min(sectionTops[lastIdx], maxScrollY);
    for (let i = lastIdx - 1; i >= 0; i--) {
      if (sectionTops[i] >= sectionTops[i + 1]) {
        sectionTops[i] = Math.max(0, sectionTops[i + 1] - 1);
      }
    }

    const linkMetrics = sectionEntries.map(({ link }) => getLinkMetrics(link));

    let left = linkMetrics[0].left;
    let width = linkMetrics[0].width;
    let activeId = sectionEntries[0].id;

    if (scrollY <= sectionTops[0]) {
      // No topo (#inicio) e até a chegada em #cerimonia, mantém a barrinha visível sob "Cerimônia"
      left = linkMetrics[0].left;
      width = linkMetrics[0].width;
      activeId = sectionEntries[0].id;
    } else if (scrollY >= sectionTops[lastIdx]) {
      left = linkMetrics[lastIdx].left;
      width = linkMetrics[lastIdx].width;
      activeId = sectionEntries[lastIdx].id;
    } else {
      // Interpolação linear contínua (t entre 0.0 e 1.0) entre a seção atual e a próxima
      for (let i = 0; i < lastIdx; i++) {
        if (scrollY >= sectionTops[i] && scrollY <= sectionTops[i + 1]) {
          const span = Math.max(1, sectionTops[i + 1] - sectionTops[i]);
          const t = Math.max(0, Math.min(1, (scrollY - sectionTops[i]) / span));

          left = lerp(linkMetrics[i].left, linkMetrics[i + 1].left, t);
          width = lerp(linkMetrics[i].width, linkMetrics[i + 1].width, t);
          activeId = t < 0.5 ? sectionEntries[i].id : sectionEntries[i + 1].id;
          break;
        }
      }
    }

    indicator.style.width = `${width.toFixed(2)}px`;
    indicator.style.transform = `translate3d(${left.toFixed(2)}px, 0, 0)`;
    indicator.style.opacity = "1";
    highlightNavLink(activeId);
  }

  let rafScrollScheduled = false;
  function scheduleIndicatorUpdate() {
    if (rafScrollScheduled) return;
    rafScrollScheduled = true;
    window.requestAnimationFrame(() => {
      rafScrollScheduled = false;
      updateContinuousIndicator();
    });
  }

  // Animação de rolagem suave garantida via JS (easeInOutCubic, ~750ms)
  function smoothScrollTo(targetTop, duration = 750) {
    cancelScrollAnimation();

    const startY = window.scrollY || window.pageYOffset;
    const maxScrollY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const clampedTarget = Math.max(0, Math.min(targetTop, maxScrollY));
    const distance = clampedTarget - startY;

    if (Math.abs(distance) < 1) {
      window.scrollTo(0, clampedTarget);
      updateContinuousIndicator();
      return;
    }

    const startTime = performance.now();

    function step(currentTime) {
      const elapsed = currentTime - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = easeInOutCubic(progress);
      const nextY = startY + distance * eased;

      window.scrollTo(0, nextY);
      updateContinuousIndicator();

      if (progress < 1) {
        scrollAnimationId = window.requestAnimationFrame(step);
      } else {
        scrollAnimationId = null;
      }
    }

    scrollAnimationId = window.requestAnimationFrame(step);
  }

  // Cancela rolagem animada se o usuário assumir o controle manualmente
  window.addEventListener("wheel", cancelScrollAnimation, { passive: true });
  window.addEventListener("touchstart", cancelScrollAnimation, { passive: true });
  window.addEventListener("keydown", (event) => {
    const scrollKeys = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "];
    if (scrollKeys.includes(event.key)) {
      cancelScrollAnimation();
    }
  });

  // Intercepta todos os links internos a[href^="#"]
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", (event) => {
      const href = anchor.getAttribute("href");
      if (!href || href === "#") return;

      const targetId = href.slice(1);
      const targetEl = document.getElementById(targetId);
      if (!targetEl) return;

      event.preventDefault();

      const headerHeight = getHeaderHeight();
      const targetTop =
        targetId === "inicio"
          ? 0
          : Math.max(0, targetEl.getBoundingClientRect().top + window.scrollY - headerHeight - 12);

      smoothScrollTo(targetTop, 750);

      if (history.pushState) {
        history.pushState(null, "", href);
      }
    });
  });

  window.addEventListener("scroll", scheduleIndicatorUpdate, { passive: true });
  window.addEventListener("resize", scheduleIndicatorUpdate);
  window.addEventListener("load", updateContinuousIndicator);
  if (nav && nav.parentElement) {
    nav.parentElement.addEventListener("scroll", scheduleIndicatorUpdate, { passive: true });
  }

  // Recalcula métricas após carregamento das fontes web (Cormorant Garamond, Lora, Plus Jakarta Sans)
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(updateContinuousIndicator);
  }

  // Estado inicial ao carregar a página
  updateContinuousIndicator();
}

// ==========================================================================
// 6. ANIMAÇÕES DE SCROLL & INICIALIZAÇÃO
// ==========================================================================

function initScrollReveal() {
  const revealElements = document.querySelectorAll(".reveal, .reveal-left, .reveal-right");
  if (!revealElements.length) return;

  if (!("IntersectionObserver" in window)) {
    revealElements.forEach((el) => el.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          obs.unobserve(entry.target);
        }
      });
    },
    {
      threshold: 0.08,
      rootMargin: "0px 0px -80px 0px"
    }
  );

  revealElements.forEach((el) => observer.observe(el));
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initScrollReveal);
} else {
  initScrollReveal();
}

function initModalEvents() {
  const pixModal = document.getElementById("pix-modal");
  if (pixModal) {
    pixModal.addEventListener("click", (event) => {
      if (event.target === pixModal) {
        closePixModal();
      }
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closePixModal();
    }
  });
}

function initSearchEvents() {
  const searchInput = document.getElementById("guest-search");
  if (searchInput) {
    searchInput.addEventListener("input", (event) => {
      handleGuestSearch(event.target.value);
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  refreshIcons();
  updateCountdown();
  setInterval(updateCountdown, 1000);
  restoreLockedRsvpStateIfConfirmed();
  initNavigationAndScrollSpy();
  initModalEvents();
  initSearchEvents();
  loadGuestsData();
});
