document.addEventListener("DOMContentLoaded", () => {
  const saveBtn = document.getElementById("salvar");
  const tensaoInput = document.getElementById("tensao");
  const successMsg = document.getElementById("savedConfirmation");

  chrome.storage.sync.get(["regionTension"], (result) => {
    if (result.regionTension) {
      tensaoInput.value = result.regionTension;
    }
  });

  saveBtn.addEventListener("click", () => {
    saveTension(tensaoInput, successMsg);
  });

  tensaoInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") {
      saveTension(tensaoInput, successMsg);
    }
  });
});

const saveTension = (input, successMsg) => {
  const tensao = input.value.trim();

  if (!tensao || !["110", "220"].includes(tensao)) {
    showError("Por favor, selecione uma tensão válida (110/127V ou 220V).");
    return;
  }

  const saveBtn = document.getElementById("salvar");
  saveBtn.disabled = true;

  chrome.storage.sync.set({ regionTension: tensao }, () => {
    console.log(`Tensão salva: ${tensao}V`);

    successMsg.style.display = "block";
    successMsg.setAttribute("aria-live", "polite");

    setTimeout(() => {
      successMsg.style.display = "none";
      saveBtn.disabled = false;
    }, 3000);
  });
};


const showError = (message) => {
  const errorMsg = document.createElement("div");
  errorMsg.className = "sw-error";
  errorMsg.textContent = message;
  errorMsg.style.cssText = `
    text-align: center;
    background: oklch(65% 0.20 25);
    color: oklch(98% 0.01 90);
    padding: 0.5rem 1rem;
    border-radius: 2rem;
    font-size: 0.85rem;
    font-weight: 500;
    margin-bottom: 1rem;
    animation: slideIn 0.3s ease-out;
  `;

  const container = document.querySelector(".sw-container");
  const existingError = container.querySelector(".sw-error");
  if (existingError) existingError.remove();

  container.insertBefore(errorMsg, container.querySelector(".voltage-selection"));

  setTimeout(() => {
    errorMsg.remove();
  }, 3000);
};
