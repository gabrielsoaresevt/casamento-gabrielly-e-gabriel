/* ==========================================================================
   Casamento Gabrielly & Gabriel — 17 de Abril de 2027
   Contagem regressiva, RSVP em 3 etapas integrado ao Google Sheets (Apps Script),
   Modal Pix, Scroll Spy contínuo e Scroll Reveal direcional
   ========================================================================== */

if ("scrollRestoration" in history) {
  history.scrollRestoration = "manual";
}

function scrollToPageTop() {
  window.scrollTo({ top: 0, left: 0, behavior: "instant" });
}

// ==========================================================================
// CONFIGURAÇÕES PRINCIPAIS
// ==========================================================================

const API_URL =
  "https://script.google.com/macros/s/AKfycbzri8vKN9rel3RNvb7ZFVsFNALI3hKU1Ayxq6PzKGKPMuA6TS3fYHGDIfwMtHP2SHbE/exec";

// Data e hora oficial da cerimônia (Horário de Brasília: -03:00)
const WEDDING_DATE_MS = new Date("2027-04-17T18:00:00-03:00").getTime();

// ==========================================================================
// ESTADO GLOBAL
// ==========================================================================

let toastTimeout = null;
let searchDebounceTimer = null;
let activeSearchSeq = 0;
let smoothScrollToPosition = null;

const rsvpState = {
  searchGroups: [],
  familiaId: "",
  titularName: "",
  members: [], // { row, familiaId, nome, rawStatus, selectedStatus, telefone, atualizadoEm }
  hasPreviousResponse: false,
  lastUpdated: "",
  telefoneRow: null,
  existingPhone: "",
  existingPhoneHolderName: "",
  isEditingPhone: false,
  lastSubmittedSummaryText: ""
};

// ==========================================================================
// UTILITÁRIOS
// ==========================================================================

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons();
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeText(str) {
  return String(str ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

// Máscara dinâmica (xx) xxxxx-xxxx (máximo 11 dígitos numéricos)
function formatPhoneMask(rawValue) {
  const digits = String(rawValue ?? "")
    .replace(/\D/g, "")
    .slice(0, 11);

  if (digits.length === 0) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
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
// 2. SISTEMA DE CONFIRMAÇÃO DE PRESENÇA (RSVP 3 ETAPAS — GOOGLE SHEETS)
// ==========================================================================

function normalizeApiStatus(rawStatus) {
  const norm = normalizeText(rawStatus);
  if (norm === "confirmado") return "Confirmado";
  if (norm === "nao podera ir") return "Não poderá ir";
  return "";
}

function goToStep(stepNumber, options = {}) {
  const { scroll = true } = options;
  const stepper = document.getElementById("rsvp-stepper");
  if (stepper) stepper.classList.remove("hidden");

  [1, 2, 3].forEach((num) => {
    const stepEl = document.getElementById(`rsvp-step-${num}`);
    if (stepEl) stepEl.classList.toggle("hidden", num !== stepNumber);

    const badge = document.getElementById(`step-badge-${num}`);
    if (!badge) return;

    if (num === stepNumber) {
      badge.className =
        "flex items-center gap-2 px-3.5 py-2 rounded-full bg-gold text-white shadow-sm transition-colors";
    } else if (num < stepNumber) {
      badge.className =
        "flex items-center gap-2 px-3.5 py-2 rounded-full bg-champagne text-gold-dark border border-gold/40 transition-colors";
    } else {
      badge.className =
        "flex items-center gap-2 px-3.5 py-2 rounded-full bg-white text-ink/60 border border-gold/25 transition-colors";
    }
  });

  const successEl = document.getElementById("rsvp-success");
  if (successEl) successEl.classList.add("hidden");

  const step2Err = document.getElementById("step-2-error");
  if (step2Err) step2Err.classList.add("hidden");

  const step3Err = document.getElementById("step-3-error");
  if (step3Err) step3Err.classList.add("hidden");

  refreshIcons();

  if (scroll) {
    window.requestAnimationFrame(() => {
      scrollToRsvpCard(520);
    });
  }
}

function setSearchLoading(isLoading) {
  const loadingEl = document.getElementById("rsvp-loading");
  const btn = document.getElementById("rsvp-search-btn");
  const btnLabel = document.getElementById("rsvp-search-btn-label");

  if (loadingEl) loadingEl.classList.toggle("hidden", !isLoading);
  if (btn) btn.disabled = isLoading;
  if (btnLabel) btnLabel.textContent = isLoading ? "Buscando..." : "Buscar convite";
}

function renderSearchMessage(message) {
  const container = document.getElementById("search-results");
  if (!container) return;

  if (!message) {
    container.innerHTML = "";
    return;
  }

  container.innerHTML = `
    <div class="p-4 rounded-2xl bg-ivory border border-gold/25 text-ink/80 text-sm sm:text-base text-center leading-relaxed">
      ${escapeHtml(message)}
    </div>
  `;
}

function groupResultsByFamily(results) {
  const map = new Map();

  results.forEach((item) => {
    const key =
      String(item.familiaId ?? item.Familia_ID ?? "familia-unica").trim() || "familia-unica";
    if (!map.has(key)) {
      map.set(key, []);
    }
    map.get(key).push(item);
  });

  return Array.from(map.entries()).map(([familiaId, members]) => ({
    familiaId,
    members
  }));
}

function renderSearchSuggestions(groups) {
  const container = document.getElementById("search-results");
  if (!container) return;

  rsvpState.searchGroups = groups;

  container.innerHTML = groups
    .map((group, idx) => {
      const members = group.members || [];
      const firstMember = members[0];
      const titular = firstMember ? String(firstMember.nome ?? "").trim() : "Convite";
      const others = members.slice(1).map((m) => String(m.nome ?? "").trim()).filter(Boolean);

      const hasAnswered = members.some((m) => {
        const st = String(m.status ?? "").trim();
        const upd = String(m.atualizadoEm ?? "").trim();
        return (st !== "" && normalizeText(st) !== "pendente") || upd !== "";
      });

      const subtitle =
        others.length > 0
          ? `Acompanhantes: ${others.map(escapeHtml).join(", ")}`
          : "Convite individual";

      const answeredBadge = hasAnswered
        ? `<span class="text-xs px-2 py-0.5 rounded-md bg-champagne text-gold-dark border border-gold/30 font-medium">Já respondido</span>`
        : "";

      return `
        <button
          type="button"
          data-group-index="${idx}"
          class="rsvp-suggestion-btn w-full text-left p-4 rounded-2xl bg-ivory hover:bg-champagne border border-gold/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors group"
        >
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <p class="font-semibold text-ink text-base sm:text-lg group-hover:text-gold-dark transition-colors">
                ${escapeHtml(titular)}
              </p>
              ${answeredBadge}
            </div>
            <p class="text-sm text-ink/70 mt-0.5 leading-snug">${subtitle}</p>
          </div>
          <span class="btn-gold-metal px-4 py-2 rounded-full text-white text-xs sm:text-sm font-semibold shrink-0 self-start sm:self-center whitespace-nowrap">
            Realizar confirmação
          </span>
        </button>
      `;
    })
    .join("");

  container.querySelectorAll(".rsvp-suggestion-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.getAttribute("data-group-index"));
      const selectedGroup = rsvpState.searchGroups[idx];
      if (selectedGroup) {
        openFamilyRsvp(selectedGroup);
      }
    });
  });

  refreshIcons();
}

