// CONFIGURAÇÃO DO SUPABASE (mantida apenas para lista de alunos)
const SUPABASE_URL = 'https://caadqubmelbbdnzdmqpf.supabase.co';
const SUPABASE_KEY = 'sb_publishable_LcLLXnNaNUkhgIxv9Uh3Gg_bhoWkHAG';
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ===== ESTADO GLOBAL =====
let chatState = {
    currentUser: null,
    userRole: null,
    userId: null,
    userRM: null,
    userName: null,
    
    currentDepartment: 'all',
    messages: [],
    isTyping: false,
    
    selectedStudent: null,
    adminMessages: new Map(),
    studentsList: [],
    
    refreshInterval: null
};

// ===== INICIALIZAÇÃO =====
document.addEventListener('DOMContentLoaded', function() {
    console.log('🚀 Sistema de Chat (LocalStorage) iniciado...');
    
    // Inicializar sistemas do header
    initializeHeaderSystems();
    
    // Inicializar chat baseado na autenticação
    initializeFromYourSystem();
});

// ===== INICIALIZAÇÃO BASEADA NO SEU SISTEMA =====
function initializeFromYourSystem() {
    console.log('🔐 Verificando autenticação do sistema...');
    
    // 1. Verificar se é administrador
    const adminLoggedIn = localStorage.getItem('adminLoggedIn') === 'true' || 
                         localStorage.getItem('userType') === 'admin';
    
    if (adminLoggedIn) {
        console.log('👔 Usuário identificado como ADMINISTRADOR');
        
        const userData = {
            id: 'admin',
            name: 'Administrador',
            role: 'admin'
        };
        
        initializeChat(userData);
        showNotification('Bem-vindo, Administrador!', 'success');
        return;
    }
    
    // 2. Verificar se é aluno
    const alunoLogado = localStorage.getItem('alunoLogado');
    
    if (alunoLogado) {
        try {
            const alunoData = JSON.parse(alunoLogado);
            console.log('🎓 Aluno logado encontrado:', alunoData);
            
            if (alunoData.rm) {
                const userData = {
                    id: `aluno_${alunoData.rm}`,
                    rm: alunoData.rm.toString(),
                    name: alunoData.nome || `Aluno ${alunoData.rm}`,
                    role: 'student'
                };
                
                initializeChat(userData);
                showNotification(`Bem-vindo ao chat, ${userData.name}!`, 'success');
                return;
            }
        } catch (error) {
            console.error('❌ Erro ao analisar dados do aluno:', error);
        }
    }
    
    // 3. Verificar localStorage direto
    const directRM = localStorage.getItem('studentRM') || localStorage.getItem('rm');
    const directName = localStorage.getItem('studentName') || localStorage.getItem('nome');
    
    if (directRM) {
        console.log('📦 Dados encontrados no localStorage');
        
        const userData = {
            id: `aluno_${directRM}`,
            rm: directRM,
            name: directName || `Aluno ${directRM}`,
            role: 'student'
        };
        
        initializeChat(userData);
        showNotification(`Bem-vindo, ${userData.name}!`, 'success');
        return;
    }
    
    // 4. Mostrar opções de autenticação
    showAuthenticationOptions();
}

// ===== INICIALIZAÇÃO DO CHAT =====
function initializeChat(userData) {
    console.log('👤 Inicializando chat para:', userData);
    
    // Salvar estado do usuário
    chatState.currentUser = userData;
    chatState.userRole = userData.role;
    chatState.userId = userData.id;
    chatState.userRM = userData.rm;
    chatState.userName = userData.name;
    
    // Atualizar interface
    updateUserInterface();
    setupChatInterface();
    
    // Inicializar sistemas de chat
    if (userData.role === 'admin') {
        initializeAdminChat();
    } else {
        initializeStudentChat();
    }
    
    // Iniciar sistema de atualização automática
    setupAutoRefresh();
    
    console.log('✅ Chat inicializado com sucesso');
}

// ===== SISTEMA DE ARMAZENAMENTO LOCAL =====

// Gerar ID único para mensagens
function generateMessageId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

// Salvar mensagem no localStorage
function saveMessageToLocalStorage(message) {
    try {
        // Obter todas as mensagens
        const allMessages = getAllMessagesFromLocalStorage();
        
        // Adicionar nova mensagem
        allMessages.push(message);
        
        // Salvar de volta no localStorage
        localStorage.setItem('chat_messages', JSON.stringify(allMessages));
        
        console.log('💾 Mensagem salva no localStorage:', message);
        return true;
    } catch (error) {
        console.error('❌ Erro ao salvar mensagem:', error);
        return false;
    }
}

// Obter todas as mensagens do localStorage
function getAllMessagesFromLocalStorage() {
    try {
        const messages = localStorage.getItem('chat_messages');
        return messages ? JSON.parse(messages) : [];
    } catch (error) {
        console.error('❌ Erro ao obter mensagens:', error);
        return [];
    }
}

