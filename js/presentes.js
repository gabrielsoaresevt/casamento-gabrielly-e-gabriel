/* ==========================================================================
   Catálogo de Presentes — Casamento Gabrielly & Gabriel
   Módulo isolado do slideshow horizontal e modal de pagamento no index.html
   ========================================================================== */

// ==========================================================================
// CONFIGURAÇÃO DO PIX E CATÁLOGO DE PRESENTES (FÁCIL DE EDITAR)
// ==========================================================================

const PIX_CONFIG = {
  chave: "CHAVE_PIX_AQUI",
  favorecido: "Gabrielly & Gabriel",
  // Opcional: informe o caminho relativo da imagem do QR Code (ex.: "./assets/images/qrcode-pix.png")
  qrCodeImagem: ""
};

const PRESENTES = [
  {
    id: "jogo-tacas-cristal",
    titulo: "Jogo de Taças de Cristal (6 peças)",
    valor: 150.0,
    imagem: "https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?auto=format&fit=crop&w=800&q=80",
    linkMercadoPago: "https://www.mercadopago.com.br/"
  },
  {
    id: "jogo-toalhas-egipcio",
    titulo: "Conjunto de Toalhas Fio Egípcio",
    valor: 220.0,
    imagem: "https://images.unsplash.com/photo-1616627561950-9f746e330187?auto=format&fit=crop&w=800&q=80",
    linkMercadoPago: "https://www.mercadopago.com.br/"
  },
  {
    id: "jantar-lua-de-mel",
    titulo: "Jantar Romântico na Lua de Mel",
    valor: 300.0,
    imagem: "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=800&q=80",
    linkMercadoPago: "https://www.mercadopago.com.br/"
  },
  {
    id: "kit-cama-queen",
    titulo: "Jogo de Cama Queen 400 Fios",
    valor: 380.0,
    imagem: "https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=800&q=80",
    linkMercadoPago: "https://www.mercadopago.com.br/"
  },
  {
    id: "cafeteira-expresso",
    titulo: "Cafeteira Expresso para Manhãs a Dois",
    valor: 490.0,
    imagem: "https://images.unsplash.com/photo-1517668808822-9ebb02f2a0e6?auto=format&fit=crop&w=800&q=80",
    linkMercadoPago: "https://www.mercadopago.com.br/"
  },
  {
    id: "air-fryer-digital",
    titulo: "Fritadeira Elétrica Air Fryer Inox",
    valor: 560.0,
    imagem: "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=800&q=80",
    linkMercadoPago: "https://www.mercadopago.com.br/"
  },
  {
    id: "jogo-panelas-inox",
    titulo: "Jogo de Panelas Aço Inox Fundo Triplo",
    valor: 690.0,
    imagem: "https://images.pexels.com/photos/28726706/pexels-photo-28726706/free-photo-of-stack-of-stainless-steel-cooking-pots-in-kitchen.jpeg?auto=compress&cs=tinysrgb&w=800",
    linkMercadoPago: "https://www.mercadopago.com.br/"
  },
  {
    id: "microondas-espelhado",
    titulo: "Forno Micro-ondas Espelhado",
    valor: 780.0,
    imagem: "https://images.unsplash.com/photo-1585659722983-3a675dabf23d?auto=format&fit=crop&w=800&q=80",
    linkMercadoPago: "https://www.mercadopago.com.br/"
  },
  {
    id: "aspirador-robo",
    titulo: "Robô Aspirador Inteligente",
    valor: 950.0,
    imagem: "https://images.unsplash.com/photo-1558317374-067fb5f30001?auto=format&fit=crop&w=800&q=80",
    linkMercadoPago: "https://www.mercadopago.com.br/"
  }
];

// ==========================================================================
// UTILITÁRIOS
// ==========================================================================

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL"
});

let giftToastTimer = null;
let copyFeedbackTimer = null;
let activeGift = null;

function formatCurrencyBRL(value) {
  return brlFormatter.format(Number(value) || 0);
}

function escapeGiftHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function refreshGiftIcons() {
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons();
  }
}

function showGiftToast(message) {
  const toast = document.getElementById("toast");
  const toastMsg = document.getElementById("toast-message");
  if (!toast || !toastMsg) return;

  toastMsg.textContent = message;
  toast.classList.remove("opacity-0", "translate-y-2");
  toast.classList.add("opacity-100", "translate-y-0");

  clearTimeout(giftToastTimer);
  giftToastTimer = setTimeout(() => {
    toast.classList.remove("opacity-100", "translate-y-0");
    toast.classList.add("opacity-0", "translate-y-2");
  }, 3400);
}

