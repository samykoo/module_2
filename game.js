// Masyu 퍼즐 게임 로직

// 퍼즐 데이터 (localStorage에서 로드)
let PUZZLES = {
    easy: [],
    medium: [],
    hard: []
};

// localStorage에서 퍼즐 로드
function loadPuzzles() {
    const saved = localStorage.getItem('masyuPuzzles');
    if (saved) {
        try {
            PUZZLES = JSON.parse(saved);
        } catch (e) {
            console.error('Failed to load puzzles:', e);
        }
    }
    updatePuzzleCounts();
}

// localStorage에 퍼즐 저장
function savePuzzles() {
    localStorage.setItem('masyuPuzzles', JSON.stringify(PUZZLES));
    updatePuzzleCounts();
}

// 퍼즐 개수 업데이트
function updatePuzzleCounts() {
    document.getElementById('easy-count').textContent = PUZZLES.easy.length;
    document.getElementById('medium-count').textContent = PUZZLES.medium.length;
    document.getElementById('hard-count').textContent = PUZZLES.hard.length;
}

// 게임 상태
let currentPuzzle = null;
let currentDifficulty = null;
let gameState = {
    lines: new Set(),
    history: [],
    historyIndex: -1
};

// 드래그 상태
let isDragging = false;
let dragStart = null;
let lastCell = null;

// Canvas 설정
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const CELL_SIZE = 50;
const LINE_WIDTH = 4;
const PEARL_RADIUS = 12;

// DOM 요소
const difficultyScreen = document.getElementById('difficulty-screen');
const gameScreen = document.getElementById('game-screen');
const editorScreen = document.getElementById('editor-screen');
const difficultyLabel = document.getElementById('difficulty-label');
const messageDiv = document.getElementById('message');
const undoBtn = document.getElementById('undo-btn');
const redoBtn = document.getElementById('redo-btn');
const checkBtn = document.getElementById('check-btn');
const resetBtn = document.getElementById('reset-btn');
const backBtn = document.getElementById('back-btn');
const addPuzzleBtn = document.getElementById('add-puzzle-btn');

// 편집기 요소
const editorCanvas = document.getElementById('editor-canvas');
const editorCtx = editorCanvas.getContext('2d');
const editorDifficulty = document.getElementById('editor-difficulty');
const editorSize = document.getElementById('editor-size');
const createGridBtn = document.getElementById('create-grid-btn');
const savePuzzleBtn = document.getElementById('save-puzzle-btn');
const cancelEditorBtn = document.getElementById('cancel-editor-btn');
const editorCanvasContainer = document.getElementById('editor-canvas-container');

// 편집기 상태
let editorPearls = [];
let editorGridSize = 5;

// 이벤트 리스너 설정
document.querySelectorAll('[data-difficulty]').forEach(btn => {
    btn.addEventListener('click', (e) => {
        const difficulty = e.currentTarget.dataset.difficulty;
        startGame(difficulty);
    });
});

backBtn.addEventListener('click', showDifficultyScreen);
undoBtn.addEventListener('click', undo);
redoBtn.addEventListener('click', redo);
checkBtn.addEventListener('click', checkSolution);
resetBtn.addEventListener('click', resetGame);
addPuzzleBtn.addEventListener('click', showEditor);
createGridBtn.addEventListener('click', createEditorGrid);
savePuzzleBtn.addEventListener('click', savePuzzle);
cancelEditorBtn.addEventListener('click', showDifficultyScreen);
editorCanvas.addEventListener('click', handleEditorClick);

// Canvas 이벤트 (마우스)
canvas.addEventListener('mousedown', handleDragStart);
canvas.addEventListener('mousemove', handleDragMove);
canvas.addEventListener('mouseup', handleDragEnd);
canvas.addEventListener('mouseleave', handleDragEnd);

