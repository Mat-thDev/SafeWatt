console.log('[SafeWatt] Content script carregado');

// Configurações
const allowedSites = [];
const voltageRegex = /\b(110|127|220|230|240)\s?V\b/i;
const voltageKeywords = ['tensão', 'voltagem', 'volts', 'v'];

// Funções utilitárias
const getUserVoltage = () => new Promise(resolve => {
  chrome.storage.sync.get(['regionTension'], data => resolve(data.regionTension || "220"));
});

const isAllowedSite = () => {
  if (!allowedSites.length) return true;
  const hostname = window.location.hostname.toLowerCase();
  return allowedSites.some(site => hostname.includes(site));
}

const hasVoltageKeyword = (text) => voltageKeywords.some(k => text.toLowerCase().includes(k));
const extractVoltageFromText = (text) => {
  const match = text.match(voltageRegex);
  return match ? parseInt(match[1], 10) : null;
}

// Detecta voltagem do produto
const detectProductVoltage = () => {
  const candidates = Array.from(document.querySelectorAll('body *')).filter(el => el.textContent && hasVoltageKeyword(el.textContent));
  for (const el of candidates) {
    const voltage = extractVoltageFromText(el.textContent);
    if (voltage) return voltage;
  }
  return null;
}

// Injeta CSS
const injectCSS = () => {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = chrome.runtime.getURL('/src/css/safewatt.css');
  document.head.appendChild(link);
  return new Promise(resolve => link.onload = resolve);
}

// Injeta HTML
const injectModal = async () => {
  // injeta CSS primeiro
  await injectCSS();

  // busca HTML do modal
  const res = await fetch(chrome.runtime.getURL('/src/tensionAlert.html'));
  const html = await res.text();

  // adiciona ao body de forma confiável
  document.body.insertAdjacentHTML('beforeend', html);
  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = html;
  document.body.appendChild(tempDiv.firstElementChild);
}

// Mostra modal
const showVoltageAlert = (productVoltage, regionVoltage) => {
  const modal = document.getElementById('tensionAlert');
  if (!modal) return;

  const pId = window.location.href;
  if (sessionStorage.getItem('alertShownFor_' + pId)) return;
  sessionStorage.setItem('alertShownFor_' + pId, 'true');

  const productSpan = document.getElementById('productVoltage');
  const regionSpan = document.getElementById('regionVoltage');
  if (productSpan) productSpan.textContent = productVoltage + 'V';
  if (regionSpan) regionSpan.textContent = regionVoltage + 'V';

  // Botões
  modal.querySelector('#salvar')?.addEventListener('click', () => modal.remove());
  modal.querySelector('#adjustSettings')?.addEventListener('click', () => {
    window.open(chrome.runtime.getURL('/src/settingsMenu.html'));
    modal.remove();
  });
}

// Principal
const checkVoltage = async () => {
  if (!isAllowedSite()) return;

  const regionVoltage = await getUserVoltage();
  const productVoltage = detectProductVoltage();

  if (!productVoltage) return;
  if (productVoltage !== parseInt(regionVoltage, 10)) {
    console.log('[SafeWatt] Tentando injetar modal');
    await injectModal();
    console.log('[SafeWatt] Modal injetado');
    showVoltageAlert(productVoltage, regionVoltage);
  }
}

// Executa
console.log("[SAFEWATT - CHECK VOLTAGE]");
checkVoltage();
