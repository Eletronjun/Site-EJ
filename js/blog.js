document.addEventListener("DOMContentLoaded", () => {

    const categoryButtons = document.querySelectorAll(".category-item");
    const searchInput = document.getElementById("blog-search");
    const postCards = document.querySelectorAll(".post-card");
    const postsCount = document.getElementById("posts-count");
    const emptyState = document.getElementById("posts-empty");
    const emptyTitle = document.getElementById("posts-empty-title");
    const clearButton = document.getElementById("posts-clear");

    let activeCategory = "todos";

    // Ignora acentos e maiúsculas na busca ("eletronica" encontra "Eletrônica")
    const normalize = (text) =>
        text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

    function applyFilters() {
        const rawTerm = searchInput ? searchInput.value.trim() : "";
        const term = normalize(rawTerm);
        let visible = 0;

        postCards.forEach((card) => {
            const matchesCategory = activeCategory === "todos" || card.dataset.category === activeCategory;
            // Busca no título, no resumo e na categoria
            const matchesSearch = !term || normalize(card.textContent).includes(term);
            const show = matchesCategory && matchesSearch;

            card.hidden = !show;
            if (show) visible++;
        });

        if (postsCount) {
            postsCount.textContent = visible === 1 ? "1 artigo" : `${visible} artigos`;
            postsCount.hidden = visible === 0;
        }

        if (emptyState) {
            emptyState.hidden = visible > 0;
            emptyTitle.textContent = rawTerm
                ? `Nenhum artigo encontrado para “${rawTerm}”`
                : "Ainda não há artigos nesta categoria";
        }
    }

    function setCategory(filter) {
        activeCategory = filter;
        categoryButtons.forEach((btn) => {
            btn.setAttribute("aria-pressed", String(btn.dataset.filter === filter));
        });
        applyFilters();
    }

    categoryButtons.forEach((button) => {
        button.addEventListener("click", () => setCategory(button.dataset.filter));
    });

    searchInput?.addEventListener("input", applyFilters);

    clearButton?.addEventListener("click", () => {
        if (searchInput) searchInput.value = "";
        setCategory("todos");
        searchInput?.focus();
    });

    applyFilters();

    // Newsletter: validação e mensagem abaixo do campo
    // (ainda não envia para nenhum serviço de e-mail)
    const newsletterForm = document.querySelector(".newsletter-form");
    const newsletterInput = document.getElementById("newsletter-email");
    const newsletterMsg = document.getElementById("newsletter-msg");

    newsletterForm?.addEventListener("submit", (event) => {
        event.preventDefault();

        const email = newsletterInput.value.trim();
        const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

        if (!isValidEmail) {
            newsletterInput.setAttribute("aria-invalid", "true");
            newsletterMsg.className = "newsletter-msg is-error";
            newsletterMsg.textContent = email
                ? "Esse e-mail parece incompleto. Confira o que vem depois do @."
                : "Digite seu e-mail para se inscrever.";
            newsletterInput.focus();
            return;
        }

        newsletterInput.removeAttribute("aria-invalid");
        newsletterMsg.className = "newsletter-msg is-success";
        newsletterMsg.textContent = `Inscrição feita. Os próximos artigos chegam em ${email}.`;
        newsletterInput.value = "";
    });

});