// Obter mensagens de um usuário específico
function getMessagesForUser(userId) {
    const allMessages = getAllMessagesFromLocalStorage();
    return allMessages.filter(message => 
        message.sender_id === userId || message.receiver_id === userId
    );
}

// Obter mensagens entre admin e um aluno específico
function getMessagesBetweenAdminAndStudent(studentRm) {
    const allMessages = getAllMessagesFromLocalStorage();
    return allMessages.filter(message => 
        (message.sender_id === 'admin' && message.receiver_id === `aluno_${studentRm}`) ||
        (message.sender_id === `aluno_${studentRm}` && message.receiver_id === 'admin')
    );
}

// Obter todos os alunos que enviaram mensagens
function getStudentsFromMessages() {
    const allMessages = getAllMessagesFromLocalStorage();
    const studentsMap = new Map();
    
    allMessages.forEach(message => {
        if (message.sender_role === 'student' && message.sender_rm) {
            if (!studentsMap.has(message.sender_rm)) {
                studentsMap.set(message.sender_rm, {
                    id: message.sender_id,
                    rm: message.sender_rm,
                    nome_completo: message.sender_name || `Aluno ${message.sender_rm}`,
                    turma_id: message.sender_class || 'Não informada'
                });
            }
        }
    });
    
    return Array.from(studentsMap.values());
}

// ===== CHAT DO ALUNO - VERSÃO CORRIGIDA =====
function initializeStudentChat() {
    console.log('🎓 Inicializando chat do aluno...');
    setupStudentEventListeners();
    loadStudentMessages();
    setupDepartments();
}

function setupStudentEventListeners() {
    console.log('🎓 Configurando event listeners do aluno...');
    
    const messageInput = document.getElementById('messageInput');
    const sendBtn = document.getElementById('sendBtn');
    
    if (messageInput) {
        console.log('✅ Input de mensagem encontrado');
        
        // Auto-expandir textarea
        messageInput.addEventListener('input', function() {
            this.style.height = 'auto';
            this.style.height = Math.min(this.scrollHeight, 150) + 'px';
        });

        // Enviar com Enter (sem Shift)
        messageInput.addEventListener('keydown', function(e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                console.log('⌨️ Enter pressionado para enviar');
                sendStudentMessage();
            }
        });
    } else {
        console.error('❌ Input de mensagem NÃO encontrado!');
    }
    
    if (sendBtn) {
        console.log('✅ Botão de enviar encontrado');
        
        // Adicionar evento de clique CORRETAMENTE
        sendBtn.addEventListener('click', function(e) {
            e.preventDefault();
            console.log('🖱️ Botão de enviar clicado');
            sendStudentMessage();
        });
        
        // Adicionar estilo para indicar que é clicável
        sendBtn.style.cursor = 'pointer';
        sendBtn.style.opacity = '1';
    } else {
        console.error('❌ Botão de enviar NÃO encontrado!');
    }
    
    // Testar se os elementos estão realmente funcionando
    setTimeout(() => {
        if (messageInput) {
            messageInput.placeholder = "Digite sua mensagem aqui...";
            messageInput.focus();
            showNotification('Chat pronto! Digite sua mensagem e clique em enviar ou pressione Enter.', 'info');
        }
    }, 500);
}

function loadStudentMessages() {
    try {
        console.log('📥 Carregando mensagens do aluno do localStorage...');
        
        chatState.messages = getMessagesForUser(chatState.userId);
        
        // Ordenar por data (mais antigas primeiro)
        chatState.messages.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
        
        renderStudentMessages();
        console.log(`✅ ${chatState.messages.length} mensagens carregadas para o aluno`);
        
    } catch (error) {
        console.error('❌ Erro ao carregar mensagens:', error);
        chatState.messages = [];
        renderStudentMessages();
    }
}

function renderStudentMessages() {
    const container = document.getElementById('messagesContainer');
    if (!container) {
        console.error('❌ Container de mensagens não encontrado!');
        return;
    }
    
    container.innerHTML = '';

    if (chatState.messages.length === 0) {
        container.innerHTML = `
            <div class="no-messages" style="
                text-align: center;
                padding: 40px 20px;
                color: #666;
            ">
                <div style="font-size: 48px; color: #ccc; margin-bottom: 15px;">
                    <i class="fas fa-comments"></i>
                </div>
                <h3 style="color: #333; margin-bottom: 10px;">Nenhuma mensagem ainda</h3>
                <p style="font-size: 14px;">Seja o primeiro a iniciar a conversa!</p>
            </div>
        `;
        return;
    }

    chatState.messages.forEach(message => {
        const messageElement = createMessageElement(message);
        container.appendChild(messageElement);
    });

    scrollToBottom('messagesContainer');
}