// Canvas 이벤트 (터치)
canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    const mouseEvent = new MouseEvent('mousedown', {
        clientX: touch.clientX,
        clientY: touch.clientY
    });
    canvas.dispatchEvent(mouseEvent);
});

canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    const mouseEvent = new MouseEvent('mousemove', {
        clientX: touch.clientX,
        clientY: touch.clientY
    });
    canvas.dispatchEvent(mouseEvent);
});

canvas.addEventListener('touchend', (e) => {
    e.preventDefault();
    const mouseEvent = new MouseEvent('mouseup');
    canvas.dispatchEvent(mouseEvent);
});

// 키보드 단축키
document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey) {
        if (e.key === 'z' && !e.shiftKey) {
            e.preventDefault();
            undo();
        } else if (e.key === 'y' || (e.key === 'z' && e.shiftKey)) {
            e.preventDefault();
            redo();
        }
    }
});

// 게임 시작
function startGame(difficulty) {
    currentDifficulty = difficulty;
    const puzzleList = PUZZLES[difficulty];

    // 퍼즐이 없는 경우
    if (!puzzleList || puzzleList.length === 0) {
        const difficultyNames = { easy: '초급', medium: '중급', hard: '상급' };
        alert(`${difficultyNames[difficulty]} 난이도의 퍼즐이 없습니다.\n"퍼즐 추가하기" 버튼을 눌러 퍼즐을 만들어주세요.`);
        return;
    }

    currentPuzzle = puzzleList[Math.floor(Math.random() * puzzleList.length)];

    // 게임 상태 초기화
    gameState = {
        lines: new Set(),
        history: [],
        historyIndex: -1
    };

    // Canvas 크기 설정
    const canvasSize = currentPuzzle.size * CELL_SIZE;
    canvas.width = canvasSize;
    canvas.height = canvasSize;

    // UI 업데이트
    const difficultyNames = { easy: '초급', medium: '중급', hard: '상급' };
    difficultyLabel.textContent = `(${difficultyNames[difficulty]})`;

    difficultyScreen.classList.add('hidden');
    gameScreen.classList.remove('hidden');

    clearMessage();
    updateButtons();
    render();
}

function showDifficultyScreen() {
    gameScreen.classList.add('hidden');
    editorScreen.classList.add('hidden');
    difficultyScreen.classList.remove('hidden');
}

// 편집기 표시
function showEditor() {
    difficultyScreen.classList.add('hidden');
    editorScreen.classList.remove('hidden');
    editorCanvasContainer.classList.add('hidden');
    savePuzzleBtn.disabled = true;
}

// 편집 격자 생성
function createEditorGrid() {
    editorGridSize = parseInt(editorSize.value);
    if (editorGridSize < 3 || editorGridSize > 15) {
        alert('격자 크기는 3~15 사이여야 합니다.');
        return;
    }

    editorPearls = Array(editorGridSize).fill(null).map(() => Array(editorGridSize).fill(null));

    const canvasSize = editorGridSize * CELL_SIZE;
    editorCanvas.width = canvasSize;
    editorCanvas.height = canvasSize;

    editorCanvasContainer.classList.remove('hidden');
    savePuzzleBtn.disabled = false;

    renderEditor();
}