// Busca na API do Google Apps Script (chamada tanto ao digitar quanto ao clicar em "Buscar convite" / Enter)
async function performGuestSearch(isExplicitTrigger) {
  const input = document.getElementById("guest-search");
  if (!input) return;

  const termo = input.value.trim();

  if (termo.length < 3) {
    activeSearchSeq += 1;
    setSearchLoading(false);
    if (isExplicitTrigger) {
      renderSearchMessage("Digite pelo menos 3 caracteres do seu nome ou sobrenome para buscar.");
      input.focus();
    } else {
      renderSearchMessage("");
    }
    return;
  }

  const currentSeq = ++activeSearchSeq;
  setSearchLoading(true);

  try {
    const response = await fetch(`${API_URL}?q=${encodeURIComponent(termo)}`);
    if (!response.ok) {
      throw new Error(`Erro HTTP ${response.status}`);
    }

    const data = await response.json();
    if (currentSeq !== activeSearchSeq) return; // Ignora resposta antiga se o usuário continuou digitando

    if (data && (data.erro || data.error)) {
      throw new Error(data.erro || data.error);
    }

    const resultados = Array.isArray(data?.resultados)
      ? data.resultados
      : Array.isArray(data)
        ? data
        : [];

    if (resultados.length === 0) {
      renderSearchMessage(
        "Não encontramos esse nome. Verifique se digitou corretamente, tente pesquisar apenas pelo sobrenome ou pelas iniciais do nome."
      );
      scrollSearchInputToTopOnMobile();
      return;
    }

    const groups = groupResultsByFamily(resultados);
    renderSearchSuggestions(groups);
    scrollSearchInputToTopOnMobile();
  } catch (error) {
    if (currentSeq !== activeSearchSeq) return;
    console.error("Erro ao consultar a lista de convidados:", error);
    renderSearchMessage(
      "Não foi possível consultar a lista no momento. Verifique sua conexão e tente novamente."
    );
  } finally {
    if (currentSeq === activeSearchSeq) {
      setSearchLoading(false);
    }
  }
}

function scrollToRsvpCard(duration = 520) {
  const rsvpCard = document.getElementById("rsvp-card") || document.getElementById("rsvp");
  if (!rsvpCard) return;

  const header = document.getElementById("site-header") || document.querySelector("header");
  const offset = (header ? header.offsetHeight : 0) + 16;
  const targetTop = Math.max(
    0,
    rsvpCard.getBoundingClientRect().top + window.scrollY - offset
  );

  if (typeof smoothScrollToPosition === "function") {
    smoothScrollToPosition(targetTop, duration);
  } else {
    window.scrollTo({ top: targetTop, behavior: "smooth" });
  }
}

function scrollToRsvpSection(duration = 650) {
  const rsvpSection = document.getElementById("rsvp");
  if (!rsvpSection) return;

  const header = document.getElementById("site-header") || document.querySelector("header");
  const offset = (header ? header.offsetHeight : 0) + 16;
  const targetTop = Math.max(
    0,
    rsvpSection.getBoundingClientRect().top + window.scrollY - offset
  );

  if (typeof smoothScrollToPosition === "function") {
    smoothScrollToPosition(targetTop, duration);
  } else {
    window.scrollTo({ top: targetTop, behavior: "smooth" });
  }
}

function scrollSearchInputToTopOnMobile() {
  if (window.innerWidth > 768) return;

  const searchBlock =
    document.getElementById("rsvp-step-1") || document.getElementById("guest-search");
  if (!searchBlock || searchBlock.classList.contains("hidden")) return;

  const header = document.getElementById("site-header") || document.querySelector("header");
  const desiredTop = (header ? header.offsetHeight : 0) + 12;
  const rect = searchBlock.getBoundingClientRect();

  // Evita tremores caso o campo já esteja bem posicionado no topo
  if (Math.abs(rect.top - desiredTop) < 28) return;

  const targetTop = Math.max(0, rect.top + window.scrollY - desiredTop);
  if (typeof smoothScrollToPosition === "function") {
    smoothScrollToPosition(targetTop, 420);
  } else {
    window.scrollTo({ top: targetTop, behavior: "smooth" });
  }
}

function updateMessageCounter() {
  const msgInput = document.getElementById("guest-message");
  const counterEl = document.getElementById("guest-message-counter");
  if (!msgInput || !counterEl) return;

  const max = Number(msgInput.getAttribute("maxlength")) || 500;
  const current = Math.min(msgInput.value.length, max);
  counterEl.textContent = `${current} / ${max}`;
}

function clearGuestSearch(shouldFocus = true) {
  const input = document.getElementById("guest-search");
  const clearBtn = document.getElementById("clear-search-btn");
  clearTimeout(searchDebounceTimer);
  activeSearchSeq += 1;
  setSearchLoading(false);
  renderSearchMessage("");

  if (input) {
    input.value = "";
    if (shouldFocus) {
      input.focus();
    }
  }
  if (clearBtn) {
    clearBtn.classList.add("hidden");
  }
}

function isValidRegisteredPhone(telefone) {
  const value = String(telefone ?? "").trim();
  if (!value) return false;
  if (normalizeText(value).startsWith("mesmo contato")) return false;
  return formatPhoneMask(value) !== "";
}