async function copyPixKey(text) {
  const cleanText = String(text || "").trim();

  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(cleanText);
      return true;
    } catch (err) {
      // Fallback abaixo
    }
  }

  const tempInput = document.createElement("textarea");
  tempInput.value = cleanText;
  tempInput.setAttribute("readonly", "");
  tempInput.style.position = "fixed";
  tempInput.style.opacity = "0";
  document.body.appendChild(tempInput);
  tempInput.select();

  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch (err) {
    copied = false;
  } finally {
    document.body.removeChild(tempInput);
  }
  return copied;
}

// ==========================================================================
// RENDERIZAÇÃO DO CATÁLOGO DE PRESENTES
// ==========================================================================

function renderPresentesCatalog() {
  const grid = document.getElementById("presentes-grid");
  if (!grid) return;

  grid.innerHTML = PRESENTES.map((item) => {
    const formattedPrice = formatCurrencyBRL(item.valor);
    return `
      <article class="card-editorial group rounded-3xl overflow-hidden flex flex-col">
        <div class="relative aspect-[4/3] w-full bg-champagne/70 overflow-hidden border-b border-gold/20">
          <img
            src="${escapeGiftHtml(item.imagem)}"
            alt="${escapeGiftHtml(item.titulo)}"
            loading="lazy"
            class="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            onerror="this.classList.add('hidden'); this.nextElementSibling?.classList.remove('hidden');"
          />
          <div class="hidden absolute inset-0 flex flex-col items-center justify-center text-gold-dark/75 bg-champagne/70">
            <i data-lucide="gift" class="w-10 h-10 mb-2"></i>
            <span class="text-xs uppercase tracking-[0.18em] font-semibold">Presente Especial</span>
          </div>
        </div>

        <div class="p-6 flex-1 flex flex-col text-center">
          <h2 class="block-title text-xl sm:text-[22px] text-ink leading-snug">
            ${escapeGiftHtml(item.titulo)}
          </h2>

          <p class="mt-3 text-highlight text-xl text-gold-dark tabular-nums">
            ${escapeGiftHtml(formattedPrice)}
          </p>

          <div class="mt-auto pt-5">
            <button
              type="button"
              data-gift-id="${escapeGiftHtml(item.id)}"
              class="btn-open-gift-modal btn-gold-metal w-full py-3 px-5 rounded-2xl text-white font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2"
            >
              <i data-lucide="gift" class="w-4 h-4"></i>
              <span>Presentear</span>
            </button>
          </div>
        </div>
      </article>
    `;
  }).join("");

  grid.querySelectorAll(".btn-open-gift-modal").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-gift-id");
      const found = PRESENTES.find((p) => p.id === id);
      if (found) {
        openGiftPaymentModal(found);
      }
    });
  });

  refreshGiftIcons();
}

// ==========================================================================
// MODAL DE PAGAMENTO (PIX OU MERCADO PAGO)
// ==========================================================================

function selectPaymentTab(mode) {
  const pixTab = document.getElementById("tab-payment-pix");
  const cardTab = document.getElementById("tab-payment-card");
  const pixPanel = document.getElementById("panel-payment-pix");
  const cardPanel = document.getElementById("panel-payment-card");

  if (!pixTab || !cardTab || !pixPanel || !cardPanel) return;

  const isPix = mode === "pix";

  pixTab.setAttribute("aria-selected", String(isPix));
  cardTab.setAttribute("aria-selected", String(!isPix));

  pixTab.className = isPix
    ? "px-3 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-all inline-flex items-center justify-center gap-1.5 bg-gold text-white shadow-sm"
    : "px-3 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-all inline-flex items-center justify-center gap-1.5 text-ink/75 hover:text-ink";

  cardTab.className = !isPix
    ? "px-3 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-all inline-flex items-center justify-center gap-1.5 bg-gold text-white shadow-sm"
    : "px-3 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-all inline-flex items-center justify-center gap-1.5 text-ink/75 hover:text-ink";

  pixPanel.classList.toggle("hidden", !isPix);
  cardPanel.classList.toggle("hidden", isPix);
}

