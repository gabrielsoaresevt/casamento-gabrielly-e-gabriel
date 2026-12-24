/* ==========================================================================
   Casamento Gabrielly & Gabriel — 17 de Abril de 2027
   Contagem regressiva, RSVP em 3 etapas integrado ao Google Sheets (Apps Script),
   Modal Pix, Scroll Spy contínuo e Scroll Reveal direcional
   ========================================================================== */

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

function goToStep(stepNumber) {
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
          class="rsvp-suggestion-btn w-full text-left p-4 rounded-2xl bg-ivory hover:bg-champagne border border-gold/30 flex items-center justify-between gap-3 transition-colors group"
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
          <span class="px-3.5 py-1.5 rounded-full bg-gold group-hover:bg-gold-dark text-white text-sm font-semibold shrink-0 transition-colors">
            Selecionar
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
        "Não encontramos esse nome na lista. Tente digitar apenas o primeiro nome ou sobrenome, ou fale com os noivos."
      );
      return;
    }

    const groups = groupResultsByFamily(resultados);
    renderSearchSuggestions(groups);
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

function scrollToRsvpSection() {
  const rsvpSection = document.getElementById("rsvp");
  if (!rsvpSection) return;

  const header = document.getElementById("site-header");
  const headerHeight = header ? header.offsetHeight : 80;
  const targetTop = Math.max(
    0,
    rsvpSection.getBoundingClientRect().top + window.scrollY - headerHeight - 12
  );

  window.scrollTo({ top: targetTop, behavior: "smooth" });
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

    const stepper = document.getElementById("rsvp-stepper");
    if (stepper) stepper.classList.add("hidden");
    [1, 2, 3].forEach((n) => document.getElementById(`rsvp-step-${n}`)?.classList.add("hidden"));
    document.getElementById("rsvp-success")?.classList.remove("hidden");
    refreshIcons();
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

  rsvpState.members = [];
  rsvpState.searchGroups = [];
  rsvpState.existingPhone = "";
  rsvpState.existingPhoneHolderName = "";
  rsvpState.lastSubmittedSummaryText = "";

  goToStep(1);
  clearGuestSearch(false);
  scrollToRsvpSection();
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
  const changePhoneBtn = document.getElementById("rsvp-phone-change-btn");
  const cancelPhoneBtn = document.getElementById("rsvp-phone-cancel-btn");

  if (searchInput) {
    // Busca dinâmica com debounce (350ms) ao digitar >= 3 letras
    searchInput.addEventListener("input", () => {
      const val = searchInput.value.trim();
      if (clearBtn) {
        clearBtn.classList.toggle("hidden", val.length === 0);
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
      goToStep(1);
      scrollToRsvpSection();
    });
  }

  if (backStep1Btn) {
    backStep1Btn.addEventListener("click", () => {
      goToStep(1);
      scrollToRsvpSection();
    });
  }

  if (goReviewBtn) {
    goReviewBtn.addEventListener("click", validateAndGoToStep3);
  }

  if (backEditBtn) {
    backEditBtn.addEventListener("click", () => {
      goToStep(2);
      scrollToRsvpSection();
    });
  }

  if (submitBtn) {
    submitBtn.addEventListener("click", submitRSVP);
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

    if (activeLink && nav) {
      const scrollWrapper = nav.parentElement;
      if (scrollWrapper && scrollWrapper.scrollWidth > scrollWrapper.clientWidth) {
        const linkStart = activeLink.offsetLeft;
        const linkEnd = linkStart + activeLink.offsetWidth;
        const viewStart = scrollWrapper.scrollLeft;
        const viewEnd = viewStart + scrollWrapper.clientWidth;

        if (linkStart < viewStart || linkEnd > viewEnd) {
          const centeredLeft =
            linkStart - (scrollWrapper.clientWidth - activeLink.offsetWidth) / 2;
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

document.addEventListener("DOMContentLoaded", () => {
  refreshIcons();
  updateCountdown();
  setInterval(updateCountdown, 1000);
  initRsvpEvents();
  initNavigationAndScrollSpy();
  initModalEvents();
});