function openFamilyRsvp(familyGroup) {
  const rawMembers = familyGroup.members || [];
  if (rawMembers.length === 0) return;

  const searchInputEl = document.getElementById("guest-search");
  if (searchInputEl && document.activeElement === searchInputEl) {
    searchInputEl.blur();
  }

  rsvpState.familiaId = familyGroup.familiaId;
  rsvpState.members = rawMembers.map((item) => {
    const rawStatus = String(item.status ?? "").trim();
    return {
      row: item.row,
      familiaId: item.familiaId,
      nome: String(item.nome ?? "").trim(),
      rawStatus,
      selectedStatus: normalizeApiStatus(rawStatus),
      telefone: String(item.telefone ?? "").trim(),
      atualizadoEm: String(item.atualizadoEm ?? "").trim()
    };
  });

  rsvpState.titularName = rsvpState.members[0]?.nome || "Convite";

  // Detecta se pelo menos um convidado já respondeu anteriormente
  rsvpState.hasPreviousResponse = rsvpState.members.some(
    (m) =>
      (m.rawStatus !== "" && normalizeText(m.rawStatus) !== "pendente") ||
      m.atualizadoEm !== ""
  );
  rsvpState.lastUpdated =
    rsvpState.members.map((m) => m.atualizadoEm).find((val) => val !== "") || "";

  // Identifica o titular do telefone: primeiro membro com telefone válido (ignorando "Mesmo contato..."), senão o primeiro da família
  const validPhoneHolder = rsvpState.members.find((m) =>
    isValidRegisteredPhone(m.telefone)
  );
  const phoneHolder = validPhoneHolder || rsvpState.members[0];
  rsvpState.telefoneRow = phoneHolder ? phoneHolder.row : null;
  rsvpState.existingPhone = validPhoneHolder
    ? formatPhoneMask(validPhoneHolder.telefone)
    : "";
  rsvpState.existingPhoneHolderName = validPhoneHolder ? validPhoneHolder.nome : "";
  rsvpState.isEditingPhone = rsvpState.existingPhone === "";

  // Preenche cabeçalho da Etapa 2
  const titleEl = document.getElementById("selected-invite-title");
  const codeEl = document.getElementById("selected-invite-code");
  if (titleEl) titleEl.textContent = rsvpState.titularName;
  if (codeEl) {
    const count = rsvpState.members.length;
    codeEl.textContent =
      count === 1 ? "1 pessoa neste convite" : `${count} pessoas neste convite`;
  }

  // Aviso discreto quando já houve resposta anterior
  const noticeBox = document.getElementById("rsvp-previous-notice");
  const noticeText = document.getElementById("rsvp-previous-notice-text");
  if (noticeBox && noticeText) {
    if (rsvpState.hasPreviousResponse) {
      const updatedSuffix = rsvpState.lastUpdated
        ? ` — última atualização em ${rsvpState.lastUpdated}`
        : "";
      noticeText.textContent = `Você já respondeu este convite anteriormente${updatedSuffix}. Se precisar alterar alguma confirmação, é só atualizar abaixo e salvar novamente.`;
      noticeBox.classList.remove("hidden");
    } else {
      noticeText.textContent = "";
      noticeBox.classList.add("hidden");
    }
  }

  // Ajusta o texto do botão de envio final na Etapa 3
  const submitLabel = document.getElementById("btn-submit-rsvp-label");
  if (submitLabel) {
    submitLabel.textContent = rsvpState.hasPreviousResponse
      ? "Atualizar Confirmação"
      : "Confirmar Presença";
  }

  const msgInput = document.getElementById("guest-message");
  if (msgInput) msgInput.value = "";
  updateMessageCounter();

  renderMembersChecklist();
  updateLiveTotals();
  renderPhoneSection();
  goToStep(2);
}

function renderMembersChecklist() {
  const listEl = document.getElementById("members-list");
  if (!listEl) return;

  listEl.innerHTML = rsvpState.members
    .map((member, idx) => {
      const isGoing = member.selectedStatus === "Confirmado";
      const isNotGoing = member.selectedStatus === "Não poderá ir";

      return `
        <div class="p-4 rounded-2xl border ${isGoing ? "border-gold/40 bg-ivory" : isNotGoing ? "border-gold/20 bg-white/75" : "border-gold/25 bg-ivory/80"} transition-colors">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span class="font-semibold text-base sm:text-lg text-ink leading-snug">
              ${escapeHtml(member.nome)}
            </span>

            <!-- Toggles individuais estilo pill: Vou / Não vou -->
            <div class="grid grid-cols-2 sm:flex items-center gap-2 shrink-0" role="group" aria-label="Presença de ${escapeHtml(member.nome)}">
              <button
                type="button"
                data-member-index="${idx}"
                data-status="Confirmado"
                aria-pressed="${isGoing ? "true" : "false"}"
                class="rsvp-toggle-btn rsvp-pill ${isGoing ? "is-going" : ""}"
              >
                <i data-lucide="check" class="w-3.5 h-3.5"></i>
                <span>Vou</span>
              </button>
              <button
                type="button"
                data-member-index="${idx}"
                data-status="Não poderá ir"
                aria-pressed="${isNotGoing ? "true" : "false"}"
                class="rsvp-toggle-btn rsvp-pill ${isNotGoing ? "is-not-going" : ""}"
              >
                <i data-lucide="x" class="w-3.5 h-3.5"></i>
                <span>Não vou</span>
              </button>
            </div>
          </div>
        </div>
      `;
    })
    .join("");

  listEl.querySelectorAll(".rsvp-toggle-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.getAttribute("data-member-index"));
      const nextStatus = btn.getAttribute("data-status");
      if (rsvpState.members[idx] && nextStatus) {
        rsvpState.members[idx].selectedStatus = nextStatus;
        const errBox = document.getElementById("step-2-error");
        if (errBox) errBox.classList.add("hidden");
        renderMembersChecklist();
        updateLiveTotals();
      }
    });
  });

  refreshIcons();
}

function updateLiveTotals() {
  const goingCount = rsvpState.members.filter((m) => m.selectedStatus === "Confirmado").length;
  const notGoingCount = rsvpState.members.filter(
    (m) => m.selectedStatus === "Não poderá ir"
  ).length;
  const pendingCount = rsvpState.members.length - goingCount - notGoingCount;

  const totalEl = document.getElementById("live-total-summary");
  const breakdownEl = document.getElementById("live-breakdown-summary");

  if (totalEl) {
    totalEl.textContent = goingCount === 1 ? "1 pessoa" : `${goingCount} pessoas`;
  }

  if (breakdownEl) {
    const parts = [
      `${goingCount} ${goingCount === 1 ? "confirmado" : "confirmados"}`,
      `${notGoingCount} não ${notGoingCount === 1 ? "poderá ir" : "poderão ir"}`
    ];
    if (pendingCount > 0) {
      parts.push(`${pendingCount} ${pendingCount === 1 ? "sem resposta" : "sem resposta"}`);
    }
    breakdownEl.textContent = parts.join(" • ");
  }
}