function openGiftPaymentModal(gift) {
  const modal = document.getElementById("gift-payment-modal");
  const titleEl = document.getElementById("gift-modal-title");
  const priceEl = document.getElementById("gift-modal-price");
  const pixKeyEl = document.getElementById("gift-pix-key-text");
  const pixOwnerEl = document.getElementById("gift-pix-owner");
  const qrImgEl = document.getElementById("gift-pix-qr-img");
  const qrPlaceholderEl = document.getElementById("gift-pix-qr-placeholder");
  const mpLinkEl = document.getElementById("gift-mp-link");
  const copyBtnLabel = document.getElementById("btn-copy-gift-pix-label");

  if (!modal) return;

  activeGift = gift;

  if (titleEl) titleEl.textContent = gift.titulo;
  if (priceEl) priceEl.textContent = formatCurrencyBRL(gift.valor);
  if (pixKeyEl) pixKeyEl.textContent = PIX_CONFIG.chave;
  if (pixOwnerEl) pixOwnerEl.textContent = `Favorecido: ${PIX_CONFIG.favorecido}`;

  if (qrImgEl && qrPlaceholderEl) {
    if (PIX_CONFIG.qrCodeImagem) {
      qrImgEl.src = PIX_CONFIG.qrCodeImagem;
      qrImgEl.classList.remove("hidden");
      qrPlaceholderEl.classList.add("hidden");
    } else {
      qrImgEl.src = "";
      qrImgEl.classList.add("hidden");
      qrPlaceholderEl.classList.remove("hidden");
    }
  }

  if (mpLinkEl) {
    mpLinkEl.href = gift.linkMercadoPago || "#";
  }

  if (copyBtnLabel) {
    copyBtnLabel.textContent = "Copiar chave Pix";
  }

  selectPaymentTab("pix");
  modal.classList.remove("hidden");
  modal.classList.add("flex");

  const slidePanel = document.getElementById("gifts-slide-panel");
  if (slidePanel && slidePanel.classList.contains("is-open")) {
    slidePanel.style.overflowY = "hidden";
  } else {
    document.body.style.overflow = "hidden";
  }

  refreshGiftIcons();
}

function closeGiftPaymentModal() {
  const modal = document.getElementById("gift-payment-modal");
  if (!modal) return;

  modal.classList.add("hidden");
  modal.classList.remove("flex");

  const slidePanel = document.getElementById("gifts-slide-panel");
  if (slidePanel && slidePanel.classList.contains("is-open")) {
    slidePanel.style.overflowY = "auto";
  } else if (!document.body.classList.contains("gifts-panel-open")) {
    document.body.style.overflow = "";
  }
}

function initGiftModalEvents() {
  const modal = document.getElementById("gift-payment-modal");
  const closeBtn = document.getElementById("btn-close-gift-modal");
  const pixTab = document.getElementById("tab-payment-pix");
  const cardTab = document.getElementById("tab-payment-card");
  const copyBtn = document.getElementById("btn-copy-gift-pix");
  const copyBtnLabel = document.getElementById("btn-copy-gift-pix-label");
  const mpLink = document.getElementById("gift-mp-link");

  if (closeBtn) {
    closeBtn.addEventListener("click", closeGiftPaymentModal);
  }

  if (modal) {
    modal.addEventListener("click", (event) => {
      if (event.target === modal) {
        closeGiftPaymentModal();
      }
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && modal && !modal.classList.contains("hidden")) {
      closeGiftPaymentModal();
    }
  });

  if (pixTab) {
    pixTab.addEventListener("click", () => selectPaymentTab("pix"));
  }

  if (cardTab) {
    cardTab.addEventListener("click", () => selectPaymentTab("card"));
  }

  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      const copied = await copyPixKey(PIX_CONFIG.chave);
      if (copied) {
        if (copyBtnLabel) {
          copyBtnLabel.textContent = "Chave copiada!";
          clearTimeout(copyFeedbackTimer);
          copyFeedbackTimer = setTimeout(() => {
            copyBtnLabel.textContent = "Copiar chave Pix";
          }, 2600);
        }
        showGiftToast("Chave Pix copiada! Muito obrigado pelo carinho.");
      } else {
        showGiftToast("Não foi possível copiar automaticamente.");
      }
    });
  }

  if (mpLink) {
    mpLink.addEventListener("click", (event) => {
      const href = mpLink.getAttribute("href");
      if (!href || href === "#") {
        event.preventDefault();
        showGiftToast("Link do Mercado Pago ainda não configurado para este item.");
      }
    });
  }
}

// ==========================================================================
// SLIDESHOW HORIZONTAL DO CATÁLOGO DENTRO DO INDEX.HTML
// ==========================================================================

