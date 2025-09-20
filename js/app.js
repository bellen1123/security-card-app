// 社員セキュリティカード管理アプリ - メインJavaScript

class SecurityCardApp {
    constructor() {
        this.securityCards = this.loadCards('securityCards');
        this.currentCardId = null;
        this.currentNFCData = null;
        this.isOnline = navigator.onLine;
        
        this.init();
    }
    
    init() {
        this.setupEventListeners();
        this.updateSecurityCards();
        this.registerServiceWorker();
        this.setupOnlineStatus();
    }
    
    // イベントリスナーの設定
    setupEventListeners() {
        // フローティングボタン
        document.querySelector('.floating-button').addEventListener('click', () => {
            this.openNFCReader();
        });
        
        // モーダル外クリックで閉じる
        document.getElementById('nfc-modal').addEventListener('click', (e) => {
            if (e.target.id === 'nfc-modal') {
                this.closeNFCModal();
            }
        });
        
        document.getElementById('detail-modal').addEventListener('click', (e) => {
            if (e.target.id === 'detail-modal') {
                this.closeDetailModal();
            }
        });
        
        // キーボードショートカット
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.closeNFCModal();
                this.closeDetailModal();
            }
        });
    }
    
    // データの読み込み
    loadCards(key) {
        try {
            const data = localStorage.getItem(key);
            return data ? JSON.parse(data) : [];
        } catch (error) {
            console.error('データの読み込みに失敗しました:', error);
            return [];
        }
    }
    
    // データの保存
    saveCards(key, data) {
        try {
            localStorage.setItem(key, JSON.stringify(data));
            return true;
        } catch (error) {
            console.error('データの保存に失敗しました:', error);
            this.showMessage('データの保存に失敗しました', 'error');
            return false;
        }
    }
    
    // セキュリティカードリストの更新
    updateSecurityCards() {
        const emptyState = document.getElementById('security-empty');
        const list = document.getElementById('security-list');
        
        if (this.securityCards.length === 0) {
            emptyState.style.display = 'block';
            list.style.display = 'none';
        } else {
            emptyState.style.display = 'none';
            list.style.display = 'block';
            
            list.innerHTML = this.securityCards.map(card => `
                <div class="card-item" onclick="app.showSecurityCardDetail('${card.id}')">
                    <div class="card-name">${this.escapeHtml(card.employeeName)}</div>
                    <div class="card-company">${this.escapeHtml(card.department)}</div>
                    <div class="card-date">
                        <span class="card-type">${this.escapeHtml(card.accessLevel)}</span>
                        📅 追加日: ${this.formatDate(card.createdAt)}
                    </div>
                </div>
            `).join('');
        }
    }
    
    // NFC読み取りモーダルを開く
    openNFCReader() {
        const modal = document.getElementById('nfc-modal');
        const status = document.getElementById('nfc-status');
        const result = document.getElementById('nfc-result');
        const saveBtn = document.getElementById('save-nfc-btn');
        const manualBtn = document.getElementById('manual-input-btn');
        
        // 状態をリセット
        status.textContent = '待機中...';
        status.className = 'nfc-status';
        result.style.display = 'none';
        saveBtn.style.display = 'none';
        manualBtn.style.display = 'none';
        this.currentNFCData = null;
        
        modal.classList.add('active');
        
        // NFC読み取りを開始
        this.startNFCReading();
    }
    
    // NFC読み取りを開始
    async startNFCReading() {
        const status = document.getElementById('nfc-status');
        
        // NFC対応チェック
        if (!('NDEFReader' in window)) {
            status.textContent = 'NFC非対応';
            status.className = 'nfc-status error';
            this.showMessage('このデバイスはNFCをサポートしていません', 'error');
            
            // NFC非対応の場合は手動入力を表示
            this.showManualInputOption();
            return;
        }
        
        try {
            status.textContent = '読み取り中...';
            status.className = 'nfc-status reading';
            
            const reader = new NDEFReader();
            await reader.scan();
            
            reader.addEventListener('reading', (event) => {
                this.handleNFCReading(event);
            });
            
            reader.addEventListener('readingerror', (event) => {
                this.handleNFCError(event);
            });
            
            // タイムアウト設定（30秒）
            setTimeout(() => {
                if (status.textContent === '読み取り中...') {
                    status.textContent = 'タイムアウト';
                    status.className = 'nfc-status error';
                    this.showManualInputOption();
                }
            }, 30000);
            
        } catch (error) {
            console.error('NFC読み取りエラー:', error);
            status.textContent = 'エラー';
            status.className = 'nfc-status error';
            this.showMessage('NFC読み取りに失敗しました: ' + error.message, 'error');
            
            // エラーの場合は手動入力を表示
            this.showManualInputOption();
        }
    }
    
    // NFC読み取り成功時の処理
    handleNFCReading(event) {
        const status = document.getElementById('nfc-status');
        const result = document.getElementById('nfc-result');
        const saveBtn = document.getElementById('save-nfc-btn');
        const manualBtn = document.getElementById('manual-input-btn');
        
        status.textContent = '読み取り完了';
        status.className = 'nfc-status success';
        
        // NFCデータを解析
        const nfcData = this.parseNFCData(event);
        this.currentNFCData = nfcData;
        
        // 結果を表示
        this.displayNFCResult(nfcData);
        result.style.display = 'block';
        
        // 社員情報を自動で提案
        this.suggestEmployeeInfo(nfcData);
        
        // 入力フォームを表示
        this.showCardInputForm();
        
        saveBtn.style.display = 'block';
        manualBtn.style.display = 'none';
    }
    
    // 手動入力オプションを表示
    showManualInputOption() {
        const manualBtn = document.getElementById('manual-input-btn');
        manualBtn.style.display = 'block';
        this.showMessage('NFC読み取りができない場合は手動入力してください', 'info');
    }
    
    // 手動入力を開く
    openManualInput() {
        const guide = document.querySelector('.nfc-guide');
        const result = document.getElementById('nfc-result');
        const inputForm = document.getElementById('card-input-form');
        const saveBtn = document.getElementById('save-nfc-btn');
        const manualBtn = document.getElementById('manual-input-btn');
        
        guide.style.display = 'none';
        result.style.display = 'none';
        inputForm.style.display = 'block';
        saveBtn.style.display = 'block';
        manualBtn.style.display = 'none';
        
        // ダミーのNFCデータを作成
        this.currentNFCData = {
            cardType: '手動入力',
            cardId: '',
            issuer: '',
            expiryDate: '',
            dataBlocks: [],
            rawData: '手動入力されたセキュリティカード',
            readDate: new Date().toISOString()
        };
        
        // 社員名入力フィールドにフォーカス
        setTimeout(() => {
            document.getElementById('employee-name-input').focus();
        }, 100);
    }
    
    // カード入力フォームを表示
    showCardInputForm() {
        const inputForm = document.getElementById('card-input-form');
        inputForm.style.display = 'block';
        
        // 社員名入力フィールドにフォーカス
        setTimeout(() => {
            document.getElementById('employee-name-input').focus();
        }, 100);
    }
    
    // 社員情報を自動提案
    suggestEmployeeInfo(nfcData) {
        const employeeNameInput = document.getElementById('employee-name-input');
        const employeeIdInput = document.getElementById('employee-id-input');
        const departmentInput = document.getElementById('department-input');
        const accessLevelInput = document.getElementById('access-level-input');
        
        // カード種別に基づいて情報を提案
        switch (nfcData.cardType) {
            case 'FeliCa':
                employeeNameInput.value = '社員';
                employeeIdInput.value = nfcData.cardId || '';
                departmentInput.value = '一般';
                accessLevelInput.value = '一般';
                break;
            case 'Mifare':
                employeeNameInput.value = '社員';
                employeeIdInput.value = nfcData.cardId || '';
                departmentInput.value = '一般';
                accessLevelInput.value = '一般';
                break;
            default:
                employeeNameInput.value = '社員';
                employeeIdInput.value = '';
                departmentInput.value = '';
                accessLevelInput.value = '一般';
        }
    }
    
    // NFCエラー処理
    handleNFCError(event) {
        const status = document.getElementById('nfc-status');
        status.textContent = 'エラー';
        status.className = 'nfc-status error';
        this.showMessage('NFC読み取りエラーが発生しました', 'error');
    }
    
    // NFCデータの解析
    parseNFCData(event) {
        const records = event.message.records;
        let cardType = 'Unknown';
        let cardId = '';
        let issuer = '';
        let expiryDate = '';
        let dataBlocks = [];
        let rawData = '';
        
        records.forEach((record, index) => {
            const recordData = {
                blockNumber: index,
                data: this.arrayBufferToHex(record.data),
                description: `Record ${index} (${record.recordType})`
            };
            dataBlocks.push(recordData);
            
            // テキストレコードの解析
            if (record.recordType === 'text') {
                const text = new TextDecoder().decode(record.data);
                rawData += text + '\n';
                
                // セキュリティカード情報の抽出
                this.extractSecurityCardInfo(text, cardType, cardId, issuer, expiryDate);
            }
            
            // URLレコードの解析
            if (record.recordType === 'url') {
                const url = new TextDecoder().decode(record.data);
                rawData += url + '\n';
            }
        });
        
        return {
            cardType,
            cardId,
            issuer,
            expiryDate,
            dataBlocks,
            rawData: rawData.trim(),
            readDate: new Date().toISOString()
        };
    }
    
    // セキュリティカード情報の抽出
    extractSecurityCardInfo(text, cardType, cardId, issuer, expiryDate) {
        // カード種別の判定
        if (text.includes('FeliCa') || text.includes('felica')) {
            cardType = 'FeliCa';
        } else if (text.includes('Mifare') || text.includes('mifare')) {
            cardType = 'Mifare';
        } else if (text.includes('ISO14443') || text.includes('iso14443')) {
            cardType = 'ISO14443';
        }
        
        // カードIDの抽出（英数字の連続）
        const idMatch = text.match(/[A-Za-z0-9]{3,}/);
        if (idMatch) {
            cardId = idMatch[0];
        }
        
        // 発行者の抽出
        if (text.includes('株式会社')) {
            issuer = '株式会社';
        } else if (text.includes('有限会社')) {
            issuer = '有限会社';
        }
        
        // 有効期限の抽出（YYYY-MM-DD形式）
        const expiryMatch = text.match(/\d{4}-\d{2}-\d{2}/);
        if (expiryMatch) {
            expiryDate = expiryMatch[0];
        }
    }
    
    // ArrayBufferを16進数文字列に変換
    arrayBufferToHex(buffer) {
        const bytes = new Uint8Array(buffer);
        return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    }
    
    // NFC結果の表示
    displayNFCResult(nfcData) {
        const display = document.getElementById('nfc-data-display');
        
        display.innerHTML = `
            <div class="nfc-data-item">
                <span class="nfc-data-label">カード種別</span>
                <span class="nfc-data-value">${this.escapeHtml(nfcData.cardType)}</span>
            </div>
            <div class="nfc-data-item">
                <span class="nfc-data-label">カードID</span>
                <span class="nfc-data-value">${this.maskCardId(nfcData.cardId)}</span>
            </div>
            <div class="nfc-data-item">
                <span class="nfc-data-label">発行者</span>
                <span class="nfc-data-value">${this.escapeHtml(nfcData.issuer)}</span>
            </div>
            <div class="nfc-data-item">
                <span class="nfc-data-label">有効期限</span>
                <span class="nfc-data-value">${this.escapeHtml(nfcData.expiryDate)}</span>
            </div>
            <div class="nfc-data-item">
                <span class="nfc-data-label">読み取り日時</span>
                <span class="nfc-data-value">${this.formatDateTime(nfcData.readDate)}</span>
            </div>
            <div class="nfc-data-item">
                <span class="nfc-data-label">データブロック数</span>
                <span class="nfc-data-value">${nfcData.dataBlocks.length}</span>
            </div>
            ${nfcData.dataBlocks.length > 0 ? `
            <div class="nfc-blocks">
                <h4>データブロック</h4>
                ${nfcData.dataBlocks.map(block => `
                    <div class="nfc-block">
                        <div class="nfc-block-header">${block.description}</div>
                        <div class="nfc-block-data">${block.data}</div>
                    </div>
                `).join('')}
            </div>
            ` : ''}
        `;
    }
    
    // NFCデータを保存
    saveNFCData() {
        if (!this.currentNFCData) return;
        
        const employeeName = document.getElementById('employee-name-input').value.trim();
        const employeeId = document.getElementById('employee-id-input').value.trim();
        const department = document.getElementById('department-input').value.trim();
        const accessLevel = document.getElementById('access-level-input').value.trim();
        const expiryDate = document.getElementById('expiry-date-input').value;
        const additionalInfo = document.getElementById('additional-info-input').value.trim();
        
        // バリデーション
        if (!employeeName) {
            this.showMessage('社員名を入力してください', 'error');
            document.getElementById('employee-name-input').focus();
            return;
        }
        
        const securityCard = {
            id: Date.now().toString(),
            employeeName: employeeName,
            employeeId: employeeId,
            department: department,
            accessLevel: accessLevel,
            expiryDate: expiryDate,
            additionalInfo: additionalInfo,
            nfcData: this.currentNFCData,
            createdAt: new Date().toISOString()
        };
        
        this.securityCards.push(securityCard);
        if (this.saveCards('securityCards', this.securityCards)) {
            this.showMessage('セキュリティカードを保存しました', 'success');
            this.updateSecurityCards();
            this.closeNFCModal();
        }
    }
    
    // NFCモーダルを閉じる
    closeNFCModal() {
        const modal = document.getElementById('nfc-modal');
        const guide = document.querySelector('.nfc-guide');
        const result = document.getElementById('nfc-result');
        const inputForm = document.getElementById('card-input-form');
        const saveBtn = document.getElementById('save-nfc-btn');
        const manualBtn = document.getElementById('manual-input-btn');
        
        modal.classList.remove('active');
        
        // フォームをリセット
        document.getElementById('employee-name-input').value = '';
        document.getElementById('employee-id-input').value = '';
        document.getElementById('department-input').value = '';
        document.getElementById('access-level-input').value = '';
        document.getElementById('expiry-date-input').value = '';
        document.getElementById('additional-info-input').value = '';
        
        // 表示状態をリセット
        guide.style.display = 'block';
        result.style.display = 'none';
        inputForm.style.display = 'none';
        saveBtn.style.display = 'none';
        manualBtn.style.display = 'none';
        
        this.currentNFCData = null;
        this.clearMessages();
    }
    
    // セキュリティカード詳細を表示
    showSecurityCardDetail(cardId) {
        const card = this.securityCards.find(c => c.id === cardId);
        if (!card) return;
        
        this.currentCardId = cardId;
        
        const modal = document.getElementById('detail-modal');
        const title = document.getElementById('detail-title');
        const content = document.getElementById('detail-content');
        
        title.textContent = this.escapeHtml(card.employeeName);
        content.innerHTML = `
            <div class="detail-section">
                <h3>基本情報</h3>
                <div class="detail-item">
                    <span class="detail-label">社員名</span>
                    <span class="detail-value">${this.escapeHtml(card.employeeName)}</span>
                </div>
                <div class="detail-item">
                    <span class="detail-label">社員ID</span>
                    <span class="detail-value">${this.escapeHtml(card.employeeId)}</span>
                </div>
                <div class="detail-item">
                    <span class="detail-label">部署</span>
                    <span class="detail-value">${this.escapeHtml(card.department)}</span>
                </div>
                <div class="detail-item">
                    <span class="detail-label">アクセス権限</span>
                    <span class="detail-value">${this.escapeHtml(card.accessLevel)}</span>
                </div>
                <div class="detail-item">
                    <span class="detail-label">有効期限</span>
                    <span class="detail-value">${this.escapeHtml(card.expiryDate)}</span>
                </div>
                <div class="detail-item">
                    <span class="detail-label">追加日</span>
                    <span class="detail-value">${this.formatDateTime(card.createdAt)}</span>
                </div>
                ${card.additionalInfo ? `
                <div class="detail-item">
                    <span class="detail-label">追加情報</span>
                    <span class="detail-value">${this.escapeHtml(card.additionalInfo)}</span>
                </div>
                ` : ''}
            </div>
            <div class="detail-section">
                <h3>NFCデータ</h3>
                <div class="detail-item">
                    <span class="detail-label">カード種別</span>
                    <span class="detail-value">${this.escapeHtml(card.nfcData.cardType)}</span>
                </div>
                <div class="detail-item">
                    <span class="detail-label">カードID</span>
                    <span class="detail-value">${this.maskCardId(card.nfcData.cardId)}</span>
                </div>
                <div class="detail-item">
                    <span class="detail-label">読み取り日時</span>
                    <span class="detail-value">${this.formatDateTime(card.nfcData.readDate)}</span>
                </div>
                <div class="detail-item">
                    <span class="detail-label">データブロック数</span>
                    <span class="detail-value">${card.nfcData.dataBlocks.length}</span>
                </div>
                <div class="detail-item">
                    <span class="detail-label">生データサイズ</span>
                    <span class="detail-value">${card.nfcData.rawData.length} 文字</span>
                </div>
            </div>
        `;
        
        modal.classList.add('active');
    }
    
    // 詳細モーダルを閉じる
    closeDetailModal() {
        document.getElementById('detail-modal').classList.remove('active');
        this.currentCardId = null;
    }
    
    // カードを削除
    deleteCard() {
        if (!this.currentCardId) return;
        
        if (confirm('このセキュリティカードを削除しますか？この操作は元に戻せません。')) {
            this.securityCards = this.securityCards.filter(c => c.id !== this.currentCardId);
            if (this.saveCards('securityCards', this.securityCards)) {
                this.showMessage('セキュリティカードを削除しました', 'success');
            }
            
            this.updateSecurityCards();
            this.closeDetailModal();
        }
    }
    
    // カードIDをマスク
    maskCardId(cardId) {
        if (!cardId || cardId.length <= 4) return cardId;
        const masked = '*'.repeat(cardId.length - 4);
        const lastFour = cardId.slice(-4);
        return masked + lastFour;
    }
    
    // HTMLエスケープ
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    // 日付フォーマット
    formatDate(dateString) {
        const date = new Date(dateString);
        return date.toLocaleDateString('ja-JP', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    }
    
    // 日時フォーマット
    formatDateTime(dateString) {
        const date = new Date(dateString);
        return date.toLocaleString('ja-JP', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }
    
    // メッセージ表示
    showMessage(message, type = 'info') {
        this.clearMessages();
        
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${type}`;
        messageDiv.textContent = message;
        
        const content = document.querySelector('.content');
        content.insertBefore(messageDiv, content.firstChild);
        
        // 3秒後に自動で消す
        setTimeout(() => {
            if (messageDiv.parentNode) {
                messageDiv.parentNode.removeChild(messageDiv);
            }
        }, 3000);
    }
    
    // メッセージをクリア
    clearMessages() {
        const messages = document.querySelectorAll('.message');
        messages.forEach(msg => msg.remove());
    }
    
    // Service Workerの登録
    registerServiceWorker() {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('/sw.js')
                .then(registration => {
                    console.log('Service Worker registered:', registration);
                })
                .catch(error => {
                    console.log('Service Worker registration failed:', error);
                });
        }
    }
    
    // オンライン状態の監視
    setupOnlineStatus() {
        window.addEventListener('online', () => {
            this.isOnline = true;
            this.showMessage('インターネット接続が復旧しました', 'success');
        });
        
        window.addEventListener('offline', () => {
            this.isOnline = false;
            this.showMessage('オフラインです。データはローカルに保存されます。', 'info');
        });
    }
    
    // データのエクスポート
    exportData() {
        const data = {
            securityCards: this.securityCards,
            exportDate: new Date().toISOString()
        };
        
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = `security-cards-backup-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        this.showMessage('データをエクスポートしました', 'success');
    }
    
    // データのインポート
    importData(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target.result);
                
                if (data.securityCards && Array.isArray(data.securityCards)) {
                    this.securityCards = data.securityCards;
                    this.saveCards('securityCards', this.securityCards);
                    this.updateSecurityCards();
                    this.showMessage('データをインポートしました', 'success');
                } else {
                    this.showMessage('インポートファイルの形式が正しくありません', 'error');
                }
            } catch (error) {
                this.showMessage('インポートファイルの形式が正しくありません', 'error');
            }
        };
        reader.readAsText(file);
    }
}

// アプリの初期化
let app;
document.addEventListener('DOMContentLoaded', () => {
    app = new SecurityCardApp();
});

// グローバル関数（HTMLから呼び出すため）
window.app = app;
window.openNFCReader = () => app.openNFCReader();
window.closeNFCModal = () => app.closeNFCModal();
window.closeDetailModal = () => app.closeDetailModal();
window.showSecurityCardDetail = (id) => app.showSecurityCardDetail(id);
window.deleteCard = () => app.deleteCard();
window.saveNFCData = () => app.saveNFCData();
window.openManualInput = () => app.openManualInput();
window.exportData = () => app.exportData();
window.importData = (file) => app.importData(file);