function renderPhoneSection() {
  const existingBox = document.getElementById("rsvp-phone-existing-box");
  const existingValueEl = document.getElementById("rsvp-phone-existing-value");
  const inputBox = document.getElementById("rsvp-phone-input-box");
  const phoneInput = document.getElementById("guest-phone");
  const cancelBtn = document.getElementById("rsvp-phone-cancel-btn");

  if (!existingBox || !inputBox || !phoneInput) return;

  if (rsvpState.existingPhone && !rsvpState.isEditingPhone) {
    const existingLabelEl =
      document.getElementById("rsvp-phone-existing-label") ||
      existingValueEl?.previousElementSibling ||
      existingBox.querySelector("span");
    if (existingLabelEl) {
      existingLabelEl.textContent = rsvpState.existingPhoneHolderName
        ? `Contato cadastrado (${rsvpState.existingPhoneHolderName}):`
        : "Contato cadastrado:";
    }
    if (existingValueEl) existingValueEl.textContent = rsvpState.existingPhone;
    existingBox.classList.remove("hidden");
    inputBox.classList.add("hidden");
    phoneInput.value = "";
    if (cancelBtn) cancelBtn.classList.add("hidden");
  } else {
    existingBox.classList.add("hidden");
    inputBox.classList.remove("hidden");
    if (cancelBtn) {
      cancelBtn.classList.toggle("hidden", !rsvpState.existingPhone);
    }
  }
}

function getTelefoneToSend() {
  const phoneInput = document.getElementById("guest-phone");
  if (!rsvpState.isEditingPhone || !phoneInput) {
    return { valid: true, value: "" };
  }

  const formatted = formatPhoneMask(phoneInput.value);
  const digits = formatted.replace(/\D/g, "");

  if (digits.length > 0 && digits.length < 10) {
    return {
      valid: false,
      error: "Digite o telefone completo com DDD (apenas números) ou deixe o campo em branco."
    };
  }

  if (digits.length >= 10 && formatted !== rsvpState.existingPhone) {
    return { valid: true, value: formatted };
  }

  return { valid: true, value: "" };
}

function validateAndGoToStep3() {
  if (rsvpState.members.length === 0) return;

  const errorBox = document.getElementById("step-2-error");
  if (errorBox) errorBox.classList.add("hidden");

  const unanswered = rsvpState.members.find(
    (m) => m.selectedStatus !== "Confirmado" && m.selectedStatus !== "Não poderá ir"
  );
  if (unanswered) {
    const msg = `Por favor, selecione "Vou" ou "Não vou" para ${unanswered.nome} antes de continuar.`;
    if (errorBox) {
      errorBox.textContent = msg;
      errorBox.classList.remove("hidden");
    }
    return;
  }

  const phoneCheck = getTelefoneToSend();
  if (!phoneCheck.valid) {
    if (errorBox) {
      errorBox.textContent = phoneCheck.error;
      errorBox.classList.remove("hidden");
    }
    document.getElementById("guest-phone")?.focus();
    return;
  }

  const going = rsvpState.members.filter((m) => m.selectedStatus === "Confirmado");
  const notGoing = rsvpState.members.filter((m) => m.selectedStatus === "Não poderá ir");
  const message = (document.getElementById("guest-message")?.value || "").trim();

  const displayedPhone = phoneCheck.value || rsvpState.existingPhone;
  const phoneLabel = phoneCheck.value
    ? `${escapeHtml(phoneCheck.value)} <span class="text-xs text-gold-dark font-medium">(novo número)</span>`
    : displayedPhone
      ? `${escapeHtml(displayedPhone)} <span class="text-xs text-ink/60">(mantido)</span>`
      : "";

  const goingHtml =
    going.length > 0
      ? going
          .map(
            (m) =>
              `<li class="flex items-center gap-2"><span class="w-2 h-2 rounded-full bg-emerald-600 shrink-0"></span><span><strong>${escapeHtml(m.nome)}</strong></span></li>`
          )
          .join("")
      : `<li class="text-ink/70 italic">Nenhuma pessoa marcada como confirmada.</li>`;

  const notGoingHtml =
    notGoing.length > 0
      ? `
        <div class="pt-3 border-t border-gold/20">
          <span class="text-xs uppercase tracking-wider font-bold text-ink/65 block mb-1.5">
            Não poderão ir (${notGoing.length})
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
      <div>
        <span class="text-xs uppercase tracking-wider font-bold text-emerald-700 block mb-1.5">
          Presença confirmada (${going.length})
        </span>
        <ul class="space-y-1.5">${goingHtml}</ul>
      </div>

      ${notGoingHtml}

      ${phoneLabel ? `<p class="pt-3 border-t border-gold/20 text-sm sm:text-base"><span class="text-ink/65 font-medium">WhatsApp / Telefone:</span> <strong>${phoneLabel}</strong></p>` : ""}
      ${message ? `<p class="pt-3 border-t border-gold/20 text-sm sm:text-base"><span class="text-ink/65 font-medium">Recado aos noivos:</span> <span class="italic font-serif">“${escapeHtml(message)}”</span></p>` : ""}
    `;
  }

  goToStep(3);
}

