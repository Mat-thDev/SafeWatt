console.log('[SafeWatt] Content script loaded');

// Configuração
const ALLOWED_SITES = [
  ""
]; //  Array vazio permite todos os site
const VOLTAGE_REGEX = /\b(110|127|220|230|240)\s?(V|volts?|tensão|voltagem)\b/i;
const VOLTAGE_KEYWORDS = ['tensão', 'voltagem', 'volts', 'volt', 'v'];
const MAX_RETRIES = 3;
const RETRY_INTERVAL = 1000; // 1 segundo a cada tentativa

// Funções Utilitárias
const getUserVoltage = () => new Promise((resolve, reject) => {
  try {
    chrome.storage.sync.get(['regionTension'], data => {
      resolve(data.regionTension || '220'); // Padrão: 220V
    });
  } catch (error) {
    console.error('[SafeWatt] Error fetching user voltage:', error);
    reject(error);
  }
});

const isAllowedSite = () => {
  if (!ALLOWED_SITES.length) return true;
  const hostname = window.location.hostname.toLowerCase();
  return ALLOWED_SITES.some(site => hostname.includes(site));
};

const hasVoltageKeyword = (text) => {
  if (!text) return false;
  return VOLTAGE_KEYWORDS.some(keyword => text.toLowerCase().includes(keyword));
};

const extractVoltageFromText = (text) => {
  if (!text) return null;
  const match = text.match(VOLTAGE_REGEX);
  return match ? parseInt(match[1], 10) : null;
};

// Detecta a voltagem do produto
const detectProductVoltage = async (retries = MAX_RETRIES) => {
  try {
    const candidates = Array.from(document.querySelectorAll('body *:not(script):not(style)'))
      .filter(el => el.textContent && hasVoltageKeyword(el.textContent));

    for (const el of candidates) {
      const voltage = extractVoltageFromText(el.textContent);
      if (voltage) {
        console.log(`[SafeWatt] Detected product voltage: ${voltage}V`);
        return voltage;
      }
    }

    if (retries > 0) {
      console.log(`[SafeWatt] No voltage found, retrying (${retries} attempts left)...`);
      await new Promise(resolve => setTimeout(resolve, RETRY_INTERVAL));
      return detectProductVoltage(retries - 1);
    }

    console.warn('[SafeWatt] No voltage detected after retries');
    return null;
  } catch (error) {
    console.error('[SafeWatt] Error detecting product voltage:', error);
    return null;
  }
};

// Injeta o CSS
const injectCSS = () => new Promise((resolve, reject) => {
  try {
    if (document.querySelector('link[href*="safewatt-modal.css"]')) {
      console.log("[SafeWatt] CSS already injected")
      resolve();
      return;
    }

    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = chrome.runtime.getURL('/src/css/safewatt-modal.css');
    link.onload = () => {
      console.log("[SafeWatt] CSS injected successfully!");
      resolve();
    };
    link.onerror = () => reject(new Error('Failed to load CSS'));
    document.head.appendChild(link);
  } catch (error) {
    console.error('[SafeWatt] Error injecting CSS:', error);
    reject(error);
  }
});

// Injeta o Modal
const injectModal = async () => {
  try {

    if (document.getElementById('tensionAlert')) {
      console.log('[SafeWatt] Modal already injected, skipping');
      return document.getElementById('tensionAlert');
    }

    // Injeta o CSS primeiro
    await injectCSS();

    // Faz o fetch e a injeção do HTML
    const response = await fetch(chrome.runtime.getURL('/src/tensionAlert.html'));
    if (!response.ok) throw new Error('Failed to fetch modal HTML');
    const html = await response.text();

    const modalContainer = document.createElement('div');
    modalContainer.innerHTML = html;
    const modal = modalContainer.firstElementChild;

    if (!modal) throw new Error('Invalid modal HTML');

    document.body.appendChild(modal);
    console.log('[SafeWatt] Modal injected successfully');
    return modal;
  } catch (error) {
    console.error('[SafeWatt] Error injecting modal:', error);
    throw error;
  }
};

// Mostra o Alerta de Voltagem
const showVoltageAlert = async (productVoltage, regionVoltage) => {
  // console.log('[SafeWatt] Showing Voltage Alert');
  const modal = document.getElementById('tensionAlert');
  if (!modal) {
    console.error('[SafeWatt] Modal not found');
    return;
  }

  // Atualiza o modal com dados corretos
  const productSpan = document.getElementById('productVoltage');
  const regionSpan = document.getElementById('regionVoltage');
  if (productSpan) productSpan.textContent = `${productVoltage}V`;
  if (regionSpan) regionSpan.textContent = `${regionVoltage}V`;

  // console.log(`[SafeWatt] PRODUCT - ${productVoltage} | REGION - ${regionVoltage}`);

  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-labelledby', 'alert-title');

  const dismissBtn = document.getElementById('dismiss');
  // const adjustBtn = document.getElementById('adjustSettings');

  if (dismissBtn) {
    dismissBtn.addEventListener('click', () => {
      modal.style.animation = 'fadeOut 0.3s ease-out';
      modal.addEventListener('animationend', () => modal.remove(), { once: true });
    });
  }

  // if (adjustBtn) {
  //   adjustBtn.addEventListener('click', () => {
  //     chrome.runtime.sendMessage({ action: 'openSettings' }, () => {
  //       modal.style.animation = 'fadeOut 0.3s ease-out';
  //       modal.addEventListener('animationend', () => modal.remove(), { once: true });
  //     });
  //   });
  // }

  modal.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      modal.style.animation = 'fadeOut 0.3s ease-out';
      modal.addEventListener('animationend', () => modal.remove(), { once: true });
    }
  });

  modal.focus();
};

// Main
const checkVoltage = async () => {
  try {
    if (!isAllowedSite()) {
      console.log('[SafeWatt] Site not allowed, skipping voltage check');
      return;
    }

    // Previne múltiplos alertas para a mesma página
    const pageId = window.location.href;
    if (sessionStorage.getItem(`alertShownFor_${pageId}`)) {
      console.log('[SafeWatt] Alert already shown for this page');
      return;
    }
    sessionStorage.setItem(`alertShownFor_${pageId}`, 'true');

    const regionVoltage = await getUserVoltage();
    const productVoltage = await detectProductVoltage();

    if (!productVoltage) {
      console.log('[SafeWatt] No product voltage detected, skipping alert');
      return;
    }

    if (productVoltage !== parseInt(regionVoltage, 10)) {
      console.log(`[SafeWatt] Voltage mismatch detected: Product=${productVoltage}V, Region=${regionVoltage}V`);
      await injectModal();
      await showVoltageAlert(productVoltage, regionVoltage);
    } else {
      console.log('[SafeWatt] Voltages match, no alert needed');
    }
  } catch (error) {
    console.error('[SafeWatt] Error in checkVoltage:', error);
  }
};

// Debounced execution para gerenciar conteúdo dinâmicamente
const debounce = (func, wait) => {
  let timeout;
  return (...args) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
};

// Observa o DOM para capturar eventos dinâmicos
const observeDOM = () => {
  const observer = new MutationObserver(debounce(checkVoltage, 500));
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true
  });
  console.log('[SafeWatt] DOM observer initialized');
};

// Executa
console.log('[SafeWatt] Initiating voltage check');
checkVoltage();
observeDOM();

// Fade-out animation
const style = document.createElement('style');
style.textContent = `
  @keyframes fadeOut {
    from { opacity: 1; }
    to { opacity: 0; }
  }
`;
document.head.appendChild(style);