// 편집기 렌더링
function renderEditor() {
    editorCtx.clearRect(0, 0, editorCanvas.width, editorCanvas.height);

    // 격자판 그리기
    editorCtx.strokeStyle = '#ddd';
    editorCtx.lineWidth = 1;
    for (let i = 0; i <= editorGridSize; i++) {
        editorCtx.beginPath();
        editorCtx.moveTo(i * CELL_SIZE, 0);
        editorCtx.lineTo(i * CELL_SIZE, editorCanvas.height);
        editorCtx.stroke();

        editorCtx.beginPath();
        editorCtx.moveTo(0, i * CELL_SIZE);
        editorCtx.lineTo(editorCanvas.width, i * CELL_SIZE);
        editorCtx.stroke();
    }

    // 원 그리기
    for (let row = 0; row < editorGridSize; row++) {
        for (let col = 0; col < editorGridSize; col++) {
            const pearlType = editorPearls[row][col];
            if (!pearlType) continue;

            const x = col * CELL_SIZE + CELL_SIZE / 2;
            const y = row * CELL_SIZE + CELL_SIZE / 2;

            editorCtx.beginPath();
            editorCtx.arc(x, y, PEARL_RADIUS, 0, Math.PI * 2);

            if (pearlType === 'white') {
                editorCtx.fillStyle = 'white';
                editorCtx.fill();
                editorCtx.strokeStyle = '#333';
                editorCtx.lineWidth = 3;
                editorCtx.stroke();
            } else {
                editorCtx.fillStyle = '#333';
                editorCtx.fill();
            }
        }
    }
}

// 편집기 클릭 처리
function handleEditorClick(e) {
    const cell = getCellFromEditorEvent(e);
    if (!cell) return;

    const current = editorPearls[cell.row][cell.col];

    // 빈칸 → 흰색 → 검은색 → 빈칸
    if (!current) {
        editorPearls[cell.row][cell.col] = 'white';
    } else if (current === 'white') {
        editorPearls[cell.row][cell.col] = 'black';
    } else {
        editorPearls[cell.row][cell.col] = null;
    }

    renderEditor();
}

// 편집기에서 좌표를 셀로 변환
function getCellFromEditorEvent(e) {
    const rect = editorCanvas.getBoundingClientRect();
    const scaleX = editorCanvas.width / rect.width;
    const scaleY = editorCanvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    const col = Math.floor(x / CELL_SIZE);
    const row = Math.floor(y / CELL_SIZE);

    if (row >= 0 && row < editorGridSize && col >= 0 && col < editorGridSize) {
        return { row, col };
    }
    return null;
}

// 퍼즐 저장
function savePuzzle() {
    const difficulty = editorDifficulty.value;

    // 원 데이터 수집
    const pearls = [];
    for (let row = 0; row < editorGridSize; row++) {
        for (let col = 0; col < editorGridSize; col++) {
            const type = editorPearls[row][col];
            if (type) {
                pearls.push({ row, col, type });
            }
        }
    }

    if (pearls.length === 0) {
        alert('최소 하나 이상의 원을 배치해주세요.');
        return;
    }

    const puzzle = {
        size: editorGridSize,
        pearls: pearls
    };

    PUZZLES[difficulty].push(puzzle);
    savePuzzles();

    alert('퍼즐이 저장되었습니다!');
    showDifficultyScreen();
}

// 초기화
loadPuzzles();

// 렌더링
function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 격자판 그리기
    ctx.strokeStyle = '#ddd';
    ctx.lineWidth = 1;
    for (let i = 0; i <= currentPuzzle.size; i++) {
        // 세로선
        ctx.beginPath();
        ctx.moveTo(i * CELL_SIZE, 0);
        ctx.lineTo(i * CELL_SIZE, canvas.height);
        ctx.stroke();

        // 가로선
        ctx.beginPath();
        ctx.moveTo(0, i * CELL_SIZE);
        ctx.lineTo(canvas.width, i * CELL_SIZE);
        ctx.stroke();
    }

    // 선 그리기
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = LINE_WIDTH;
    ctx.lineCap = 'round';

    gameState.lines.forEach(lineStr => {
        const line = JSON.parse(lineStr);
        const fromX = line.from.col * CELL_SIZE + CELL_SIZE / 2;
        const fromY = line.from.row * CELL_SIZE + CELL_SIZE / 2;
        const toX = line.to.col * CELL_SIZE + CELL_SIZE / 2;
        const toY = line.to.row * CELL_SIZE + CELL_SIZE / 2;

        ctx.beginPath();
        ctx.moveTo(fromX, fromY);
        ctx.lineTo(toX, toY);
        ctx.stroke();
    });

    // 원 그리기
    currentPuzzle.pearls.forEach(pearl => {
        const x = pearl.col * CELL_SIZE + CELL_SIZE / 2;
        const y = pearl.row * CELL_SIZE + CELL_SIZE / 2;

        ctx.beginPath();
        ctx.arc(x, y, PEARL_RADIUS, 0, Math.PI * 2);

        if (pearl.type === 'white') {
            ctx.fillStyle = 'white';
            ctx.fill();
            ctx.strokeStyle = '#333';
            ctx.lineWidth = 3;
            ctx.stroke();
        } else {
            ctx.fillStyle = '#333';
            ctx.fill();
        }
    });
}

