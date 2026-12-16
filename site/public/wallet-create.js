import {Wallet} from '/ethers.min.js';

const setup = document.querySelector('#wallet-setup');
const check = document.querySelector('#wallet-check');
const status = document.querySelector('#wallet-progress');
const addressField = document.querySelector('#created-address');
const download = document.querySelector('#wallet-download');
const setupButton = setup.querySelector('button');
let address;
let encryptedBackup;

if (window.isSecureContext && globalThis.crypto?.getRandomValues) {
  setupButton.disabled = false;
  status.textContent = 'Ready to create your wallet.';
} else {
  status.textContent = 'Open this page over HTTPS in a current browser to create a wallet.';
}

setup.addEventListener('submit', async (event) => {
  event.preventDefault();
  const {password, confirmation} = Object.fromEntries(new FormData(setup));
  if (password !== confirmation) {
    status.textContent = 'The passwords must match.';
    return;
  }
  setupButton.disabled = true;
  setup.reset();
  status.textContent = 'Creating the wallet and encrypting the backup…';
  try {
    const wallet = Wallet.createRandom();
    const encrypted = await wallet.encrypt(password);
    address = wallet.address;
    encryptedBackup = encrypted;
    download.href = URL.createObjectURL(new Blob([encrypted], {type: 'application/json'}));
    download.download = 'afroledger-wallet-' + address.slice(2, 10) + '.json';
    setup.hidden = true;
    document.querySelector('#wallet-backup').hidden = false;
    download.focus();
    status.textContent = 'Download the encrypted backup, then verify that it opens.';
  } catch {
    status.textContent = 'Wallet creation failed. Try again in a current browser.';
    setupButton.disabled = false;
  }
});

check.addEventListener('submit', async (event) => {
  event.preventDefault();
  const {backup, password} = Object.fromEntries(new FormData(check));
  if (!address || !backup.size || backup.size > 16384) {
    status.textContent = 'Select the encrypted backup you just downloaded.';
    return;
  }
  const button = check.querySelector('button');
  button.disabled = true;
  check.reset();
  status.textContent = 'Verifying the encrypted backup on this device…';
  try {
    const contents = await backup.text();
    if (contents !== encryptedBackup) {
      status.textContent = 'Select the original backup file from this session.';
      return;
    }
    const wallet = await Wallet.fromEncryptedJson(contents, password);
    if (wallet.address !== address) throw new Error('Backup address mismatch');
    encryptedBackup = undefined;
    URL.revokeObjectURL(download.href);
    download.removeAttribute('href');
    document.querySelector('#wallet-backup').hidden = true;
    addressField.value = address;
    document.querySelector('#wallet-finish').hidden = false;
    addressField.focus();
    status.textContent = 'Backup verified. Your public receiving address is ready.';
  } catch {
    status.textContent = 'Could not open the backup. Check the file and password and try again.';
  } finally {
    button.disabled = false;
  }
});

document.querySelector('#copy-created-address').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(addressField.value);
    status.textContent = 'Public address copied.';
  } catch {
    addressField.select();
    status.textContent = 'Copy the selected public address.';
  }
});

