'use strict';

const button = document.querySelector('#request');
const status = document.querySelector('#status');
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
  return account?.address?.toLowerCase() === signingConfig.from && account?.chain === signingConfig.network;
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
  } catch (error) {
    status.textContent = 'Кошелёк не подтвердил запрос. Проверьте его статус перед повтором.';
  } finally {
    busy = false;
    button.disabled = finished;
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
      if (wallet?.account) {
        button.textContent = 'Открыть подпись в Gram Wallet';
        if (armOnConnect) {
          armOnConnect = false;
          void requestSignature(wallet.account);
        }
      }
    });
    button.addEventListener('click', async () => {
      if (connector.account && !isOwner(connector.account)) {
        await connector.disconnect();
      }
      if (connector.account) {
        await requestSignature(connector.account);
        return;
      }
      armOnConnect = true;
      status.textContent = 'Подключите Gram Wallet владельца коллекции. После подключения запрос откроется автоматически.';
      try {
        await connector.openSingleWalletModal('telegram');
      } catch (error) {
        armOnConnect = false;
        status.textContent = 'Окно подключения не открылось. Повторите попытку.';
      }
    });
    if (connector.account) {
      button.textContent = 'Открыть подпись в Gram Wallet';
    }
    status.textContent = 'Файлы проверены. Кошелёк предложит отдельную подпись для изменения метаданных.';
    button.disabled = false;
  } catch (error) {
    status.textContent = error.message;
  }
}

void setup();