// 좌표를 셀 위치로 변환
function getCellFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    const col = Math.floor(x / CELL_SIZE);
    const row = Math.floor(y / CELL_SIZE);

    if (row >= 0 && row < currentPuzzle.size && col >= 0 && col < currentPuzzle.size) {
        return { row, col };
    }
    return null;
}

// 드래그 시작
function handleDragStart(e) {
    const cell = getCellFromEvent(e);
    if (cell) {
        isDragging = true;
        dragStart = cell;
        lastCell = cell;
    }
}

// 드래그 중
function handleDragMove(e) {
    if (!isDragging || !lastCell) return;

    const cell = getCellFromEvent(e);
    if (!cell) return;

    // 같은 셀이면 무시
    if (cell.row === lastCell.row && cell.col === lastCell.col) return;

    // 인접한 셀인지 확인 (대각선 불가)
    const rowDiff = Math.abs(cell.row - lastCell.row);
    const colDiff = Math.abs(cell.col - lastCell.col);

    if ((rowDiff === 1 && colDiff === 0) || (rowDiff === 0 && colDiff === 1)) {
        // 선 추가/제거
        toggleLine(lastCell, cell);
        lastCell = cell;
        render();
    }
}

// 드래그 종료
function handleDragEnd(e) {
    if (isDragging) {
        isDragging = false;
        dragStart = null;
        lastCell = null;

        // history에 현재 상태 저장
        saveState();
    }
}

// 선 토글 (추가/제거)
function toggleLine(from, to) {
    // 정규화: from < to 순서로 정렬
    const line = normalizeLine(from, to);
    const lineStr = JSON.stringify(line);

    // 각 셀의 연결 개수 확인
    const fromConnections = getConnectionCount(from);
    const toConnections = getConnectionCount(to);

    if (gameState.lines.has(lineStr)) {
        // 선 제거
        gameState.lines.delete(lineStr);
    } else {
        // 선 추가 (각 셀은 최대 2개의 연결만 가능)
        if (fromConnections < 2 && toConnections < 2) {
            gameState.lines.add(lineStr);
        }
    }
}

// 선 정규화
function normalizeLine(from, to) {
    if (from.row < to.row || (from.row === to.row && from.col < to.col)) {
        return { from, to };
    } else {
        return { from: to, to: from };
    }
}

// 셀의 연결 개수 확인
function getConnectionCount(cell) {
    let count = 0;
    gameState.lines.forEach(lineStr => {
        const line = JSON.parse(lineStr);
        if ((line.from.row === cell.row && line.from.col === cell.col) ||
            (line.to.row === cell.row && line.to.col === cell.col)) {
            count++;
        }
    });
    return count;
}

// 셀에 연결된 이웃 셀들 가져오기
function getConnectedNeighbors(cell) {
    const neighbors = [];
    gameState.lines.forEach(lineStr => {
        const line = JSON.parse(lineStr);
        if (line.from.row === cell.row && line.from.col === cell.col) {
            neighbors.push(line.to);
        } else if (line.to.row === cell.row && line.to.col === cell.col) {
            neighbors.push(line.from);
        }
    });
    return neighbors;
}