function mountEmbeddedGiftsSlidePanel() {
  if (document.getElementById("gifts-slide-panel")) return;

  const panelMarkup = `
    <div
      id="gifts-slide-panel"
      class="gifts-slide-panel"
      role="dialog"
      aria-modal="true"
      aria-label="Lista de Presentes"
      aria-hidden="true"
    >
      <!-- BARRA SUPERIOR OPACA ACIMA DOS CARDS COM RETORNO CONTÍNUO AO CONVITE -->
      <header class="sticky top-0 z-30 border-b border-gold/25 shadow-sm overflow-hidden" style="background-color: var(--bg-page);">
        <div class="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-4">
          <button
            type="button"
            class="js-close-gifts-panel inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-gold/30 bg-white/75 hover:bg-champagne text-sm sm:text-base font-medium text-ink/85 hover:text-gold-dark transition-colors whitespace-nowrap shrink-0"
          >
            <span aria-hidden="true">←</span>
            <span>Voltar ao convite</span>
          </button>

          <img
            src="./assets/gabrielly-e-gabriel.png"
            alt="Gabrielly &amp; Gabriel"
            width="1200"
            height="320"
            class="h-11 sm:h-14 w-auto max-w-[155px] sm:max-w-none -my-2 scale-[1.12] sm:scale-[1.15] origin-right object-contain bg-transparent border-0 shadow-none hero-monogram mix-blend-multiply select-none"
          />
        </div>
      </header>

      <!-- CATÁLOGO EDITORIAL DE PRESENTES (fundo opaco garante mix-blend-mode dentro do stacking context z-10) -->
      <section class="relative z-10 overflow-hidden py-14 sm:py-20 px-4 sm:px-6 bg-ivory" style="background-color: var(--bg-page);">
        <div class="floral-aura top-0 -left-24 w-72 h-72 sm:w-96 sm:h-96 md:w-[440px] md:h-[440px]" aria-hidden="true"></div>
        <div class="floral-aura top-12 -right-24 w-72 h-72 sm:w-96 sm:h-96 md:w-[440px] md:h-[440px]" aria-hidden="true"></div>
        <img
          src="./assets/images/lirio-canto.jpeg"
          alt=""
          aria-hidden="true"
          class="floral-lily-jpeg floral-canto-tr top-0 right-0 w-36 sm:w-60 md:w-72 h-auto object-contain"
        />
        <img
          src="./assets/images/lirio-canto.jpeg"
          alt=""
          aria-hidden="true"
          class="floral-lily-jpeg floral-canto-tl top-0 left-0 w-36 sm:w-60 md:w-72 h-auto object-contain"
        />

        <div class="relative z-10 max-w-6xl mx-auto">
          <div class="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
            <span class="section-kicker text-gold-dark">Mimo aos Noivos</span>
            <h2 class="section-title text-3xl sm:text-5xl text-ink mt-3">Lista de Presentes</h2>
            <div class="gold-divider" aria-hidden="true"><span></span></div>
            <p class="body-copy text-ink/80">
              Sua presença é o nosso maior presente, mas se desejar nos abençoar nesta nova fase, preparamos algumas sugestões com carinho.
            </p>
          </div>

          <div
            id="presentes-grid"
            class="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7"
            aria-live="polite"
          ></div>
        </div>

        <!-- Divisor botânico horizontal fora do wrapper z-10 para mix-blend-mode integrar ao fundo -->
        <img
          src="./assets/images/lirio-divisor.jpeg"
          alt=""
          aria-hidden="true"
          class="relative z-[1] floral-divisor mx-auto mt-10 sm:mt-14 w-full max-w-[200px] sm:max-w-[240px] h-auto object-contain"
        />
      </section>

      <!-- RODAPÉ DISCRETO DO PAINEL -->
      <div class="relative overflow-hidden py-12 px-4 text-center border-t border-gold/25 bg-ivory flex flex-col items-center gap-4">
        <img
          src="./assets/monograma-gg.png"
          alt="Monograma Gabrielly e Gabriel"
          class="relative z-[1] hero-monogram w-24 h-24 object-contain block select-none"
          onerror="this.style.display='none'"
        />
        <img
          src="./assets/gabrielly-e-gabriel.png"
          alt="Gabrielly &amp; Gabriel"
          width="1200"
          height="320"
          class="relative z-[1] hero-monogram mix-blend-multiply bg-transparent border-0 shadow-none w-full max-w-[260px] sm:max-w-[320px] h-auto object-contain mx-auto block select-none"
        />
        <button
          type="button"
          class="js-close-gifts-panel relative z-10 mt-1 inline-flex items-center gap-2 text-sm font-medium text-gold-dark hover:underline"
        >
          <span aria-hidden="true">←</span>
          <span>Voltar ao convite principal</span>
        </button>
        <p class="relative z-10 mt-2 font-sans text-xs sm:text-sm text-ink/65">
          17 de Abril de 2027 • Carapicuíba, SP
        </p>
      </div>
    </div>

    <!-- MODAL DE PAGAMENTO TRANSPARENTE (ACIMA DO PAINEL DE PRESENTES) -->
    <div
      id="gift-payment-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gift-modal-title"
      class="fixed inset-0 z-[55] hidden items-center justify-center bg-ink/55 backdrop-blur-sm p-4"
    >
      <div class="bg-ivory rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-6 sm:p-8 border border-gold/40 shadow-2xl relative animate-fade-in">
        <button
          type="button"
          id="btn-close-gift-modal"
          aria-label="Fechar janela"
          class="absolute top-4 right-4 w-9 h-9 rounded-full bg-champagne hover:bg-gold/20 flex items-center justify-center text-ink/75 hover:text-ink transition-colors"
        >
          <i data-lucide="x" class="w-4 h-4"></i>
        </button>

        <div class="text-center pr-6 sm:pr-0">
          <span class="section-kicker text-gold-dark">Presente Escolhido</span>
          <h3 id="gift-modal-title" class="block-title text-2xl sm:text-3xl text-ink mt-1.5 leading-snug"></h3>
          <p id="gift-modal-price" class="text-highlight text-xl sm:text-2xl text-gold-dark mt-1.5 tabular-nums"></p>
        </div>

        <div class="mt-6 grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-champagne/80 border border-gold/25" role="tablist" aria-label="Formas de pagamento">
          <button
            type="button"
            id="tab-payment-pix"
            role="tab"
            aria-selected="true"
            aria-controls="panel-payment-pix"
            class="px-3 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-all inline-flex items-center justify-center gap-1.5 bg-gold text-white shadow-sm"
          >
            <i data-lucide="qr-code" class="w-4 h-4 shrink-0"></i>
            <span>Pix (sem taxas)</span>
          </button>
          <button
            type="button"
            id="tab-payment-card"
            role="tab"
            aria-selected="false"
            aria-controls="panel-payment-card"
            class="px-3 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-all inline-flex items-center justify-center gap-1.5 text-ink/75 hover:text-ink"
          >
            <i data-lucide="credit-card" class="w-4 h-4 shrink-0"></i>
            <span>Cartão / Parcelado</span>
          </button>
        </div>

        <div id="panel-payment-pix" role="tabpanel" aria-labelledby="tab-payment-pix" class="mt-5 space-y-4">
          <p class="text-sm text-ink/80 text-center leading-relaxed">
            Via <strong class="font-semibold text-ink">Pix</strong>, 100% do valor vai direto para os noivos, sem taxas de intermediação.
          </p>

          <div id="gift-pix-qr-box" class="flex flex-col items-center justify-center p-4 rounded-2xl bg-white/75 border border-dashed border-gold/35">
            <img
              id="gift-pix-qr-img"
              src=""
              alt="QR Code Pix"
              class="hidden w-40 h-40 object-contain rounded-xl"
            />
            <div id="gift-pix-qr-placeholder" class="flex flex-col items-center text-center py-2">
              <i data-lucide="qr-code" class="w-10 h-10 text-gold/70 mb-1.5"></i>
              <span class="text-xs text-ink/55">Espaço reservado para QR Code Pix</span>
            </div>
          </div>

          <div class="p-4 rounded-2xl bg-white/85 border border-gold/30 text-center">
            <p class="text-[11px] uppercase tracking-[0.16em] text-ink/60 font-semibold">Chave Pix</p>
            <p id="gift-pix-key-text" class="mt-1 font-mono text-sm sm:text-base font-semibold text-ink select-all break-all"></p>
            <p id="gift-pix-owner" class="text-xs text-ink/65 mt-1.5"></p>
          </div>

          <button
            type="button"
            id="btn-copy-gift-pix"
            class="btn-gold-metal w-full py-3.5 px-5 rounded-xl text-white font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2"
          >
            <i data-lucide="copy" class="w-4 h-4"></i>
            <span id="btn-copy-gift-pix-label">Copiar chave Pix</span>
          </button>
        </div>

        <div id="panel-payment-card" role="tabpanel" aria-labelledby="tab-payment-card" class="hidden mt-5 space-y-4">
          <div class="p-4 rounded-2xl bg-champagne/75 border border-gold/35 text-left">
            <div class="flex items-start gap-3">
              <div class="w-9 h-9 rounded-full bg-gold/15 text-gold-dark flex items-center justify-center shrink-0 mt-0.5">
                <i data-lucide="shield-check" class="w-5 h-5"></i>
              </div>
              <div class="space-y-1">
                <p class="text-xs uppercase tracking-[0.16em] font-bold text-gold-dark">
                  Pagamento Seguro
                </p>
                <p class="text-sm text-ink/85 leading-relaxed">
                  Ao continuar, você será redirecionado para o ambiente 100% seguro do Mercado Pago para concluir o pagamento (com opção de parcelamento no cartão). Seus dados ficam protegidos diretamente pela plataforma — nosso site não coleta nem armazena nenhum dado do seu cartão.
                </p>
              </div>
            </div>
          </div>

          <a
            id="gift-mp-link"
            href="#"
            target="_blank"
            rel="noopener noreferrer"
            class="btn-gold-metal w-full py-3.5 px-5 rounded-xl text-white font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2"
          >
            <span>Ir para o Mercado Pago</span>
            <i data-lucide="external-link" class="w-4 h-4"></i>
          </a>
        </div>
      </div>
    </div>
  `;

  const wrapper = document.createElement("div");
  wrapper.innerHTML = panelMarkup;
  while (wrapper.firstElementChild) {
    document.body.appendChild(wrapper.firstElementChild);
  }
}