function createMessageElement(message) {
    const messageDiv = document.createElement('div');
    const isUserMessage = message.sender_id === chatState.userId;
    
    messageDiv.className = `message ${isUserMessage ? 'user' : 'admin'}`;
    messageDiv.dataset.id = message.id;

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.innerHTML = isUserMessage ? '<i class="fas fa-user"></i>' : '<i class="fas fa-user-tie"></i>';

    const content = document.createElement('div');
    content.className = 'message-content';

    const header = document.createElement('div');
    header.className = 'message-header';
    
    const senderName = document.createElement('span');
    senderName.className = 'message-sender';
    senderName.textContent = isUserMessage ? 'Você' : (message.sender_name || 'Diretoria');

    const time = document.createElement('span');
    time.className = 'message-time';
    time.textContent = formatTime(message.created_at);
    
    header.appendChild(senderName);
    header.appendChild(time);

    const text = document.createElement('div');
    text.className = 'message-text';
    text.textContent = message.message_text || '';

    content.appendChild(header);
    content.appendChild(text);

    // Status apenas para mensagens do usuário
    if (isUserMessage) {
        const status = document.createElement('div');
        status.className = 'message-status';
        status.innerHTML = message.is_read ? 
            '<i class="fas fa-check-double"></i> Lida' : 
            '<i class="fas fa-check"></i> Enviada';
        content.appendChild(status);
    }

    messageDiv.appendChild(avatar);
    messageDiv.appendChild(content);

    return messageDiv;
}

// ===== FUNÇÃO PRINCIPAL DE ENVIO DO ALUNO =====
function sendStudentMessage() {
    console.log('📤 Tentando enviar mensagem como aluno...');
    
    const input = document.getElementById('messageInput');
    const sendBtn = document.getElementById('sendBtn');
    
    if (!input) {
        console.error('❌ Input não encontrado!');
        showNotification('Erro: campo de mensagem não encontrado', 'error');
        return;
    }
    
    const text = input.value.trim();

    if (!text) {
        showNotification('Digite uma mensagem antes de enviar', 'warning');
        return;
    }

    console.log(`📝 Texto a enviar: "${text}"`);

    try {
        // Criar nova mensagem
        const newMessage = {
            id: generateMessageId(),
            sender_id: chatState.userId,
            receiver_id: 'admin',
            sender_rm: chatState.userRM,
            sender_role: 'student',
            sender_name: chatState.userName,
            receiver_role: 'admin',
            message_text: text,
            department: chatState.currentDepartment,
            is_read: false,
            created_at: new Date().toISOString()
        };

        console.log('📨 Nova mensagem criada:', newMessage);

        // Salvar no localStorage
        const saved = saveMessageToLocalStorage(newMessage);
        
        if (!saved) {
            showNotification('Erro ao salvar mensagem', 'error');
            return;
        }

        // Adicionar à lista local
        chatState.messages.push(newMessage);
        
        // Renderizar mensagens
        renderStudentMessages();

        // Limpar e resetar input
        input.value = '';
        input.style.height = 'auto';
        input.focus();
        
        // Feedback visual no botão
        if (sendBtn) {
            const originalHTML = sendBtn.innerHTML;
            sendBtn.innerHTML = '<i class="fas fa-check"></i>';
            sendBtn.style.background = '#10b981';
            
            setTimeout(() => {
                sendBtn.innerHTML = originalHTML;
                sendBtn.style.background = '';
            }, 1000);
        }
        
        showNotification('✅ Mensagem enviada para a diretoria!', 'success');
        
        // Simular notificação para admin
        simulateAdminNotification(newMessage);

    } catch (error) {
        console.error('❌ Erro ao enviar mensagem:', error);
        showNotification('Erro ao enviar mensagem. Tente novamente.', 'error');
    }
}

// ===== SIMULAR NOTIFICAÇÃO PARA ADMIN =====
function simulateAdminNotification(message) {
    console.log(`📢 Notificando admin sobre mensagem de ${message.sender_name || message.sender_rm}`);
    
    // Adicionar notificação para admin se estiver logado
    if (localStorage.getItem('adminLoggedIn') === 'true') {
        const adminNotifications = JSON.parse(localStorage.getItem('admin_notifications') || '[]');
        adminNotifications.push({
            id: generateMessageId(),
            student_rm: message.sender_rm,
            student_name: message.sender_name,
            message_preview: message.message_text.substring(0, 50) + '...',
            timestamp: new Date().toISOString(),
            read: false
        });
        localStorage.setItem('admin_notifications', JSON.stringify(adminNotifications));
    }
}

// ===== CHAT DO ADMINISTRADOR =====
async function initializeAdminChat() {
    console.log('👔 Inicializando chat do administrador...');
    await loadStudentsList();
    setupAdminEventListeners();
    startAdminPolling();
    
    // Mostrar notificações pendentes
    showAdminNotifications();
}

function showAdminNotifications() {
    try {
        const notifications = JSON.parse(localStorage.getItem('admin_notifications') || '[]');
        const unread = notifications.filter(n => !n.read);
        
        if (unread.length > 0) {
            showNotification(`Você tem ${unread.length} nova(s) mensagem(ns) de alunos`, 'info');
            
            // Marcar como lidas
            const allNotifications = notifications.map(n => ({...n, read: true}));
            localStorage.setItem('admin_notifications', JSON.stringify(allNotifications));
        }
    } catch (error) {
        console.error('Erro ao verificar notificações:', error);
    }
}