// 상태 저장 (Undo/Redo용)
function saveState() {
    // 현재 이후의 history 삭제
    gameState.history = gameState.history.slice(0, gameState.historyIndex + 1);

    // 현재 상태 저장
    gameState.history.push(new Set(gameState.lines));
    gameState.historyIndex++;

    updateButtons();
}

// Undo
function undo() {
    if (gameState.historyIndex > 0) {
        gameState.historyIndex--;
        gameState.lines = new Set(gameState.history[gameState.historyIndex]);
        render();
        updateButtons();
        clearMessage();
    }
}

// Redo
function redo() {
    if (gameState.historyIndex < gameState.history.length - 1) {
        gameState.historyIndex++;
        gameState.lines = new Set(gameState.history[gameState.historyIndex]);
        render();
        updateButtons();
        clearMessage();
    }
}

// 버튼 상태 업데이트
function updateButtons() {
    undoBtn.disabled = gameState.historyIndex <= 0;
    redoBtn.disabled = gameState.historyIndex >= gameState.history.length - 1;
}

// 리셋
function resetGame() {
    gameState.lines.clear();
    saveState();
    render();
    clearMessage();
}

// 메시지 표시
function showMessage(text, type) {
    messageDiv.textContent = text;
    messageDiv.className = `message ${type}`;
}

function clearMessage() {
    messageDiv.textContent = '';
    messageDiv.className = 'message';
}

// 정답 체크
function checkSolution() {
    clearMessage();

    if (gameState.lines.size === 0) {
        showMessage('선을 그려주세요!', 'info');
        return;
    }

    // 1. 루프 완결성 체크
    const loopCheck = checkLoop();
    if (!loopCheck.valid) {
        showMessage(loopCheck.message, 'error');
        return;
    }

    // 2. 모든 원 통과 체크
    const pearlCheck = checkAllPearls();
    if (!pearlCheck.valid) {
        showMessage(pearlCheck.message, 'error');
        return;
    }

    // 3. 흰색 원 규칙 체크
    const whiteCheck = checkWhitePearls();
    if (!whiteCheck.valid) {
        showMessage(whiteCheck.message, 'error');
        return;
    }

    // 4. 검은색 원 규칙 체크
    const blackCheck = checkBlackPearls();
    if (!blackCheck.valid) {
        showMessage(blackCheck.message, 'error');
        return;
    }

    // 모든 체크 통과
    showMessage('🎉 정답입니다! 축하합니다! 🎉', 'success');
}

// 루프 완결성 체크
function checkLoop() {
    // 모든 연결된 셀이 정확히 2개의 방향으로 연결되어 있는지 확인
    const connectedCells = new Set();
    gameState.lines.forEach(lineStr => {
        const line = JSON.parse(lineStr);
        connectedCells.add(`${line.from.row},${line.from.col}`);
        connectedCells.add(`${line.to.row},${line.to.col}`);
    });

    for (const cellStr of connectedCells) {
        const [row, col] = cellStr.split(',').map(Number);
        const count = getConnectionCount({ row, col });
        if (count !== 2) {
            return { valid: false, message: '모든 선이 연결되어 루프를 형성해야 합니다.' };
        }
    }

    // DFS로 모든 선이 하나의 루프에 속하는지 확인
    if (connectedCells.size === 0) {
        return { valid: false, message: '선을 그려주세요!' };
    }

    const startCellStr = Array.from(connectedCells)[0];
    const [startRow, startCol] = startCellStr.split(',').map(Number);
    const visited = new Set();
    const queue = [{ row: startRow, col: startCol }];

    while (queue.length > 0) {
        const cell = queue.shift();
        const cellStr = `${cell.row},${cell.col}`;

        if (visited.has(cellStr)) continue;
        visited.add(cellStr);

        const neighbors = getConnectedNeighbors(cell);
        neighbors.forEach(neighbor => {
            const neighborStr = `${neighbor.row},${neighbor.col}`;
            if (!visited.has(neighborStr)) {
                queue.push(neighbor);
            }
        });
    }

    if (visited.size !== connectedCells.size) {
        return { valid: false, message: '모든 선이 하나의 연속된 루프를 형성해야 합니다.' };
    }

    return { valid: true };
}

