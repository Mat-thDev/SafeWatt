document.addEventListener("DOMContentLoaded", () => {
  const saveBtn = document.getElementById("salvar");
  saveBtn.addEventListener("click", saveTension);
})


const saveTension = () => {
  const successMsg = document.getElementById("savedConfirmation");
  const tensaoInput = document.getElementById("tensao");
  const tensao = tensaoInput.value.trim();

  if (!tensao) {
    alert("Por favor, insira um valor de tensão válido.");
    return;
  }

  chrome.storage.sync.set({ regionTension: tensao }, () => {
    console.log(`Tensão salva: ${tensao}V`);

    successMsg.style.opacity = 100;

    setTimeout(() => {
      successMsg.style.opacity = 0;
    }, 2000);
  });
}