function setupAdminEventListeners() {
    const adminInput = document.getElementById('adminMessageInput');
    const adminSendBtn = document.getElementById('adminSendBtn');
    
    if (adminInput) {
        adminInput.addEventListener('input', function() {
            this.style.height = 'auto';
            this.style.height = Math.min(this.scrollHeight, 150) + 'px';
        });

        adminInput.addEventListener('keydown', function(e) {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendAdminMessage();
            }
        });
    }
    
    if (adminSendBtn) {
        adminSendBtn.addEventListener('click', function(e) {
            e.preventDefault();
            sendAdminMessage();
        });
        
        adminSendBtn.style.cursor = 'pointer';
    }
}

async function loadStudentsList() {
    try {
        console.log('📥 Carregando lista de alunos...');
        
        // Primeiro tentar do Supabase
        const { data: alunos, error: alunosError } = await supabase
            .from('alunos')
            .select('id, rm, nome_completo, turma_id')
            .order('nome_completo');

        if (!alunosError && alunos && alunos.length > 0) {
            chatState.studentsList = alunos;
        } else {
            // Se não encontrar no Supabase, buscar das mensagens no localStorage
            console.log('⚠️ Buscando alunos das mensagens no localStorage...');
            chatState.studentsList = getStudentsFromMessages();
        }
        
        // Adicionar alunos únicos da base de dados local
        const localStudents = getStudentsFromMessages();
        const existingRMs = new Set(chatState.studentsList.map(s => s.rm));
        
        localStudents.forEach(student => {
            if (!existingRMs.has(student.rm)) {
                chatState.studentsList.push(student);
            }
        });
        
        renderStudentsList();
        
        const totalStudentsElement = document.getElementById('totalStudents');
        if (totalStudentsElement) {
            totalStudentsElement.textContent = chatState.studentsList.length;
        }
        
        console.log(`✅ ${chatState.studentsList.length} alunos carregados`);
        
    } catch (error) {
        console.error('❌ Erro ao carregar alunos:', error);
        chatState.studentsList = getStudentsFromMessages();
        renderStudentsList();
    }
}

function renderStudentsList() {
    const container = document.getElementById('studentsList');
    if (!container) return;
    
    if (chatState.studentsList.length === 0) {
        container.innerHTML = `
            <div class="no-students">
                <i class="fas fa-users-slash"></i>
                <span>Nenhum aluno encontrado</span>
            </div>
        `;
        return;
    }

    container.innerHTML = '';

    // Ordenar alunos por nome
    const sortedStudents = [...chatState.studentsList].sort((a, b) => 
        a.nome_completo.localeCompare(b.nome_completo)
    );

    sortedStudents.forEach(aluno => {
        const studentElement = createStudentElement(aluno);
        container.appendChild(studentElement);
    });

    setupStudentSearch();
}

function createStudentElement(aluno) {
    const studentDiv = document.createElement('div');
    studentDiv.className = 'student-item';
    studentDiv.dataset.studentRm = aluno.rm;

    studentDiv.addEventListener('click', () => selectStudent(aluno));

    const avatar = document.createElement('div');
    avatar.className = 'student-avatar';
    avatar.innerHTML = '<i class="fas fa-user"></i>';

    const info = document.createElement('div');
    info.className = 'student-info';

    const name = document.createElement('div');
    name.className = 'student-name';
    name.textContent = aluno.nome_completo || `Aluno RM ${aluno.rm}`;

    const details = document.createElement('div');
    details.className = 'student-details';

    const rm = document.createElement('div');
    rm.className = 'student-rm';
    rm.textContent = `RM: ${aluno.rm}`;

    const turma = document.createElement('div');
    turma.className = 'student-turma';
    turma.textContent = aluno.turma_id || 'Turma não informada';

    details.appendChild(rm);
    details.appendChild(turma);
    info.appendChild(name);
    info.appendChild(details);
    studentDiv.appendChild(avatar);
    studentDiv.appendChild(info);

    return studentDiv;
}

function setupStudentSearch() {
    const searchInput = document.getElementById('studentSearch');
    if (!searchInput) return;
    
    searchInput.addEventListener('input', function() {
        const searchTerm = this.value.toLowerCase();
        const studentItems = document.querySelectorAll('.student-item');
        
        studentItems.forEach(item => {
            const studentName = item.querySelector('.student-name').textContent.toLowerCase();
            const studentRM = item.querySelector('.student-rm').textContent.toLowerCase();
            const isVisible = studentName.includes(searchTerm) || studentRM.includes(searchTerm);
            item.style.display = isVisible ? 'flex' : 'none';
        });
    });
}