function initEmbeddedGiftsSlideshow() {
  const triggerBtn = document.getElementById("btn-open-gifts-panel");
  if (!triggerBtn) return;

  mountEmbeddedGiftsSlidePanel();

  const panel = document.getElementById("gifts-slide-panel");
  if (!panel) return;

  let isPanelOpen = false;
  let savedScrollY = 0;
  let closeCleanupTimer = null;

  function openGiftsPanel(pushHistory = true) {
    if (isPanelOpen) return;
    isPanelOpen = true;

    clearTimeout(closeCleanupTimer);
    savedScrollY = window.scrollY || window.pageYOffset || 0;

    panel.scrollTop = 0;
    panel.style.overflowY = "auto";
    panel.setAttribute("aria-hidden", "false");

    document.body.classList.add("gifts-panel-animating");
    // Força reflow para a transição começar suavemente do estado inicial
    void panel.offsetWidth;

    document.body.classList.add("gifts-panel-open");
    panel.classList.add("is-open");

    if (pushHistory && window.history && typeof window.history.pushState === "function") {
      window.history.pushState({ giftsPanelOpen: true }, "", "#catalogo-presentes");
    }
  }

  function closeGiftsPanel() {
    if (!isPanelOpen) return;
    isPanelOpen = false;

    closeGiftPaymentModal();
    panel.style.overflowY = "auto";

    document.body.classList.add("gifts-panel-animating");
    panel.classList.remove("is-open");
    document.body.classList.remove("gifts-panel-open");

    // Restaura exatamente a posição onde o convidado estava no convite
    window.scrollTo({ top: savedScrollY, left: 0, behavior: "instant" });

    clearTimeout(closeCleanupTimer);
    closeCleanupTimer = setTimeout(() => {
      if (!isPanelOpen) {
        panel.setAttribute("aria-hidden", "true");
        document.body.classList.remove("gifts-panel-animating");
        window.scrollTo({ top: savedScrollY, left: 0, behavior: "instant" });
        window.dispatchEvent(new Event("scroll"));
      }
    }, 880);
  }

  function requestCloseGiftsPanel() {
    if (!isPanelOpen) return;
    if (window.history && window.history.state && window.history.state.giftsPanelOpen) {
      window.history.back();
    } else {
      closeGiftsPanel();
    }
  }

  triggerBtn.addEventListener("click", (event) => {
    event.preventDefault();
    openGiftsPanel(true);
  });

  panel.querySelectorAll(".js-close-gifts-panel").forEach((btn) => {
    btn.addEventListener("click", requestCloseGiftsPanel);
  });

  window.addEventListener("popstate", () => {
    if (isPanelOpen) {
      closeGiftsPanel();
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initEmbeddedGiftsSlideshow();
  renderPresentesCatalog();
  initGiftModalEvents();
  refreshGiftIcons();
});
