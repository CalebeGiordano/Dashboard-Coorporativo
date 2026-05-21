document.addEventListener('DOMContentLoaded', function() {
// Atualizar relógio em tempo real
function updateClock() {
const now = new Date();
const timeString = now.toLocaleTimeString('pt-BR', { hour12: false });
document.getElementById('liveTime').textContent = timeString;
}
setInterval(updateClock, 1000);
updateClock();
// Detectar Caps Lock
const passwordInput = document.getElementById('nexusPass');
const capsWarning = document.getElementById('capsWarning');
passwordInput.addEventListener('keyup', function(e) {
if (e.getModifierState('CapsLock')) {
capsWarning.style.display = 'flex';
} else {
capsWarning.style.display = 'none';
}
});
// Efeitos de partículas
particlesJS('particles-js', {
particles: {
number: { value: 80, density: { enable: true, value_area: 800 } },
color: { value: "#00f7ff" },
shape: { type: "circle" },
opacity: { value: 0.5, random: true },
size: { value: 3, random: true },
line_linked: { enable: true, distance: 150, color: "#00f7ff", opacity: 0.2, width: 1 },
move: { enable: true, speed: 2, direction: "none", random: true, straight: false, out_mode: "out" }
},
interactivity: {
detect_on: "canvas",
events: {
onhover: { enable: true, mode: "repulse" },
onclick: { enable: true, mode: "push" }
}
}
});
// Efeito de digitação no formulário
const inputFields = document.querySelectorAll('.input-field input');
inputFields.forEach(input => {
input.addEventListener('focus', function() {
this.parentElement.querySelector('.input-hologram').style.transform = 'scaleX(1)';
});
input.addEventListener('blur', function() {
if (this.value === '') {
this.parentElement.querySelector('.input-hologram').style.transform = 'scaleX(0)';
}
});
});
// Simulação de login
const loginForm = document.getElementById('nexusLogin');
loginForm.addEventListener('submit', function(e) {
e.preventDefault();
const accessBtn = this.querySelector('.access-btn');
const originalText = accessBtn.innerHTML;
// Efeito de loading
accessBtn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> PROCESSANDO...';
accessBtn.disabled = true;
// Simular autenticação
setTimeout(() => {
// Aqui você implementaria a lógica real de login
// Efeito de sucesso/erro (simulado)
const isSuccess = Math.random() > 0.3;
if (isSuccess) {
accessBtn.innerHTML = '<i class="fas fa-check"></i> ACESSO CONCEDIDO';
accessBtn.style.background = 'linear-gradient(135deg, rgba(0, 255, 170, 0.2) 0%, rgba(0, 255, 170, 0.3) 100%)';
accessBtn.style.borderColor = 'var(--success)';
accessBtn.style.color = 'var(--success)';
// Redirecionamento simulado
setTimeout(() => {
const u = document.getElementById('nexusUser');
const user = u ? u.value.trim() : 'Operador';
localStorage.setItem('g4fLoggedIn', 'true');
localStorage.setItem('g4f_user', user || 'Operador');
localStorage.setItem('g4f_login_time', String(Date.now()));
window.location.href = 'dashboard.html';
}, 1500);
} else {
accessBtn.innerHTML = '<i class="fas fa-times"></i> CREDENCIAIS INVÁLIDAS';
accessBtn.style.background = 'linear-gradient(135deg, rgba(255, 85, 85, 0.2) 0%, rgba(255, 85, 85, 0.3) 100%)';
accessBtn.style.borderColor = 'var(--danger)';
accessBtn.style.color = 'var(--danger)';
// Reset após 2 segundos
setTimeout(() => {
accessBtn.innerHTML = originalText;
accessBtn.style.background = 'linear-gradient(135deg, rgba(0, 247, 255, 0.1) 0%, rgba(0, 247, 255, 0.2) 100%)';
accessBtn.style.borderColor = 'rgba(0, 247, 255, 0.3)';
accessBtn.style.color = 'var(--primary-color)';
accessBtn.disabled = false;
}, 2000);
}
}, 2000);
});
// Efeito de hover no botão biométrico
const bioBtn = document.querySelector('.biometric-btn');
bioBtn.addEventListener('mouseenter', function() {
this.innerHTML = '<i class="fas fa-fingerprint"></i> ESCANEANDO...';
});
bioBtn.addEventListener('mouseleave', function() {
this.innerHTML = '<i class="fas fa-retweet"></i> Autenticação Biométrica';
});
});