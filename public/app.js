let socket = null;
const messagesEl = document.getElementById('messages');
const userListEl = document.getElementById('user-list');
const onlineCountEl = document.getElementById('online-count');
const typingIndicator = document.getElementById('typing-indicator');
const authScreen = document.getElementById('auth-screen');
const chatScreen = document.getElementById('chat-screen');
const loginForm = document.getElementById('login-form');
const signupForm = document.getElementById('signup-form');
const loginUsername = document.getElementById('login-username');
const loginPassword = document.getElementById('login-password');
const signupUsername = document.getElementById('signup-username');
const signupPassword = document.getElementById('signup-password');
const authError = document.getElementById('auth-error');
const messageForm = document.getElementById('message-form');
const messageInput = document.getElementById('message-input');
const logoutBtn = document.getElementById('logout-btn');

let typingTimeout = null;

function showAuthError(msg) {
  authError.textContent = msg || '';
  authError.classList.toggle('hidden', !msg);
}

function showScreen(screen) {
  authScreen.classList.toggle('hidden', screen !== 'auth');
  chatScreen.classList.toggle('hidden', screen !== 'chat');
  if (screen === 'chat') messageInput.focus();
}

function connectSocket() {
  socket = io({ withCredentials: true });
  socket.on('connect', () => {
    socket.on('user_list', (users) => {
      onlineCountEl.textContent = users.length;
      userListEl.innerHTML = users
        .map((u) => `<li>${escapeHtml(u.username)}</li>`)
        .join('');
    });
    socket.on('chat_message', (data) => {
      appendMessage(data, data.id === socket.id);
    });
    socket.on('user_joined', (data) => {
      appendSystemMessage(`${escapeHtml(data.username)} joined the chat`);
    });
    socket.on('user_left', (data) => {
      appendSystemMessage(`${escapeHtml(data.username)} left the chat`);
    });
    socket.on('typing', (data) => {
      typingIndicator.textContent = `${escapeHtml(data.username)} is typing...`;
      typingIndicator.classList.remove('hidden');
    });
    socket.on('stop_typing', () => {
      typingIndicator.classList.add('hidden');
    });
  });
  socket.on('connect_error', () => {
    showScreen('auth');
  });
}

function appendMessage(data, isOwn = false) {
  const div = document.createElement('div');
  div.className = `message${isOwn ? ' own' : ''}`;
  div.innerHTML = `
    <span class="sender">${escapeHtml(data.username)}</span>
    <div class="bubble">${escapeHtml(data.text)}</div>
  `;
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function appendSystemMessage(text) {
  const div = document.createElement('div');
  div.className = 'system-message';
  div.textContent = text;
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

async function checkAuth() {
  try {
    const res = await fetch('/auth/me', { credentials: 'include' });
    if (res.ok) {
      showScreen('chat');
      connectSocket();
      return;
    }
  } catch (_) {}
  showScreen('auth');
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  showAuthError('');
  const username = loginUsername.value.trim();
  const password = loginPassword.value;
  if (!username || !password) {
    showAuthError('Enter username and password');
    return;
  }
  try {
    const res = await fetch('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showAuthError(data.error || 'Login failed');
      return;
    }
    showScreen('chat');
    connectSocket();
  } catch (_) {
    showAuthError('Network error');
  }
});

signupForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  showAuthError('');
  const username = signupUsername.value.trim();
  const password = signupPassword.value;
  if (!username || !password) {
    showAuthError('Enter username and password');
    return;
  }
  try {
    const res = await fetch('/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showAuthError(data.error || 'Sign up failed');
      return;
    }
    showScreen('chat');
    connectSocket();
  } catch (_) {
    showAuthError('Network error');
  }
});

document.querySelectorAll('.auth-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    const t = tab.dataset.tab;
    document.querySelectorAll('.auth-tab').forEach((x) => x.classList.remove('active'));
    document.querySelector(`.auth-tab[data-tab="${t}"]`).classList.add('active');
    document.getElementById('login-form').classList.toggle('hidden', t !== 'login');
    document.getElementById('signup-form').classList.toggle('hidden', t !== 'signup');
    showAuthError('');
  });
});

logoutBtn.addEventListener('click', async () => {
  try {
    await fetch('/auth/logout', { method: 'POST', credentials: 'include' });
    if (socket) socket.disconnect();
    socket = null;
    showScreen('auth');
    loginPassword.value = '';
    signupUsername.value = '';
    signupPassword.value = '';
  } catch (_) {}
});

messageForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text || !socket) return;
  socket.emit('chat_message', text);
  messageInput.value = '';
  socket.emit('stop_typing');
});

messageInput.addEventListener('input', () => {
  if (!socket) return;
  socket.emit('typing');
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => socket.emit('stop_typing'), 800);
});

checkAuth();