async function submitRSVP() {
  if (rsvpState.members.length === 0) return;

  const step3Err = document.getElementById("step-3-error");
  if (step3Err) step3Err.classList.add("hidden");

  const phoneCheck = getTelefoneToSend();
  if (!phoneCheck.valid) {
    goToStep(2);
    const step2Err = document.getElementById("step-2-error");
    if (step2Err) {
      step2Err.textContent = phoneCheck.error;
      step2Err.classList.remove("hidden");
    }
    return;
  }

  const recado = (document.getElementById("guest-message")?.value || "").trim();

  const payload = {
    telefone: phoneCheck.value,
    telefoneRow: rsvpState.telefoneRow,
    recado,
    respostas: rsvpState.members.map((m) => ({
      row: m.row,
      status: m.selectedStatus
    }))
  };

  const submitBtn = document.getElementById("btn-submit-rsvp");
  const submitLabel = document.getElementById("btn-submit-rsvp-label");
  const backBtn = document.getElementById("btn-back-edit");
  const defaultLabel = rsvpState.hasPreviousResponse
    ? "Atualizar Confirmação"
    : "Confirmar Presença";

  if (submitBtn) submitBtn.disabled = true;
  if (backBtn) backBtn.disabled = true;
  if (submitLabel) submitLabel.textContent = "Salvando...";

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error(`Erro HTTP ${response.status}`);
    }

    const rawText = await response.text();
    if (rawText) {
      try {
        const result = JSON.parse(rawText);
        if (result && (result.erro || result.error || result.ok === false)) {
          throw new Error(result.erro || result.error || "Erro ao salvar confirmação.");
        }
      } catch (parseErr) {
        if (!(parseErr instanceof SyntaxError)) {
          throw parseErr;
        }
      }
    }

    const going = rsvpState.members.filter((m) => m.selectedStatus === "Confirmado");
    const notGoing = rsvpState.members.filter((m) => m.selectedStatus === "Não poderá ir");

    rsvpState.lastSubmittedSummaryText = [
      "Confirmação de presença — Casamento Gabrielly & Gabriel",
      "Data: Sábado, 17 de Abril de 2027 às 18h00",
      `Confirmados (${going.length}): ${going.map((m) => m.nome).join(", ") || "Nenhum"}`,
      notGoing.length > 0 ? `Não poderão ir: ${notGoing.map((m) => m.nome).join(", ")}` : null
    ]
      .filter(Boolean)
      .join("\n");

    const titleEl = document.getElementById("rsvp-success-title");
    const descEl = document.getElementById("rsvp-success-desc");

    if (titleEl && descEl) {
      if (rsvpState.hasPreviousResponse) {
        titleEl.textContent = "Confirmação atualizada com sucesso!";
        descEl.textContent =
          going.length > 0
            ? "Suas alterações foram salvas com carinho. Será uma alegria imensa celebrar este momento com vocês!"
            : "Suas alterações foram registradas. Sentiremos sua falta, mas agradecemos muito por nos avisar!";
      } else if (going.length > 0) {
        titleEl.textContent = "Presença confirmada com carinho!";
        descEl.textContent =
          "Muito obrigado por responder ao nosso convite! Caso precise alterar alguma confirmação no futuro, basta buscar seu nome novamente por aqui.";
      } else {
        titleEl.textContent = "Agradecemos pelo aviso!";
        descEl.textContent =
          "Sua resposta foi registrada com sucesso. Sentiremos sua falta, mas agradecemos de coração pelo carinho!";
      }
    }

    const msgInputAfterSubmit = document.getElementById("guest-message");
    if (msgInputAfterSubmit) msgInputAfterSubmit.value = "";
    updateMessageCounter();

    const stepper = document.getElementById("rsvp-stepper");
    if (stepper) stepper.classList.add("hidden");
    [1, 2, 3].forEach((n) => document.getElementById(`rsvp-step-${n}`)?.classList.add("hidden"));
    document.getElementById("rsvp-success")?.classList.remove("hidden");
    refreshIcons();
    window.requestAnimationFrame(() => {
      scrollToRsvpCard(520);
    });
    showToast("Confirmação salva com sucesso!");
  } catch (error) {
    console.error("Erro ao enviar confirmação:", error);
    if (step3Err) {
      step3Err.textContent =
        "Ocorreu um erro ao salvar sua confirmação. Por favor, tente novamente em instantes.";
      step3Err.classList.remove("hidden");
    }
    showToast("Erro ao salvar. Tente novamente.");
  } finally {
    if (submitBtn) submitBtn.disabled = false;
    if (backBtn) backBtn.disabled = false;
    if (submitLabel) submitLabel.textContent = defaultLabel;
    refreshIcons();
  }
}

function resetRsvpToSearch() {
  const phoneInput = document.getElementById("guest-phone");
  const msgInput = document.getElementById("guest-message");
  if (phoneInput) phoneInput.value = "";
  if (msgInput) msgInput.value = "";
  updateMessageCounter();

  rsvpState.members = [];
  rsvpState.searchGroups = [];
  rsvpState.existingPhone = "";
  rsvpState.existingPhoneHolderName = "";
  rsvpState.lastSubmittedSummaryText = "";

  clearGuestSearch(false);
  goToStep(1, { scroll: true });
}