async function selectStudent(aluno) {
    // Remover seleção anterior
    document.querySelectorAll('.student-item').forEach(item => {
        item.classList.remove('active');
    });
    
    // Adicionar seleção atual
    const selectedItem = document.querySelector(`[data-student-rm="${aluno.rm}"]`);
    if (selectedItem) {
        selectedItem.classList.add('active');
    }

    chatState.selectedStudent = aluno;
    
    // Atualizar header
    updateSelectedStudentInfo(aluno);
    
    // Habilitar input
    const adminInput = document.getElementById('adminMessageInput');
    const adminSendBtn = document.getElementById('adminSendBtn');
    
    if (adminInput) adminInput.disabled = false;
    if (adminSendBtn) adminSendBtn.disabled = false;
    
    // Carregar mensagens com este aluno
    await loadAdminMessages(aluno);
}

function updateSelectedStudentInfo(aluno) {
    const container = document.getElementById('selectedStudentInfo');
    if (!container) return;
    
    container.innerHTML = `
        <div class="student-avatar large">
            <i class="fas fa-user"></i>
        </div>
        <div class="student-details">
            <h3>${aluno.nome_completo || `Aluno RM ${aluno.rm}`}</h3>
            <span class="student-status">
                RM: ${aluno.rm} • ${aluno.turma_id || 'Turma não informada'}
            </span>
        </div>
    `;
}

async function loadAdminMessages(aluno) {
    try {
        console.log(`📥 Carregando mensagens do aluno ${aluno.rm} do localStorage...`);
        
        const messages = getMessagesBetweenAdminAndStudent(aluno.rm);
        
        // Ordenar por data
        const sortedMessages = messages.sort((a, b) => 
            new Date(a.created_at) - new Date(b.created_at)
        );
        
        chatState.adminMessages.set(aluno.rm, sortedMessages);
        renderAdminMessages(sortedMessages);
        
        console.log(`✅ ${sortedMessages.length} mensagens carregadas do aluno`);
        
    } catch (error) {
        console.error('❌ Erro ao carregar mensagens do aluno:', error);
        chatState.adminMessages.set(aluno.rm, []);
        renderAdminMessages([]);
    }
}

function renderAdminMessages(messages) {
    const container = document.getElementById('adminMessagesContainer');
    if (!container) return;
    
    container.innerHTML = '';

    if (messages.length === 0) {
        const aluno = chatState.selectedStudent;
        container.innerHTML = `
            <div class="no-messages" style="text-align: center; padding: 40px 20px; color: #666;">
                <div style="font-size: 48px; color: #ccc; margin-bottom: 15px;">
                    <i class="fas fa-comments"></i>
                </div>
                <h3 style="color: #333; margin-bottom: 10px;">Nenhuma mensagem</h3>
                <p style="font-size: 14px;">Inicie uma conversa com ${aluno?.nome_completo || 'o aluno'}</p>
            </div>
        `;
        return;
    }

    messages.forEach(message => {
        const messageElement = createAdminMessageElement(message);
        container.appendChild(messageElement);
    });

    scrollToBottom('adminMessagesContainer');
}

function createAdminMessageElement(message) {
    const messageDiv = document.createElement('div');
    const isAdminMessage = message.sender_id === 'admin';
    
    messageDiv.className = `message ${isAdminMessage ? 'admin' : 'user'}`;
    messageDiv.dataset.id = message.id;

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.innerHTML = isAdminMessage ? '<i class="fas fa-user-tie"></i>' : '<i class="fas fa-user"></i>';

    const content = document.createElement('div');
    content.className = 'message-content';

    const header = document.createElement('div');
    header.className = 'message-header';
    
    const senderName = document.createElement('span');
    senderName.className = 'message-sender';
    senderName.textContent = isAdminMessage ? 'Você (Administrador)' : (message.sender_name || 'Aluno');

    const time = document.createElement('span');
    time.className = 'message-time';
    time.textContent = formatTime(message.created_at);
    
    header.appendChild(senderName);
    header.appendChild(time);

    const text = document.createElement('div');
    text.className = 'message-text';
    text.textContent = message.message_text || '';

    content.appendChild(header);
    content.appendChild(text);
    messageDiv.appendChild(avatar);
    messageDiv.appendChild(content);

    return messageDiv;
}