// 모든 원 통과 체크
function checkAllPearls() {
    for (const pearl of currentPuzzle.pearls) {
        const count = getConnectionCount(pearl);
        if (count === 0) {
            return { valid: false, message: '모든 원을 지나가야 합니다.' };
        }
    }
    return { valid: true };
}

// 흰색 원 규칙 체크
function checkWhitePearls() {
    const whitePearls = currentPuzzle.pearls.filter(p => p.type === 'white');

    for (const pearl of whitePearls) {
        const neighbors = getConnectedNeighbors(pearl);
        if (neighbors.length !== 2) continue;

        const [n1, n2] = neighbors;

        // 원 위치에서 직진하는지 확인
        const isStraight = (n1.row === pearl.row && n2.row === pearl.row) ||
                          (n1.col === pearl.col && n2.col === pearl.col);

        if (!isStraight) {
            return { valid: false, message: '흰색 원에서는 직진해야 합니다.' };
        }

        // 직전 또는 직후에서 회전하는지 확인
        const hasAdjacentTurn = checkAdjacentTurn(pearl, n1) || checkAdjacentTurn(pearl, n2);

        if (!hasAdjacentTurn) {
            return { valid: false, message: '흰색 원의 직전 또는 직후에서 회전해야 합니다.' };
        }
    }

    return { valid: true };
}

// 인접한 셀에서 회전하는지 확인
function checkAdjacentTurn(pearl, neighbor) {
    const neighborNeighbors = getConnectedNeighbors(neighbor);
    if (neighborNeighbors.length !== 2) return false;

    const [n1, n2] = neighborNeighbors;

    // neighbor가 pearl이 아닌 다른 이웃 찾기
    const other = (n1.row === pearl.row && n1.col === pearl.col) ? n2 : n1;

    // neighbor에서 회전하는지 확인
    const isTurn = !((neighbor.row === pearl.row && neighbor.row === other.row) ||
                    (neighbor.col === pearl.col && neighbor.col === other.col));

    return isTurn;
}

// 검은색 원 규칙 체크
function checkBlackPearls() {
    const blackPearls = currentPuzzle.pearls.filter(p => p.type === 'black');

    for (const pearl of blackPearls) {
        const neighbors = getConnectedNeighbors(pearl);
        if (neighbors.length !== 2) continue;

        const [n1, n2] = neighbors;

        // 원 위치에서 회전하는지 확인
        const isTurn = !((n1.row === pearl.row && n2.row === pearl.row) ||
                        (n1.col === pearl.col && n2.col === pearl.col));

        if (!isTurn) {
            return { valid: false, message: '검은색 원에서는 회전해야 합니다.' };
        }

        // 직전과 직후 모두 직진하는지 확인
        const n1Straight = checkStraightBefore(pearl, n1);
        const n2Straight = checkStraightBefore(pearl, n2);

        if (!n1Straight || !n2Straight) {
            return { valid: false, message: '검은색 원의 직전과 직후에서 모두 직진해야 합니다.' };
        }
    }

    return { valid: true };
}

// 이전 셀에서 직진하는지 확인
function checkStraightBefore(pearl, neighbor) {
    const neighborNeighbors = getConnectedNeighbors(neighbor);
    if (neighborNeighbors.length !== 2) return false;

    const [n1, n2] = neighborNeighbors;

    // neighbor가 pearl이 아닌 다른 이웃 찾기
    const other = (n1.row === pearl.row && n1.col === pearl.col) ? n2 : n1;

    // neighbor에서 직진하는지 확인
    const isStraight = (neighbor.row === pearl.row && neighbor.row === other.row) ||
                       (neighbor.col === pearl.col && neighbor.col === other.col);

    return isStraight;
}