function initRsvpEvents() {
  const searchInput = document.getElementById("guest-search");
  const clearBtn = document.getElementById("clear-search-btn");
  const searchBtn = document.getElementById("rsvp-search-btn");
  const changeInviteBtn = document.getElementById("rsvp-change-invite-btn");
  const backStep1Btn = document.getElementById("rsvp-back-step1-btn");
  const goReviewBtn = document.getElementById("rsvp-go-review-btn");
  const backEditBtn = document.getElementById("btn-back-edit");
  const submitBtn = document.getElementById("btn-submit-rsvp");
  const copySummaryBtn = document.getElementById("btn-copy-summary");
  const newSearchBtn = document.getElementById("rsvp-new-search-btn");
  const phoneInput = document.getElementById("guest-phone");
  const msgInput = document.getElementById("guest-message");
  const changePhoneBtn = document.getElementById("rsvp-phone-change-btn");
  const cancelPhoneBtn = document.getElementById("rsvp-phone-cancel-btn");

  if (searchInput) {
    // No mobile, aguarda o teclado virtual abrir (~300ms) e sobe o campo de busca para o topo
    searchInput.addEventListener("focus", () => {
      if (window.innerWidth <= 768) {
        setTimeout(scrollSearchInputToTopOnMobile, 300);
      }
    });

    // Busca dinâmica com debounce (350ms) ao digitar >= 3 letras
    searchInput.addEventListener("input", () => {
      const val = searchInput.value.trim();
      if (clearBtn) {
        clearBtn.classList.toggle("hidden", val.length === 0);
      }

      if (window.innerWidth <= 768 && val.length >= 1) {
        scrollSearchInputToTopOnMobile();
      }

      clearTimeout(searchDebounceTimer);
      if (val.length < 3) {
        activeSearchSeq += 1;
        setSearchLoading(false);
        renderSearchMessage("");
        return;
      }

      searchDebounceTimer = setTimeout(() => {
        performGuestSearch(false);
      }, 350);
    });

    // Busca imediata ao pressionar Enter (sem recarregar a página)
    searchInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        clearTimeout(searchDebounceTimer);
        performGuestSearch(true);
      }
    });
  }

  if (searchBtn) {
    searchBtn.addEventListener("click", (event) => {
      event.preventDefault();
      clearTimeout(searchDebounceTimer);
      performGuestSearch(true);
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", () => clearGuestSearch(true));
  }

  if (changeInviteBtn) {
    changeInviteBtn.addEventListener("click", () => {
      goToStep(1, { scroll: true });
    });
  }

  if (backStep1Btn) {
    backStep1Btn.addEventListener("click", () => {
      goToStep(1, { scroll: true });
    });
  }

  if (goReviewBtn) {
    goReviewBtn.addEventListener("click", validateAndGoToStep3);
  }

  if (backEditBtn) {
    backEditBtn.addEventListener("click", () => {
      goToStep(2, { scroll: true });
    });
  }

  if (submitBtn) {
    submitBtn.addEventListener("click", (event) => {
      event.preventDefault();
      submitRSVP();
    });
  }

  if (copySummaryBtn) {
    copySummaryBtn.addEventListener("click", () => {
      if (rsvpState.lastSubmittedSummaryText) {
        copyText(rsvpState.lastSubmittedSummaryText, "Comprovante copiado!");
      }
    });
  }

  if (newSearchBtn) {
    newSearchBtn.addEventListener("click", resetRsvpToSearch);
  }

  if (phoneInput) {
    phoneInput.addEventListener("input", (event) => {
      event.target.value = formatPhoneMask(event.target.value);
    });
  }

  if (msgInput) {
    msgInput.addEventListener("input", updateMessageCounter);
    updateMessageCounter();
  }

  if (changePhoneBtn) {
    changePhoneBtn.addEventListener("click", () => {
      rsvpState.isEditingPhone = true;
      renderPhoneSection();
      if (phoneInput) {
        phoneInput.value = "";
        phoneInput.focus();
      }
    });
  }

  if (cancelPhoneBtn) {
    cancelPhoneBtn.addEventListener("click", () => {
      rsvpState.isEditingPhone = false;
      const errBox = document.getElementById("step-2-error");
      if (errBox) errBox.classList.add("hidden");
      renderPhoneSection();
    });
  }
}

// ==========================================================================
// 3. MODAL PIX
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
// 4. ROLAGEM SUAVE (rAF easeInOutCubic) E BARRA DOURADA CONTÍNUA NO SCROLL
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
  let navScrollAnimationId = null;

  function cancelScrollAnimation() {
    if (scrollAnimationId !== null) {
      window.cancelAnimationFrame(scrollAnimationId);
      scrollAnimationId = null;
    }
  }

  function cancelNavScrollAnimation() {
    if (navScrollAnimationId !== null) {
      window.cancelAnimationFrame(navScrollAnimationId);
      navScrollAnimationId = null;
    }
  }

  function animateNavScrollLeft(scrollWrapper, targetLeft, duration = 450) {
    cancelNavScrollAnimation();

    const startLeft = scrollWrapper.scrollLeft;
    const distance = targetLeft - startLeft;
    if (Math.abs(distance) < 1) {
      scrollWrapper.scrollLeft = targetLeft;
      scheduleIndicatorUpdate();
      return;
    }

    const startTime = performance.now();

    function step(currentTime) {
      const elapsed = currentTime - startTime;
      const progress = Math.min(1, elapsed / duration);
      // Curva ease-out cúbica suave
      const eased = 1 - Math.pow(1 - progress, 3);

      scrollWrapper.scrollLeft = startLeft + distance * eased;
      updateContinuousIndicator();

      if (progress < 1) {
        navScrollAnimationId = window.requestAnimationFrame(step);
      } else {
        navScrollAnimationId = null;
      }
    }

    navScrollAnimationId = window.requestAnimationFrame(step);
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

    if (activeLink && nav) {
      const scrollWrapper = nav.parentElement;
      if (scrollWrapper && scrollWrapper.scrollWidth > scrollWrapper.clientWidth) {
        const maxScrollLeft = scrollWrapper.scrollWidth - scrollWrapper.clientWidth;
        const centeredLeft =
          activeLink.offsetLeft - (scrollWrapper.clientWidth - activeLink.offsetWidth) / 2;
        const targetLeft = Math.max(0, Math.min(maxScrollLeft, centeredLeft));

        if (Math.abs(scrollWrapper.scrollLeft - targetLeft) > 2) {
          animateNavScrollLeft(scrollWrapper, targetLeft, 450);
        }
      }
    }
  }

  function updateContinuousIndicator() {
    if (!indicator || !nav || sectionEntries.length === 0) return;

    const scrollY = window.scrollY || window.pageYOffset;
    const headerHeight = getHeaderHeight();
    const maxScrollY = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

    const sectionTops = sectionEntries.map(({ section }) =>
      Math.max(0, section.getBoundingClientRect().top + scrollY - headerHeight - 12)
    );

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
      left = linkMetrics[0].left;
      width = linkMetrics[0].width;
      activeId = sectionEntries[0].id;
    } else if (scrollY >= sectionTops[lastIdx]) {
      left = linkMetrics[lastIdx].left;
      width = linkMetrics[lastIdx].width;
      activeId = sectionEntries[lastIdx].id;
    } else {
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

  smoothScrollToPosition = smoothScrollTo;

  window.addEventListener("wheel", cancelScrollAnimation, { passive: true });
  window.addEventListener("touchstart", cancelScrollAnimation, { passive: true });
  window.addEventListener("keydown", (event) => {
    const scrollKeys = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "];
    if (scrollKeys.includes(event.key)) {
      cancelScrollAnimation();
    }
  });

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
    nav.parentElement.addEventListener("touchstart", cancelNavScrollAnimation, { passive: true });
    nav.parentElement.addEventListener("pointerdown", cancelNavScrollAnimation, { passive: true });
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(updateContinuousIndicator);
  }

  updateContinuousIndicator();
}

// ==========================================================================
// 5. ANIMAÇÕES DE SCROLL & INICIALIZAÇÃO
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

// ==========================================================================
// 0. TELA INICIAL INTERATIVA: ENVELOPE DE CONVITE 3D
// ==========================================================================

