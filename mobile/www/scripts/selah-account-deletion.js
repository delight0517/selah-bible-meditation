/* Account deletion requires a server-confirmed deletion of the shared identity. */
(function (root) {
  'use strict';

  function removeLocalAccount(storage, accountId) {
    if (!accountId) throw new Error('Missing account identity');
    const accountsKey = 'selah.accounts.v1';
    const accounts = JSON.parse(storage.getItem(accountsKey) || '{}');
    delete accounts[accountId];
    storage.setItem(accountsKey, JSON.stringify(accounts));
    const current = JSON.parse(storage.getItem('selah.v1') || '{}');
    if (current.owner === accountId) {
      if (accounts['@local']) storage.setItem('selah.v1', JSON.stringify(accounts['@local']));
      else storage.removeItem('selah.v1');
    }
    for (let i = storage.length - 1; i >= 0; i--) {
      const key = storage.key(i);
      if (!key?.startsWith('selah.draft.backup.')) continue;
      try {
        if (JSON.parse(storage.getItem(key) || '{}').owner === accountId) storage.removeItem(key);
      } catch (_) { /* Preserve an unreadable backup. */ }
    }
    storage.removeItem('selah.attendance.share.' + accountId);
  }

  async function deleteAccount(request, confirmation, currentPassword) {
    if (confirmation !== 'DELETE') throw new Error('confirmation_required');
    if (typeof currentPassword !== 'string' || !currentPassword) throw new Error('reauthentication_required');
    const result = await request('/account/delete', {
      method: 'POST',
      body: JSON.stringify({ confirmation: 'DELETE', currentPassword })
    });
    if (result?.ok !== true || result?.deleted !== true) throw new Error('deletion_unconfirmed');
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { removeLocalAccount, deleteAccount };
    return;
  }
  const strings = {
    ko: ['BlueCloud 계정 전체 삭제', '이 계정과 모든 연결 앱의 서버 기록이 삭제됩니다. 복구할 수 없습니다. 이 기기의 해당 계정 기록도 삭제됩니다.', '계속하려면 DELETE를 입력하세요.', '계정 삭제', '취소', '삭제하려면 로그아웃 후 다시 로그인해 주세요.', '삭제 완료를 확인하지 못했습니다. 연결 상태를 확인해 주세요.', '계정이 삭제되었습니다.'],
    ja: ['BlueCloud アカウントを完全に削除', 'このアカウントと連携アプリのサーバー上の記録が削除されます。元に戻せません。この端末の該当記録も削除されます。', '続行するには DELETE と入力してください。', 'アカウントを削除', 'キャンセル', 'ログアウトして再度ログインしてください。', '削除を確認できませんでした。接続を確認してください。', 'アカウントを削除しました。'],
    en: ['Delete entire BlueCloud account', 'This permanently deletes your account and server records across connected apps. Account records on this device will also be removed.', 'Type DELETE to continue.', 'Delete account', 'Cancel', 'Sign out and sign in again before deleting.', 'Deletion could not be confirmed. Check your connection.', 'Your account was deleted.']
  };
  const language = document.documentElement.lang?.split('-')[0] || 'en';
  const labels = strings[language] || strings.en;
  const passwordLabel = { ko: '현재 계정 비밀번호', ja: '現在のアカウントのパスワード', en: 'Current account password' }[language] || 'Current account password';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn ghost';
  button.textContent = labels[0];
  button.style.width = '100%';
  document.getElementById('signedIn').append(button);
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-labelledby', 'selahDeleteTitle');
  dialog.innerHTML = '<h2 id="selahDeleteTitle"></h2><p></p><label for="selahDeleteConfirm"></label><input id="selahDeleteConfirm" autocomplete="off"><p role="status"></p><div class="dialog-actions"><button type="button" class="btn secondary"></button><button type="button" class="btn"></button></div>';
  document.body.append(dialog);
  const [cancel, confirm] = dialog.querySelectorAll('button');
  const input = dialog.querySelector('input');
  const status = dialog.querySelector('[role=status]');
  let deleting = false;
  dialog.querySelector('h2').textContent = labels[0];
  dialog.querySelector('p').textContent = labels[1];
  dialog.querySelector('label').textContent = labels[2];
  const passwordLabelElement = document.createElement('label');
  passwordLabelElement.textContent = passwordLabel;
  const password = document.createElement('input');
  password.type = 'password';
  password.autocomplete = 'current-password';
  passwordLabelElement.append(password);
  input.before(passwordLabelElement);
  cancel.textContent = labels[4];
  confirm.textContent = labels[3];
  confirm.disabled = true;
  button.onclick = () => {
    input.value = '';
    password.value = '';
    status.textContent = '';
    confirm.disabled = true;
    dialog.showModal();
  };
  const updateConfirm = () => { confirm.disabled = input.value !== 'DELETE' || !password.value; };
  input.oninput = password.oninput = updateConfirm;
  dialog.addEventListener('close', () => { password.value = ''; });
  cancel.onclick = () => dialog.close();
  dialog.addEventListener('cancel', event => { if (deleting) event.preventDefault(); });
  confirm.onclick = async () => {
    if (deleting || !token || !accountId || input.value !== 'DELETE' || !password.value) return;
    const deletingAccount = accountId;
    deleting = true;
    confirm.disabled = cancel.disabled = button.disabled = true;
    try {
      await deleteAccount(request, input.value, password.value);
      password.value = '';
      if (accountId === deletingAccount) {
        clearTimeout(syncTimer);
        token = '';
        localStorage.removeItem(tokenKey);
        forgetSession();
      }
      try { removeLocalAccount(localStorage, deletingAccount); } catch (_) {
        status.textContent = labels[7] + ' ' + labels[6];
        deleting = false;
        return;
      }
      dialog.close();
      window.location.reload();
    } catch (error) {
      deleting = false;
      status.textContent = error.status === 403 && error.message === 'reauthentication_required' ? labels[5] : labels[6];
      cancel.disabled = button.disabled = false;
      password.value = '';
      confirm.disabled = true;
    }
  };
})(typeof globalThis === 'undefined' ? this : globalThis);
