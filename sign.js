'use strict';

const button = document.querySelector('#request');
const chooseWallet = document.querySelector('#choose-wallet');
const status = document.querySelector('#status');
const connectedAccount = document.querySelector('#connected-account');
let connector;
let armOnConnect = false;
let busy = false;
let finished = false;

async function checkPublishedFiles() {
  for (const [path, expectedHash] of Object.entries(signingConfig.files)) {
    const response = await fetch(path, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error('Публикация файлов ещё не завершилась.');
    }
    const digest = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
    const actualHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    if (actualHash !== expectedHash) {
      throw new Error('Опубликованная версия пока не совпадает с проверенными файлами #2857.');
    }
  }
}

function isOwner(account) {
  const address = account?.address?.trim() ?? '';
  const sameAddress = address.toLowerCase() === signingConfig.from || signingConfig.ownerAddresses.includes(address);
  return sameAddress && String(account?.chain) === signingConfig.network;
}

function showAccount(account) {
  const address = account?.address?.trim();
  if (!address) {
    connectedAccount.textContent = 'Ожидает подключения';
    button.textContent = 'Подключить Gram Wallet и открыть подпись';
    return;
  }
  const network = String(account.chain) === signingConfig.network ? 'TON' : 'сеть ' + String(account.chain ?? 'не указана');
  connectedAccount.textContent = address.slice(0, 8) + '…' + address.slice(-4) + ' · ' + network;
  button.textContent = isOwner(account) ? 'Открыть подпись в Gram Wallet' : 'Подключить кошелёк владельца';
  if (!isOwner(account)) {
    status.textContent = 'Выберите в Telegram кошелёк UQBvBW6l…r37M в основной сети TON.';
  }
}

async function requestSignature(account) {
  if (busy || finished) {
    return;
  }
  if (!isOwner(account)) {
    status.textContent = 'Нужен кошелёк владельца коллекции в основной сети TON.';
    return;
  }
  busy = true;
  button.disabled = true;
  chooseWallet.disabled = true;
  try {
    await checkPublishedFiles();
    status.textContent = 'Подтвердите обновление в Gram Wallet. Сверьте контракт и сумму.';
    await connector.sendTransaction({
      network: signingConfig.network,
      from: signingConfig.from,
      validUntil: Math.floor(Date.now() / 1000) + 300,
      messages: signingConfig.messages,
    });
    finished = true;
    status.textContent = 'Кошелёк принял запрос. Дождитесь подтверждения операции в TON.';
  } catch {
    status.textContent = 'Кошелёк не подтвердил запрос. Проверьте его статус перед повтором.';
  } finally {
    busy = false;
    button.disabled = finished;
    chooseWallet.disabled = finished;
  }
}

async function openConnection(useGramWallet) {
  if (connector.account && (!isOwner(connector.account) || !useGramWallet)) {
    await connector.disconnect();
  }
  if (connector.account) {
    await requestSignature(connector.account);
    return;
  }
  armOnConnect = true;
  status.textContent = 'Подключите кошелёк UQBvBW6l…r37M. Запрос на подпись откроется автоматически.';
  try {
    if (useGramWallet) {
      await connector.openSingleWalletModal('gramwallet');
    } else {
      await connector.openModal();
    }
  } catch {
    armOnConnect = false;
    status.textContent = 'Окно подключения не открылось. Повторите попытку.';
  }
}

async function setup() {
  try {
    await checkPublishedFiles();
    connector = new TON_CONNECT_UI.TonConnectUI({
      manifestUrl: new URL('./tonconnect-manifest.json', location.href).href,
      language: 'ru',
    });
    await connector.connectionRestored;
    connector.onStatusChange(wallet => {
      showAccount(wallet?.account);
      if (wallet?.account) {
        if (armOnConnect) {
          armOnConnect = false;
          void requestSignature(wallet.account);
        }
      }
    });
    button.addEventListener('click', () => void openConnection(true));
    chooseWallet.addEventListener('click', () => void openConnection(false));
    status.textContent = 'Файлы проверены. Кошелёк предложит отдельную подпись для изменения метаданных.';
    showAccount(connector.account);
    button.disabled = false;
    chooseWallet.disabled = false;
  } catch (error) {
    status.textContent = error.message;
  }
}

void setup();