function spawnEnvelopeHearts(container) {
  if (!container) return;

  const colors = ["#D9BA73", "#E8B2BA", "#E5D3B3", "#C9A34E", "#F0C5CC", "#DEC494"];
  const heartConfigs = [
    { x: 24, y: 36, drift: -36, rise: -145, rot: -22, size: 13, delay: 0.0, dur: 1.45 },
    { x: 32, y: 32, drift: -20, rise: -175, rot: 14, size: 16, delay: 0.08, dur: 1.6 },
    { x: 41, y: 38, drift: -10, rise: -155, rot: -14, size: 12, delay: 0.14, dur: 1.4 },
    { x: 48, y: 30, drift: 8, rise: -195, rot: 18, size: 17, delay: 0.04, dur: 1.7 },
    { x: 54, y: 35, drift: -14, rise: -165, rot: -18, size: 13, delay: 0.18, dur: 1.5 },
    { x: 60, y: 31, drift: 22, rise: -180, rot: 22, size: 15, delay: 0.1, dur: 1.62 },
    { x: 68, y: 36, drift: 30, rise: -150, rot: -16, size: 12, delay: 0.22, dur: 1.42 },
    { x: 75, y: 34, drift: 40, rise: -168, rot: 24, size: 14, delay: 0.06, dur: 1.55 },
    { x: 28, y: 40, drift: -28, rise: -135, rot: 12, size: 11, delay: 0.28, dur: 1.38 },
    { x: 45, y: 34, drift: 16, rise: -160, rot: -20, size: 14, delay: 0.24, dur: 1.5 },
    { x: 57, y: 39, drift: -6, rise: -142, rot: 15, size: 11, delay: 0.32, dur: 1.36 },
    { x: 71, y: 40, drift: 26, rise: -148, rot: -12, size: 15, delay: 0.16, dur: 1.52 }
  ];

  const heartSvg =
    '<svg viewBox="0 0 16 14" fill="currentColor" aria-hidden="true"><path d="M8 13.2C8 13.2 1.2 8.7 1.2 4.3C1.2 2.1 2.9 0.6 5 0.6C6.3 0.6 7.4 1.3 8 2.4C8.6 1.3 9.7 0.6 11 0.6C13.1 0.6 14.8 2.1 14.8 4.3C14.8 8.7 8 13.2 8 13.2Z"/></svg>';

  const fragment = document.createDocumentFragment();

  heartConfigs.forEach((cfg, index) => {
    const el = document.createElement("span");
    el.className = "envelope-heart";
    el.style.setProperty("--heart-x", `${cfg.x}%`);
    el.style.setProperty("--heart-y", `${cfg.y}%`);
    el.style.setProperty("--heart-drift", `${cfg.drift}px`);
    el.style.setProperty("--heart-rise", `${cfg.rise}px`);
    el.style.setProperty("--heart-rot", `${cfg.rot}deg`);
    el.style.setProperty("--heart-size", `${cfg.size}px`);
    el.style.setProperty("--heart-delay", `${cfg.delay}s`);
    el.style.setProperty("--heart-duration", `${cfg.dur}s`);
    el.style.setProperty("--heart-scale", String((0.92 + (index % 3) * 0.1).toFixed(2)));
    el.style.setProperty("--heart-color", colors[index % colors.length]);
    el.innerHTML = heartSvg;

    el.addEventListener(
      "animationend",
      () => {
        el.remove();
      },
      { once: true }
    );

    fragment.appendChild(el);
  });

  container.appendChild(fragment);
}

const ENVELOPE_STORAGE_KEY = "convite_aberto";

function isEnvelopeOpenedStored() {
  try {
    return localStorage.getItem(ENVELOPE_STORAGE_KEY) === "true";
  } catch (err) {
    return false;
  }
}

function setEnvelopeOpenedStored(isOpen) {
  try {
    if (isOpen) {
      localStorage.setItem(ENVELOPE_STORAGE_KEY, "true");
    } else {
      localStorage.removeItem(ENVELOPE_STORAGE_KEY);
    }
  } catch (err) {
    // Ignora caso o navegador bloqueie acesso ao localStorage
  }
}

function initEnvelopeIntro() {
  const overlay = document.getElementById("envelope-overlay");
  const wrapper = document.getElementById("envelope-wrapper");
  const sealBtn = document.getElementById("envelope-seal-btn");
  const heartsLayer = document.getElementById("envelope-hearts-layer");

  const storeBtn = document.getElementById("btn-store-envelope");
  const storeModal = document.getElementById("store-envelope-modal");
  const closeStoreModalBtn = document.getElementById("btn-close-store-modal");
  const storeNotYetBtn = document.getElementById("btn-store-not-yet");
  const storeConfirmedBtn = document.getElementById("btn-store-confirmed");

  if (!overlay || !wrapper) {
    document.body.classList.remove("envelope-lock");
    document.documentElement.classList.remove("envelope-already-open");
    return;
  }

  let isAnimating = false;

  if (isEnvelopeOpenedStored()) {
    overlay.style.display = "none";
    overlay.setAttribute("aria-hidden", "true");
    document.body.classList.remove("envelope-lock");
    document.documentElement.classList.remove("envelope-already-open");
  } else {
    document.documentElement.classList.remove("envelope-already-open");
    document.body.classList.add("envelope-lock");
  }

  function openEnvelope() {
    if (isAnimating || overlay.style.display === "none") return;
    isAnimating = true;

    setEnvelopeOpenedStored(true);
    wrapper.style.cursor = "default";

    // 1. Selo desaparece suavemente (opacity: 0; scale: 0.8)
    overlay.classList.add("is-seal-hidden");

    // 2. Aba superior abre em 3D (rotateX(180deg))
    setTimeout(() => {
      overlay.classList.add("is-flap-open");
    }, 260);

    // 3. Cartão interno desliza suavemente para cima + coraçõezinhos flutuantes
    setTimeout(() => {
      overlay.classList.add("is-card-rising");
      spawnEnvelopeHearts(heartsLayer);
    }, 760);

    // 4. Overlay inteiro faz fade-out cinematográfico com leve zoom-in e libera o scroll
    setTimeout(() => {
      scrollToPageTop();
      overlay.classList.add("is-exiting");
    }, 2050);

    setTimeout(() => {
      if (heartsLayer) heartsLayer.innerHTML = "";
      overlay.style.display = "none";
      overlay.setAttribute("aria-hidden", "true");
      document.body.classList.remove("envelope-lock");
      scrollToPageTop();
      window.dispatchEvent(new Event("scroll"));
      isAnimating = false;
    }, 3300);
  }

  function closeEnvelopeReverse() {
    if (isAnimating) return;
    isAnimating = true;

    setEnvelopeOpenedStored(false);
    document.documentElement.classList.remove("envelope-already-open");
    if (heartsLayer) heartsLayer.innerHTML = "";
    document.body.classList.add("envelope-lock");
    wrapper.style.cursor = "default";

    // Prepara o estado inicial da animação reversa: envelope aberto, carta levantada e overlay invisível
    overlay.classList.add(
      "is-closing-reverse",
      "is-seal-hidden",
      "is-flap-open",
      "is-card-rising",
      "is-exiting"
    );
    overlay.style.display = "flex";
    overlay.removeAttribute("aria-hidden");

    // Força reflow para garantir a transição suave de reentrada
    void overlay.offsetWidth;

    // 1. Overlay reaparece suavemente com o envelope aberto e a carta visível
    overlay.classList.remove("is-exiting");

    // 2. Carta desliza de volta para dentro do envelope mantendo opacity: 1
    setTimeout(() => {
      overlay.classList.remove("is-card-rising");
    }, 760);

    // 3. Aba superior fecha em 3D de forma mais ágil e fluida
    setTimeout(() => {
      overlay.classList.remove("is-flap-open");
    }, 1680);

    // 4. Selo de cera dourado e textos retornam suavemente ao lugar
    setTimeout(() => {
      overlay.classList.remove("is-seal-hidden");
    }, 2120);

    // Libera o envelope fechado para poder ser aberto novamente
    setTimeout(() => {
      overlay.classList.remove("is-closing-reverse");
      wrapper.style.cursor = "pointer";
      isAnimating = false;
    }, 2400);
  }

  function openStoreModal() {
    if (!storeModal) return;
    storeModal.classList.remove("hidden");
    storeModal.classList.add("flex");
    refreshIcons();
  }

  function closeStoreModal() {
    if (!storeModal) return;
    storeModal.classList.add("hidden");
    storeModal.classList.remove("flex");
  }

  wrapper.addEventListener("click", openEnvelope);

  if (sealBtn) {
    sealBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      openEnvelope();
    });
  }

  wrapper.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openEnvelope();
    }
  });

  if (storeBtn) {
    storeBtn.addEventListener("click", openStoreModal);
  }

  if (closeStoreModalBtn) {
    closeStoreModalBtn.addEventListener("click", closeStoreModal);
  }

  if (storeModal) {
    storeModal.addEventListener("click", (event) => {
      if (event.target === storeModal) {
        closeStoreModal();
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !storeModal.classList.contains("hidden")) {
        closeStoreModal();
      }
    });
  }

  if (storeNotYetBtn) {
    storeNotYetBtn.addEventListener("click", () => {
      closeStoreModal();
      document.body.classList.remove("envelope-lock");
      document.documentElement.style.overflow = "";
      setTimeout(() => {
        scrollToRsvpSection(850);
      }, 240);
    });
  }

  if (storeConfirmedBtn) {
    storeConfirmedBtn.addEventListener("click", () => {
      closeStoreModal();
      closeEnvelopeReverse();
    });
  }
}