function sendAdminMessage() {
    if (!chatState.selectedStudent) {
        showNotification('Selecione um aluno primeiro', 'warning');
        return;
    }

    const input = document.getElementById('adminMessageInput');
    const sendBtn = document.getElementById('adminSendBtn');
    
    if (!input) return;
    
    const text = input.value.trim();

    if (!text) {
        showNotification('Digite uma mensagem', 'warning');
        return;
    }

    try {
        const aluno = chatState.selectedStudent;
        
        const newMessage = {
            id: generateMessageId(),
            sender_id: 'admin',
            receiver_id: `aluno_${aluno.rm}`,
            sender_role: 'admin',
            sender_name: 'Administrador',
            receiver_rm: aluno.rm,
            receiver_role: 'student',
            message_text: text,
            is_read: false,
            created_at: new Date().toISOString()
        };

        console.log('📤 Enviando mensagem para o aluno (localStorage):', newMessage);

        // Salvar no localStorage
        const saved = saveMessageToLocalStorage(newMessage);
        
        if (!saved) {
            showNotification('Erro ao salvar mensagem', 'error');
            return;
        }

        // Adicionar à lista local
        const studentMessages = chatState.adminMessages.get(aluno.rm) || [];
        studentMessages.push(newMessage);
        chatState.adminMessages.set(aluno.rm, studentMessages);
        renderAdminMessages(studentMessages);

        // Limpar input
        input.value = '';
        input.style.height = 'auto';
        input.focus();
        
        // Feedback visual no botão
        if (sendBtn) {
            const originalHTML = sendBtn.innerHTML;
            sendBtn.innerHTML = '<i class="fas fa-check"></i>';
            sendBtn.style.background = '#10b981';
            
            setTimeout(() => {
                sendBtn.innerHTML = originalHTML;
                sendBtn.style.background = '';
            }, 1000);
        }
        
        showNotification('Mensagem enviada para o aluno', 'success');

    } catch (error) {
        console.error('❌ Erro ao enviar mensagem:', error);
        showNotification('Erro ao enviar mensagem', 'error');
    }
}

// ===== SISTEMA DE ATUALIZAÇÃO AUTOMÁTICA =====
function setupAutoRefresh() {
    // Limpar intervalo anterior
    if (chatState.refreshInterval) {
        clearInterval(chatState.refreshInterval);
    }
    
    // Atualizar mensagens a cada 2 segundos
    chatState.refreshInterval = setInterval(() => {
        refreshMessages();
    }, 2000);
    
    console.log('🔄 Sistema de atualização automática iniciado');
}

function refreshMessages() {
    if (chatState.userRole === 'admin') {
        if (chatState.selectedStudent) {
            const aluno = chatState.selectedStudent;
            const currentMessages = chatState.adminMessages.get(aluno.rm) || [];
            const newMessages = getMessagesBetweenAdminAndStudent(aluno.rm);
            
            if (newMessages.length !== currentMessages.length) {
                console.log('🔄 Atualizando mensagens do admin...');
                chatState.adminMessages.set(aluno.rm, newMessages);
                renderAdminMessages(newMessages);
            }
        }
    } else {
        const currentCount = chatState.messages.length;
        const newMessages = getMessagesForUser(chatState.userId);
        
        if (newMessages.length !== currentCount) {
            console.log('🔄 Atualizando mensagens do aluno...');
            chatState.messages = newMessages;
            renderStudentMessages();
            
            // Verificar se há novas mensagens do admin
            const newFromAdmin = newMessages.filter(msg => 
                msg.sender_id === 'admin' && 
                !chatState.messages.some(m => m.id === msg.id)
            );
            
            if (newFromAdmin.length > 0 && !document.hidden) {
                showNotification('📩 Nova mensagem da diretoria!', 'info');
            }
        }
    }
}

function startAdminPolling() {
    setInterval(() => {
        if (chatState.userRole === 'admin') {
            const allMessages = getAllMessagesFromLocalStorage();
            const newMessagesFromStudents = allMessages.filter(msg => 
                msg.receiver_id === 'admin' && !msg.is_read
            );
            
            if (newMessagesFromStudents.length > 0) {
                // Atualizar lista de alunos se houver novas mensagens
                loadStudentsList();
            }
        }
    }, 5000);
}

// ===== FUNÇÕES AUXILIARES =====
function formatTime(timestamp) {
    try {
        const date = new Date(timestamp);
        const now = new Date();
        const diffMs = now - date;
        const diffMins = Math.floor(diffMs / 60000);
        
        if (diffMins < 1) return 'Agora';
        if (diffMins < 60) return `${diffMins} min atrás`;
        
        return date.toLocaleTimeString('pt-BR', { 
            hour: '2-digit', 
            minute: '2-digit',
            hour12: false 
        });
    } catch (error) {
        return 'Agora';
    }
}

function scrollToBottom(containerId) {
    const container = document.getElementById(containerId);
    if (container) {
        setTimeout(() => {
            container.scrollTop = container.scrollHeight;
        }, 100);
    }
}

function setupDepartments() {
    const departmentItems = document.querySelectorAll('.department-item');
    
    departmentItems.forEach(item => {
        item.addEventListener('click', function() {
            departmentItems.forEach(i => i.classList.remove('active'));
            this.classList.add('active');
            
            const department = this.dataset.department;
            chatState.currentDepartment = department;
            
            showNotification(`Setor alterado para: ${this.querySelector('h4').textContent}`, 'info');
        });
    });
}