// ==========================================================================
// 6. GALERIA DE FOTOS — CARROSSEL 3D COVERFLOW
// ==========================================================================

function initCoverflowGallery() {
  const shell = document.getElementById("coverflow-gallery");
  const stage = shell?.querySelector(".coverflow-stage");
  const prevBtn = document.getElementById("coverflow-prev");
  const nextBtn = document.getElementById("coverflow-next");
  const baseSlides = stage ? Array.from(stage.querySelectorAll(".coverflow-slide")) : [];

  if (!shell || !stage || baseSlides.length === 0) return;

  // Clona o conjunto de 6 fotos para preencher simetricamente ±1, ±2 e ±3 sem saltos no loop
  baseSlides.forEach((slide) => {
    const img = slide.querySelector("img");
    if (img) img.setAttribute("loading", "eager");
  });

  if (baseSlides.length < 8) {
    const fragment = document.createDocumentFragment();
    baseSlides.forEach((slide, idx) => {
      const clone = slide.cloneNode(true);
      clone.setAttribute("data-index", String(baseSlides.length + idx));
      clone.setAttribute("data-pos", "back");
      fragment.appendChild(clone);
    });
    stage.appendChild(fragment);
  }

  const slides = Array.from(stage.querySelectorAll(".coverflow-slide"));
  const total = slides.length;
  let activeIndex = 0;
  let suppressClickUntil = 0;

  function renderSlides() {
    slides.forEach((slide, index) => {
      let diff = (index - activeIndex + total) % total;
      if (diff > total / 2) {
        diff -= total;
      }

      let pos = "back";
      if (diff >= -3 && diff <= 3) {
        pos = String(diff);
      } else if (diff === -4 || diff === -5) {
        pos = "back-left";
      } else if (diff === 4 || diff === 5) {
        pos = "back-right";
      }

      slide.setAttribute("data-pos", pos);
      slide.setAttribute("aria-hidden", diff < -3 || diff > 3 ? "true" : "false");
    });
  }

  function goToSlide(targetIndex) {
    activeIndex = ((targetIndex % total) + total) % total;
    renderSlides();
  }

  function nextSlide() {
    goToSlide(activeIndex + 1);
  }

  function prevSlide() {
    goToSlide(activeIndex - 1);
  }

  if (prevBtn) {
    prevBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      prevSlide();
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      nextSlide();
    });
  }

  slides.forEach((slide, index) => {
    slide.addEventListener("click", () => {
      if (Date.now() < suppressClickUntil) return;
      if (index !== activeIndex) {
        goToSlide(index);
      }
    });
  });

  // Suporte a swipe/arraste horizontal no celular e desktop
  const viewport = shell.querySelector(".coverflow-viewport");
  let pointerStartX = null;
  let pointerStartY = null;
  let isPointerTracking = false;

  if (viewport) {
    viewport.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      pointerStartX = event.clientX;
      pointerStartY = event.clientY;
      isPointerTracking = true;
    });

    const handlePointerEnd = (event) => {
      if (!isPointerTracking || pointerStartX === null || pointerStartY === null) return;
      const dx = event.clientX - pointerStartX;
      const dy = event.clientY - pointerStartY;
      isPointerTracking = false;
      pointerStartX = null;
      pointerStartY = null;

      if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) {
        suppressClickUntil = Date.now() + 260;
        if (dx < 0) {
          nextSlide();
        } else {
          prevSlide();
        }
      }
    };

    window.addEventListener("pointerup", handlePointerEnd);
    window.addEventListener("pointercancel", () => {
      isPointerTracking = false;
      pointerStartX = null;
      pointerStartY = null;
    });
  }

  // Navegação por setas do teclado no desktop quando a galeria está visível ou em foco
  document.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;

    const activeTag = document.activeElement?.tagName;
    if (
      activeTag === "INPUT" ||
      activeTag === "TEXTAREA" ||
      activeTag === "SELECT" ||
      document.activeElement?.isContentEditable
    ) {
      return;
    }

    if (
      document.body.classList.contains("envelope-lock") ||
      document.body.classList.contains("gifts-panel-open")
    ) {
      return;
    }

    const pixModal = document.getElementById("pix-modal");
    const storeModal = document.getElementById("store-envelope-modal");
    if (
      (pixModal && !pixModal.classList.contains("hidden")) ||
      (storeModal && !storeModal.classList.contains("hidden"))
    ) {
      return;
    }

    const rect = shell.getBoundingClientRect();
    const isFocused = shell.contains(document.activeElement);
    const isVisibleInViewport =
      rect.bottom > window.innerHeight * 0.15 && rect.top < window.innerHeight * 0.85;

    if (!isFocused && !isVisibleInViewport) return;

    event.preventDefault();
    if (event.key === "ArrowRight") {
      nextSlide();
    } else {
      prevSlide();
    }
  });

  renderSlides();
}

window.addEventListener("load", scrollToPageTop);

document.addEventListener("DOMContentLoaded", () => {
  scrollToPageTop();
  initEnvelopeIntro();
  refreshIcons();
  updateCountdown();
  setInterval(updateCountdown, 1000);
  initCoverflowGallery();
  initRsvpEvents();
  initNavigationAndScrollSpy();
  initModalEvents();
});