function updateUserInterface() {
    const userNameElement = document.getElementById('userName');
    const userRoleElement = document.getElementById('userRole');
    
    if (userNameElement) {
        userNameElement.textContent = chatState.userName || 'Usuário';
    }
    
    if (userRoleElement) {
        userRoleElement.textContent = chatState.userRole === 'admin' ? 'Administrador' : 'Aluno';
        userRoleElement.className = `user-role ${chatState.userRole}`;
    }
    
    if (chatState.userRole === 'student' && chatState.userRM) {
        const studentRMDisplay = document.getElementById('studentRMDisplay');
        if (studentRMDisplay) {
            studentRMDisplay.textContent = chatState.userRM;
        }
    }
}

function setupChatInterface() {
    const studentChat = document.getElementById('studentChat');
    const adminChat = document.getElementById('adminChat');
    
    if (chatState.userRole === 'admin') {
        if (studentChat) studentChat.style.display = 'none';
        if (adminChat) adminChat.style.display = 'block';
    } else {
        if (studentChat) studentChat.style.display = 'block';
        if (adminChat) adminChat.style.display = 'none';
    }
}

// ===== SISTEMA DE HEADER =====
function initializeHeaderSystems() {
    const zoomIn = document.getElementById('zoom-in');
    const zoomOut = document.getElementById('zoom-out');
    
    let currentZoom = 100;
    
    if (zoomIn && zoomOut) {
        zoomIn.addEventListener('click', function() {
            if (currentZoom < 150) {
                currentZoom += 10;
                document.body.style.zoom = currentZoom + '%';
                showNotification(`Zoom: ${currentZoom}%`, 'info');
            }
        });
        
        zoomOut.addEventListener('click', function() {
            if (currentZoom > 50) {
                currentZoom -= 10;
                document.body.style.zoom = currentZoom + '%';
                showNotification(`Zoom: ${currentZoom}%`, 'info');
            }
        });
    }
}

// ===== SISTEMA DE NOTIFICAÇÕES =====
function showNotification(message, type = 'info') {
    // Remover notificação existente
    const existing = document.querySelector('.notification');
    if (existing) existing.remove();
    
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    
    const icons = {
        success: 'check-circle',
        error: 'exclamation-circle',
        info: 'info-circle',
        warning: 'exclamation-triangle'
    };
    
    notification.innerHTML = `
        <i class="fas fa-${icons[type]}"></i>
        <span>${message}</span>
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.style.opacity = '1';
        notification.style.transform = 'translateX(0)';
    }, 10);
    
    setTimeout(() => {
        notification.style.opacity = '0';
        notification.style.transform = 'translateX(100%)';
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 300);
    }, 4000);
}

// ===== FUNÇÕES DE AUTENTICAÇÃO =====
function showAuthenticationOptions() {
    const container = document.querySelector('.chat-container') || document.body;
    
    const optionsHTML = `
        <div style="text-align: center; padding: 40px;">
            <div style="font-size: 64px; color: #3b82f6; margin-bottom: 20px;">
                <i class="fas fa-comments"></i>
            </div>
            <h3 style="color: #333; margin-bottom: 15px;">Acesso ao Chat</h3>
            <p style="color: #666; margin-bottom: 30px;">
                Para acessar o chat, faça login no sistema principal.
            </p>
            <button onclick="window.location.href='index.html'" style="
                background: #3b82f6;
                color: white;
                border: none;
                padding: 12px 30px;
                border-radius: 8px;
                cursor: pointer;
                font-size: 16px;
                display: inline-flex;
                align-items: center;
                gap: 10px;
            ">
                <i class="fas fa-sign-in-alt"></i>
                Ir para Login
            </button>
        </div>
    `;
    
    if (container) {
        container.innerHTML = optionsHTML;
    }
}

// ===== FUNÇÕES GLOBAIS =====
// Funções do aluno
window.toggleEmojis = function() {
    const picker = document.getElementById('emojiPicker');
    if (picker) {
        picker.style.display = picker.style.display === 'block' ? 'none' : 'block';
    }
};

window.addEmoji = function(emoji) {
    const input = chatState.userRole === 'admin' ? 
        document.getElementById('adminMessageInput') : 
        document.getElementById('messageInput');
    
    if (input) {
        input.value += emoji;
        input.focus();
        
        if (chatState.userRole === 'admin') {
            adminToggleEmojis();
        } else {
            toggleEmojis();
        }
    }
};

window.sendQuickMessage = function(type) {
    const messages = {
        'agendamento': 'Gostaria de agendar uma reunião com a diretoria.',
        'documento': 'Preciso solicitar um documento escolar.',
        'duvida': 'Tenho uma dúvida que gostaria de esclarecer.'
    };

    const input = document.getElementById('messageInput');
    if (input) {
        input.value = messages[type] || 'Mensagem rápida';
        input.focus();
        showNotification('Mensagem rápida adicionada. Pressione Enter para enviar.', 'info');
    }
};

window.clearChat = function() {
    showConfirmModal('Tem certeza que deseja limpar seu histórico do chat?', async () => {
        if (chatState.userRole === 'student') {
            try {
                const allMessages = getAllMessagesFromLocalStorage();
                const filteredMessages = allMessages.filter(message => 
                    !(message.sender_id === chatState.userId || message.receiver_id === chatState.userId)
                );
                
                localStorage.setItem('chat_messages', JSON.stringify(filteredMessages));
                
                chatState.messages = [];
                renderStudentMessages();
                showNotification('Histórico do chat limpo', 'success');
            } catch (error) {
                console.error('Erro ao limpar chat:', error);
                showNotification('Erro ao limpar chat', 'error');
            }
        }
    });
};

window.refreshChat = function() {
    if (chatState.userRole === 'admin') {
        loadStudentsList();
        if (chatState.selectedStudent) {
            loadAdminMessages(chatState.selectedStudent);
        }
    } else {
        loadStudentMessages();
    }
    showNotification('Chat atualizado', 'info');
};

// Funções do admin
window.adminToggleEmojis = function() {
    const picker = document.getElementById('adminEmojiPicker');
    if (picker) {
        picker.style.display = picker.style.display === 'block' ? 'none' : 'block';
    }
};

window.sendAdminMessage = sendAdminMessage;

window.adminClearChat = function() {
    if (!chatState.selectedStudent) {
        showNotification('Selecione um aluno primeiro', 'warning');
        return;
    }
    
    showConfirmModal('Tem certeza que deseja limpar o chat com este aluno?', async () => {
        const aluno = chatState.selectedStudent;
        try {
            const allMessages = getAllMessagesFromLocalStorage();
            const filteredMessages = allMessages.filter(message => 
                !(message.sender_id === 'admin' && message.receiver_id === `aluno_${aluno.rm}`) &&
                !(message.sender_id === `aluno_${aluno.rm}` && message.receiver_id === 'admin')
            );
            
            localStorage.setItem('chat_messages', JSON.stringify(filteredMessages));
            
            chatState.adminMessages.set(aluno.rm, []);
            renderAdminMessages([]);
            showNotification('Chat limpo', 'success');
        } catch (error) {
            console.error('Erro ao limpar chat:', error);
            showNotification('Erro ao limpar chat', 'error');
        }
    });
};

// Sistema de modal
window.showConfirmModal = function(message, callback) {
    const modal = document.getElementById('confirmModal');
    const messageElement = document.getElementById('confirmMessage');
    
    if (modal && messageElement) {
        messageElement.textContent = message;
        modal.style.display = 'flex';
        window.confirmActionCallback = callback;
    }
};

window.confirmAction = function() {
    const modal = document.getElementById('confirmModal');
    if (modal) {
        modal.style.display = 'none';
    }
    
    if (typeof window.confirmActionCallback === 'function') {
        window.confirmActionCallback();
        window.confirmActionCallback = null;
    }
};

window.closeModal = function() {
    const modal = document.getElementById('confirmModal');
    if (modal) {
        modal.style.display = 'none';
    }
    window.confirmActionCallback = null;
};

// ===== INICIALIZAR ESTILOS =====
const notificationStyles = document.createElement('style');
notificationStyles.textContent = `
    .notification {
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 15px 20px;
        border-radius: 8px;
        color: white;
        font-weight: 500;
        display: flex;
        align-items: center;
        gap: 10px;
        z-index: 10000;
        opacity: 0;
        transform: translateX(100%);
        transition: opacity 0.3s, transform 0.3s;
        max-width: 350px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    }
    
    .notification.success {
        background: #10b981;
        border-left: 4px solid #059669;
    }
    
    .notification.error {
        background: #ef4444;
        border-left: 4px solid #dc2626;
    }
    
    .notification.info {
        background: #3b82f6;
        border-left: 4px solid #1d4ed8;
    }
    
    .notification.warning {
        background: #f59e0b;
        border-left: 4px solid #d97706;
    }
    
    /* Estilos para o botão de enviar */
    #sendBtn, #adminSendBtn {
        transition: all 0.3s ease;
    }
    
    #sendBtn:hover, #adminSendBtn:hover {
        transform: scale(1.05);
        opacity: 0.9;
    }
    
    #messageInput, #adminMessageInput {
        min-height: 44px;
        max-height: 150px;
        resize: none;
    }
`;

document.head.appendChild(notificationStyles);

// ===== INICIALIZAÇÃO COMPLETA =====
console.log('✅ Sistema de Chat com LocalStorage carregado!');

// Adicionar listener global para o Enter
document.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' && e.ctrlKey) {
        if (chatState.userRole === 'admin') {
            sendAdminMessage();
        } else {
            sendStudentMessage();
        }
    }
});

// Testar elementos na inicialização
setTimeout(() => {
    console.log('🔍 Verificando elementos do chat...');
    
    if (chatState.userRole === 'student') {
        const input = document.getElementById('messageInput');
        const btn = document.getElementById('sendBtn');
        
        if (input && btn) {
            console.log('✅ Elementos do aluno OK');
            input.placeholder = "Digite sua mensagem aqui...";
            input.focus();
        } else {
            console.error('❌ Elementos do aluno NÃO encontrados!');
            console.log('Input:', input);
            console.log('Botão:', btn);
        }
    }
}, 1000);